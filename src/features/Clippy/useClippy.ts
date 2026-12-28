// Connects one Clippy brain to the desktop. The brain decides; this module answers its
// actions on the player and tells it what the page does.
import type { MutableRefObject, RefObject } from "react";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "jotai";
import i18next from "i18next";

import { openInNotepad, windows as windowDefinitions } from "@/config/windows";
import type { WindowKey } from "@/config/windows";
import { blogUrl, projectUrl } from "@/features/ExperiencesWindow/pages";
import { malwareAtom } from "@/features/Malware/state";
import { requestRain } from "@/features/Rain/request";
import { getWorkspace } from "@/features/VisitorWorkspace/browser-workspace";
import {
  sameBytes,
  visitorHome,
  type VisitorWorkspace,
} from "@/features/VisitorWorkspace/workspace";
import { poweredOffAtom } from "@/stores/power.atom";
import { isScreensaverActiveAtom } from "@/stores/screensaver.atom";
import { winampPlaybackStatusAtom } from "@/stores/winamp.atom";
import { addWindowAtom, visibleWindowStackingOrderAtom, windowsAtom } from "@/stores/window.atom";
import type { AppWindow } from "@/stores/window.atom";

import type { Action, ClippyEvent, Facts, StorageLike } from "./brain";
import { createBrain } from "./brain";
import type { ClippyIntent } from "./answers/actions";
import {
  address,
  answer,
  choose,
  loadParts,
  press,
  redact,
  tick,
} from "./answers/loader";
import type {
  ClippyMessage,
  ClippyOfferButton,
  ClippyOffers,
  ClippySessionState,
} from "./answers/session";
import { storedAnswerNoteKey } from "./answers/notes";
import { createSession, lastMessages } from "./answers/session";
import { CLIPPY_KEY, CLIPPY_SAVE_EVENT, notifyClippyMemoryChanged } from "./clippyMemory";
import { describeCopy } from "./copied";
import { clippyData, clippyNames } from "./data";
import { hoverSeconds, iconHoverReport } from "./hand";
import { lookAt } from "./idle";
import type { Rect } from "./idle";
import { LINES, PARTS } from "./lines";
import { CLIPPY_TEXTS } from "./logText";
import type { Place } from "./place";
import type { ClippyPlayer } from "./player";
import { PRIORITY } from "./player";
import { RESUME_ORIGIN, resumeCopyPart, resumeScrollMessage } from "./resumeCopy";
import { createWords } from "./words";
import {
  isWritingTake,
  pickWritingTake,
  writingIsActive,
  type WritingTakeName,
} from "./writingTakes";

type Lang = "en" | "de" | "tr";

function currentLanguage(): Lang {
  const raw = i18next.resolvedLanguage ?? i18next.language;
  return raw === "de" || raw === "tr" ? raw : "en";
}

// A localStorage that is missing, blocked, full or throws when touched just keeps no memory.
export function safeStorage(): StorageLike {
  const get = () => {
    try {
      return typeof window === "undefined" ? null : window.localStorage;
    } catch {
      return null;
    }
  };
  return {
    getItem(key) {
      try {
        return get()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        get()?.setItem(key, value);
      } catch {
        /* nothing stored */
      }
    },
    removeItem(key) {
      try {
        get()?.removeItem(key);
      } catch {
        /* nothing stored */
      }
    },
  };
}

export interface ClippyWindowInfo {
  id: string;
  content: string;
  contentProps?: Record<string, unknown>;
}

// The one `what` the brain knows this window by, shared by open, top and close.
export function clippyWindowWhat(win: ClippyWindowInfo): string {
  const props = win.contentProps;
  if (win.content === "imageViewer") {
    const src = typeof props?.src === "string" ? props.src : "";
    if (src.startsWith("/pictures/logo/")) return "logos";
    if (src.startsWith("/pictures/old-websites/")) return "website";
    return win.id;
  }
  // Clippy's own log in Notepad is known as "log", before the read-only source check.
  if (win.content === "notepad" && props?.clippyLog === true) {
    return "log";
  }
  // The visitor's own A: files open in Notepad; never the site's own text.
  if (
    win.content === "notepad" &&
    typeof props?.path === "string" &&
    (props.path === visitorHome || props.path.startsWith(visitorHome + "/"))
  ) {
    return "floppy";
  }
  // A source file from drive D: opens read-only in Notepad, with the tree path ("/src/...").
  if (
    win.content === "notepad" &&
    props?.readOnly === true &&
    props.url === undefined &&
    props.textKey === undefined &&
    typeof props.path === "string" &&
    props.path.startsWith("/")
  ) {
    return "source";
  }
  return win.id;
}

export function topVisibleWindow(
  windows: readonly ClippyWindowInfo[],
  order: readonly string[],
): ClippyWindowInfo | null {
  const byId = new Map(windows.map((win) => [win.id, win]));
  for (let i = order.length - 1; i >= 0; i--) {
    const win = byId.get(order[i]);
    if (win && !(win as AppWindow).minimized) return win;
  }
  return null;
}

export interface ClippyBubbleState {
  id: number;
  text: string;
  /** True when the remark answers a click on him; only these remarks have the typed field. */
  fromClick: boolean;
  /** Key under clippy.json `actions`, such as "openIt". */
  followLabelKey?: string;
  onFollow?: () => void;
  onDismiss: () => void;
  onSendAway?: () => void;
  onRead: () => void;
}

export interface ClippyChatState {
  active: boolean;
  messages: ClippyMessage[];
  offers: ClippyOffers;
  busy: boolean;
  failed: boolean;
}

export interface ClippyChatActions {
  onDraft: (text: string) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onChoose: (id: string, label: string) => void;
  onPress: (button: ClippyOfferButton) => void;
  onChangeLanguage: (lang: string) => void;
  onClose: () => void;
}

interface ChatApi {
  onDraft: (text: string) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onChoose: (id: string, label: string) => void;
  onPress: (button: ClippyOfferButton) => void;
  onChangeLanguage: (lang: string) => void;
  onClose: () => void;
}

const NO_OFFERS: ClippyOffers = { buttons: [], suggestions: [], change: null };
const INACTIVE_CHAT: ClippyChatState = {
  active: false,
  messages: [],
  offers: NO_OFFERS,
  busy: false,
  failed: false,
};
const CONVERSATION_BUSY = "clippy-conversation";

export interface UseClippyOptions {
  playerRef: MutableRefObject<ClippyPlayer | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onHereRef?: MutableRefObject<(() => void) | null>;
  carryRef?: MutableRefObject<boolean>;
  onPlaceRef?: MutableRefObject<((place: Place | null) => void) | null>;
  onPeekRef?: MutableRefObject<((then: () => void) => boolean) | null>;
  // Holds a remark's speaking animation until the phone dock has arrived.
  sayGateRef?: MutableRefObject<((run: () => void) => void) | null>;
  // Tells the phone dock that the resume iframe reports its own scrolling.
  onResumeScrollRef?: MutableRefObject<(() => void) | null>;
}

const TYPING_BUSY_MS = 1500;
const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock"]);
const MOVE_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
const MEDIA_EVENTS = ["play", "pause", "ended", "emptied"] as const;

function rectOf(r: { left: number; top: number; width: number; height: number }): Rect {
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

type BatteryLike = {
  level: number;
  charging: boolean;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
};

function nodeElement(node: Node | null): Element | null {
  if (!node) return null;
  return node instanceof Element ? node : node.parentElement;
}

function inEditable(node: Node | null): boolean {
  const el = nodeElement(node);
  if (!el) return false;
  const field = el.closest<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
  if (field) return !field.readOnly;
  return el instanceof HTMLElement && el.isContentEditable;
}

function inDriveA(node: Node | null): boolean {
  return !!nodeElement(node)?.closest('[data-explorer-drive="A"]');
}

function normalizeText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

// True when the selection is all an element from its common ancestor up to the window shows.
function coversWholeElement(start: Element, stop: Element | null, selectionText: string): boolean {
  const wanted = normalizeText(selectionText);
  if (!wanted) return false;
  // Inline children (such as <em> in a sentence) do not make a selection whole on their own.
  let startEl: Element | null = start;
  while (startEl && startEl !== stop) {
    const display = window.getComputedStyle(startEl).display;
    if (!display.startsWith("inline") && display !== "contents") break;
    startEl = startEl.parentElement;
  }
  const last = stop ?? document.body;
  for (let el: Element | null = startEl; el; el = el.parentElement) {
    if (normalizeText(el.textContent) === wanted) return true;
    if (el === last) break;
  }
  return false;
}

export function useClippy({
  playerRef,
  canvasRef,
  onHereRef,
  carryRef,
  onPlaceRef,
  onPeekRef,
  sayGateRef,
  onResumeScrollRef,
}: UseClippyOptions) {
  const store = useStore();
  const [bubble, setBubble] = useState<ClippyBubbleState | null>(null);
  const [chat, setChat] = useState<ClippyChatState>(INACTIVE_CHAT);
  const [draft, setDraftState] = useState("");
  const draftRef = useRef("");
  const chatApiRef = useRef<ChatApi | null>(null);
  const tellRef = useRef<(event: ClippyEvent) => void>(() => {});

  const setDraft = useCallback((text: string) => {
    draftRef.current = text;
    setDraftState(text);
  }, []);

  const chatActions = useMemo<ClippyChatActions>(
    () => ({
      onDraft: (text) => {
        setDraft(text);
        chatApiRef.current?.onDraft(text);
      },
      onFocus: () => chatApiRef.current?.onFocus(),
      onSubmit: () => chatApiRef.current?.onSubmit(),
      onChoose: (id, label) => chatApiRef.current?.onChoose(id, label),
      onPress: (button) => chatApiRef.current?.onPress(button),
      onChangeLanguage: (lang) => chatApiRef.current?.onChangeLanguage(lang),
      onClose: () => chatApiRef.current?.onClose(),
    }),
    [setDraft],
  );

  useEffect(() => {
    // StrictMode runs setup, cleanup, setup again in dev. Only the live setup may touch the
    // brain, so start once the discarded setup's cleanup has had its chance to cancel.
    let cancelled = false;
    let teardown: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      teardown = start();
    }, 0);

    function start() {
    const words = createWords({
      texts: CLIPPY_TEXTS,
      names: clippyNames,
      lang: currentLanguage,
    });
    const storage = safeStorage();
    const brain = createBrain({
      now: () => Date.now(),
      random: Math.random,
      storage,
      data: clippyData,
      lines: LINES,
      words,
      describeCopy,
    });

    const tracked = new Map<string, string>();
    const clippyOpened = new Set<string>();
    let toldTop: string | null | undefined = undefined;
    let ride = 0;
    let bubbleSeq = 0;
    let lastWritingTake: WritingTakeName | null = null;
    let speaking: { key: string; facts: Facts } | null = null;
    let left = false;
    let leaving = false;
    let stopped = false;

    // --- Typed conversation with Clippy, kept apart from the spoken remarks ---
    let dialogueOpen = false;
    let dialogueSeq = 0;
    let chatActive = false;
    let partsLang: string | null = null;
    const session = createSession({
      adapter: { answer, choose, press, tick, redact, address },
      pageLang: () => currentLanguage(),
      window: () => currentTopWhat(),
      onNote: (note) =>
        tell({ type: "answer-note", key: storedAnswerNoteKey(note.key), facts: note.facts }),
    });
    function publishChat(state: ClippySessionState) {
      setChat({
        active: true,
        messages: lastMessages(state.messages),
        offers: state.offers,
        busy: state.busy,
        failed: state.error === "failed",
      });
    }
    const unsubscribeChat = session.subscribe((state) => {
      if (chatActive) publishChat(state);
    });

    function ensureParts(always: boolean) {
      const lang = currentLanguage();
      if (!always && partsLang === lang) return;
      partsLang = lang;
      loadParts(lang);
    }

    function activateChat() {
      if (chatActive || !dialogueOpen) return;
      chatActive = true;
      ensureParts(false);
      publishChat(session.getState());
    }

    function runIntents(intents: ClippyIntent[]) {
      for (const intent of intents) {
        switch (intent.type) {
          case "open-window":
            if (intent.props) {
              store.set(addWindowAtom, {
                window: "computer",
                props: { initialPath: intent.props.initialPath },
              });
            } else {
              store.set(addWindowAtom, intent.window as WindowKey);
            }
            break;
          case "open-project":
            store.set(addWindowAtom, {
              window: "experiences",
              props: { initialUrl: projectUrl(intent.id) },
            });
            break;
          case "open-blog":
            store.set(addWindowAtom, {
              window: "experiences",
              props: { initialUrl: blogUrl },
            });
            break;
          case "open-log":
            store.set(addWindowAtom, openInNotepad(intent.path, { clippyLog: true }));
            break;
          case "open-link":
            window.open(intent.url, "_blank", "noopener,noreferrer");
            break;
          case "email":
            window.location.href = "mailto:" + intent.address;
            break;
          case "language":
            void i18next.changeLanguage(intent.lang);
            loadParts(intent.lang);
            partsLang = intent.lang;
            break;
          case "rain":
            requestRain();
            break;
          case "leave":
            endDialogue({ type: "send-away" });
            break;
        }
      }
    }

    // Keeps the brain from starting its own remarks while the visitor is writing to him.
    function setConversationBusy(on: boolean) {
      const before = storage.getItem(CLIPPY_KEY);
      const todo = brain.handle({ type: "busy", what: CONVERSATION_BUSY, on });
      if (storage.getItem(CLIPPY_KEY) !== before) notifyClippyMemoryChanged();
      if (!on && todo.some((action) => action.do === "say")) {
        // A remark that came up as the dialogue closed is settled as read, not shown.
        const settleBefore = storage.getItem(CLIPPY_KEY);
        const settle = brain.handle({ type: "read" });
        if (storage.getItem(CLIPPY_KEY) !== settleBefore) notifyClippyMemoryChanged();
        for (const action of [...todo, ...settle]) {
          if (action.do === "say" || action.do === "hush") continue;
          act([action]);
        }
        return;
      }
      if (todo.length) act(todo);
    }

    function endDialogue(event: ClippyEvent) {
      const wasDialogue = dialogueOpen;
      dialogueOpen = false;
      dialogueSeq += 1;
      chatActive = false;
      session.close();
      partsLang = null;
      setChat(INACTIVE_CHAT);
      setDraft("");
      setBubble(null);
      tell(event);
      if (wasDialogue) setConversationBusy(false);
    }

    const chatApi: ChatApi = {
      onDraft(text) {
        if (text.trim() !== "" && dialogueOpen) activateChat();
      },
      onFocus() {
        ensureParts(true);
      },
      async onSubmit() {
        const current = session;
        if (!dialogueOpen || current.getState().busy) return;
        const text = draftRef.current;
        if (!text.trim()) return;
        activateChat();
        ensureParts(false);
        const seq = dialogueSeq;
        const result = await current.send(text);
        if (seq !== dialogueSeq) return;
        runIntents(current.drainIntents());
        if (seq !== dialogueSeq) return;
        if (result.ok) {
          if (draftRef.current === text) setDraft("");
        } else {
          setDraft(result.keepText ?? text);
        }
      },
      async onChoose(id, label) {
        const current = session;
        if (!dialogueOpen || current.getState().busy) return;
        const seq = dialogueSeq;
        const result = await current.choose(id, label);
        if (seq !== dialogueSeq) return;
        runIntents(current.drainIntents());
        if (seq !== dialogueSeq) return;
        if (!result.ok && result.keepText !== undefined) setDraft(result.keepText);
      },
      async onPress(button) {
        const current = session;
        if (!dialogueOpen || current.getState().busy) return;
        const seq = dialogueSeq;
        const result = await current.press(button);
        if (seq !== dialogueSeq) return;
        runIntents(current.drainIntents());
        if (seq !== dialogueSeq) return;
        if (!result.ok && result.keepText !== undefined) setDraft(result.keepText);
      },
      onChangeLanguage(lang) {
        if (!dialogueOpen) return;
        session.changeLanguage(lang);
        loadParts(lang);
        partsLang = lang;
        void i18next.changeLanguage(lang);
        runIntents(session.drainIntents());
      },
      onClose() {
        if (dialogueOpen) endDialogue({ type: "read" });
      },
    };
    chatApiRef.current = chatApi;

    // The same-tab Notepad and Explorer listen to the memory event, so tell them when it changed.
    function handleEvent(event: ClippyEvent): Action[] {
      const before = storage.getItem(CLIPPY_KEY);
      const todo = brain.handle(event);
      if (storage.getItem(CLIPPY_KEY) !== before) notifyClippyMemoryChanged();
      return todo;
    }

    function handleTick(): Action[] {
      const before = storage.getItem(CLIPPY_KEY);
      const todo = brain.tick();
      if (storage.getItem(CLIPPY_KEY) !== before) notifyClippyMemoryChanged();
      return todo;
    }

    function tell(event: ClippyEvent) {
      act(handleEvent(event));
    }
    tellRef.current = tell;

    const onNotesSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: unknown; shown?: unknown }>).detail;
      if (!detail || typeof detail.text !== "string" || typeof detail.shown !== "string") return;
      tell({ type: "notes-saved", text: detail.text, shown: detail.shown });
    };
    window.addEventListener(CLIPPY_SAVE_EVENT, onNotesSaved);

    function act(todo: Action[]) {
      const player = playerRef.current;
      for (const x of todo) {
        if (x.do === "say") {
          if (dialogueOpen && !x.fromClick) continue;
          if (!brain.fits(x.id)) {
            tell({ type: "top", what: currentTopWhat() });
            continue;
          }
          const follow = x.follow;
          const text = words.line(x.key, x.facts) ?? x.text ?? "";
          speaking = { key: x.key, facts: x.facts };
          bubbleSeq += 1;
          setBubble({
            id: bubbleSeq,
            text,
            fromClick: x.fromClick,
            followLabelKey: follow?.label,
            onFollow: follow
              ? () => {
                  if (dialogueOpen) endDialogue({ type: "follow" });
                  else tell({ type: "follow" });
                  openFollow(follow.open);
                }
              : undefined,
            onDismiss: () => endDialogue({ type: "dismiss" }),
            onSendAway: x.maySendAway ? () => endDialogue({ type: "send-away" }) : undefined,
            onRead: () => {
              if (x.fromClick && chatActive) return;
              endDialogue({ type: "read" });
            },
          });
          if (x.fromClick) {
            dialogueOpen = true;
            dialogueSeq += 1;
            session.start(text);
            chatActive = false;
            partsLang = null;
            setChat(INACTIVE_CHAT);
            setDraft("");
            setConversationBusy(true);
          }
          if (player && x.animation && !carryRef?.current) {
            const animation = writingAnimation(x.animation, player);
            const atMost = isWritingTake(animation) ? Infinity : 4500;
            const play = () => player.play(animation, { cut: true, atMost });
            const gate = sayGateRef?.current;
            if (gate) gate(play);
            else play();
          }
        } else if (x.do === "hush") {
          if (dialogueOpen) continue;
          hush();
        } else if (x.do === "gesture") {
          if (!player || carryRef?.current) continue;
          if (x.animation === "Hearing_1") {
            player.lookAside();
          } else {
            player.play(x.animation, { cut: true });
          }
        } else if (x.do === "glance") {
          if (!quietGesture()) continue;
          if (playGlance(x.what)) continue;
          // A window is in the state before its element is: look once the page has drawn it.
          const what = x.what;
          requestAnimationFrame(() => {
            if (!stopped) playGlance(what);
          });
        } else if (x.do === "write") {
          if (player && quietGesture() && !writingIsActive(player)) {
            const animation = writingAnimation("Writing", player);
            player.play(animation, { priority: PRIORITY.idle, patient: true, atMost: Infinity });
          }
        } else if (x.do === "sleep") {
          player?.play("IdleSnooze", { priority: PRIORITY.idle, patient: true, hold: true });
        } else if (x.do === "wake") {
          player?.release("IdleSnooze");
        } else if (x.do === "ride-out") {
          ride += 1;
          player?.play("GoodBye", { priority: PRIORITY.ride, cut: true, atMost: Infinity });
        } else if (x.do === "ride-in") {
          const mine = ++ride;
          const here = () => {
            if (mine !== ride) return;
            const todoNow = handleEvent({ type: "here" });
            if (todoNow.length) act(todoNow);
            onHereRef?.current?.();
          };
          if (!player) {
            here();
            continue;
          }
          const comes = () => {
            if (mine !== ride) return;
            if (!player.away) player.play("Hide", { priority: PRIORITY.ride });
            if (player.still) {
              // A still player never runs the ride; he is there at once.
              player.play("Greeting", { priority: PRIORITY.ride, atMost: Infinity });
              here();
            } else {
              player.play("Greeting", {
                priority: PRIORITY.ride,
                atMost: Infinity,
                onEnd: here,
              });
            }
          };
          if (x.peek && !player.still && onPeekRef?.current) {
            const handled = onPeekRef.current(() => {
              if (mine === ride) comes();
            });
            if (!handled) comes();
          } else {
            comes();
          }
        } else if (x.do === "headphones") {
          if (!player) continue;
          if (x.on) player.play("Hearing_1", { hold: true });
          else player.release("Hearing_1");
        }
      }
    }

    // Writing uses a picked take; every other animation name stays as it is.
    function writingAnimation(name: string, player: ClippyPlayer): string {
      if (name !== "Writing" || player.still) return name;
      lastWritingTake = pickWritingTake(Math.random, lastWritingTake);
      return lastWritingTake;
    }

    function hush() {
      speaking = null;
      setBubble(null);
    }

    function quietGesture() {
      const player = playerRef.current;
      return (
        !!player &&
        !player.away &&
        !player.still &&
        !carryRef?.current &&
        (!player.current || player.current.priority === PRIORITY.idle) &&
        player.queue.length < 2
      );
    }

    function playGlance(what: string): boolean {
      const player = playerRef.current;
      if (!player || !quietGesture()) return false;
      const canvas = canvasRef.current;
      const el = windowElForWhat(what);
      const windowRect = el?.getBoundingClientRect();
      const canvasRect = canvas?.getBoundingClientRect();
      if (!windowRect || windowRect.width <= 0 || windowRect.height <= 0 || !canvasRect) {
        return false;
      }
      player.play(lookAt(rectOf(canvasRect), rectOf(windowRect)), {
        priority: PRIORITY.idle,
        patient: true,
      });
      return true;
    }

    function openFollow(target: unknown) {
      if (typeof target !== "string") return;
      const key = (Object.keys(windowDefinitions) as WindowKey[]).find(
          (candidate) => candidate === target || windowDefinitions[candidate].id === target,
      );
      if (!key) return;
      const id = windowDefinitions[key].id;
      if (!store.get(windowsAtom).some((win) => win.id === id)) {
        clippyOpened.add(id);
      }
      store.set(addWindowAtom, key);
    }

    function currentTopWhat(): string | null {
      const top = topVisibleWindow(
        store.get(windowsAtom),
        store.get(visibleWindowStackingOrderAtom),
      );
      return top ? (tracked.get(top.id) ?? null) : null;
    }

    function syncTop(force = false) {
      const what = currentTopWhat();
      if (!force && what === toldTop) return;
      toldTop = what;
      tell({ type: "top", what });
    }

    function windowElForWhat(what: string): HTMLElement | null {
      const windows = store.get(windowsAtom);
      const order = store.get(visibleWindowStackingOrderAtom);
      const byId = new Map(windows.map((win) => [win.id, win]));
      const ids: string[] = [];
      for (let i = order.length - 1; i >= 0; i--) {
        const win = byId.get(order[i]);
        if (win && !win.minimized) ids.push(win.id);
      }
      for (const win of windows) {
        if (!ids.includes(win.id)) ids.push(win.id);
      }
      for (const id of ids) {
        if (tracked.get(id) !== what) continue;
        const el = document.querySelector<HTMLElement>(
          '[data-desktop-window="' + CSS.escape(id) + '"]',
        );
        if (el) return el;
      }
      return null;
    }

    function leave() {
      if (left) return;
      left = true;
      handleEvent({ type: "leave" });
    }

    // --- Arrive, and the windows that were already there ---
    onPlaceRef?.current?.(brain.place() as Place | null);
    act(handleEvent({ type: "arrive" }));
    for (const win of store.get(windowsAtom)) {
      const what = clippyWindowWhat(win);
      tracked.set(win.id, what);
      tell({ type: "open", what, auto: true });
    }
    syncTop(true);

    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    if (darkQuery.matches) tell({ type: "scheme", dark: true });

    // --- Windows, top and stacking order ---
    // A mouse resting on a desktop icon: which icon and since when.
    let hoverIcon: { id: string; since: number } | null = null;
    const iconIdFrom = (target: EventTarget | null): string | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>("[data-desktop-icon]")?.dataset.desktopIcon ?? null;
    };
    const onIconOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const id = iconIdFrom(event.target);
      if (!id || hoverIcon?.id === id) return;
      hoverIcon = { id, since: performance.now() };
    };
    const onIconOut = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !hoverIcon) return;
      const id = iconIdFrom(event.target);
      if (!id || id !== hoverIcon.id) return;
      if (iconIdFrom(event.relatedTarget) === hoverIcon.id) return;
      const seconds = iconHoverReport(hoverIcon.since, performance.now());
      hoverIcon = null;
      if (seconds !== null) tell({ type: "hover", icon: id, seconds });
    };
    document.addEventListener("pointerover", onIconOver);
    document.addEventListener("pointerout", onIconOut);

    const syncWindows = () => {
      const windows = store.get(windowsAtom);
      const currentIds = new Set(windows.map((win) => win.id));
      for (const [id, what] of [...tracked]) {
        if (currentIds.has(id)) continue;
        tracked.delete(id);
        tell({ type: "close", what, quiet: false });
      }
      const top = topVisibleWindow(windows, store.get(visibleWindowStackingOrderAtom));
      for (const win of windows) {
        if (tracked.has(win.id)) continue;
        const what = clippyWindowWhat(win);
        tracked.set(win.id, what);
        if (top && top.id === win.id) {
          const topWhat = tracked.get(top.id) ?? what;
          if (topWhat !== toldTop) {
            toldTop = topWhat;
            tell({ type: "top", what: topWhat });
          }
        }
        const byClippy = clippyOpened.delete(win.id);
        if (byClippy) {
          tell({ type: "open", what, by: "clippy" });
          continue;
        }
        let looked = 0;
        if (hoverIcon && hoverIcon.id === what) {
          const at = performance.now();
          looked = hoverSeconds(hoverIcon.since, at);
          // The pointer is still on the icon: leaving it later reports 0 seconds.
          hoverIcon.since = at;
        }
        tell({ type: "open", what, looked });
      }
      syncTop();
    };
    const unsubscribeWindows = [windowsAtom, visibleWindowStackingOrderAtom].map((atom) =>
      store.sub(atom, syncWindows),
    );

    // --- Busy states that silence him ---
    let screensaverOn = store.get(isScreensaverActiveAtom);
    if (screensaverOn) tell({ type: "busy", what: "screensaver", on: true });
    const unsubscribeScreensaver = store.sub(isScreensaverActiveAtom, () => {
      const on = store.get(isScreensaverActiveAtom);
      if (on === screensaverOn) return;
      screensaverOn = on;
      tell({ type: "busy", what: "screensaver", on });
    });

    const malwareBusy = () => {
      const phase = store.get(malwareAtom).phase;
      return phase !== "idle" && phase !== "unsupported";
    };
    let malwareOn = malwareBusy();
    if (malwareOn) tell({ type: "busy", what: "iloveyou", on: true });
    const unsubscribeMalware = store.sub(malwareAtom, () => {
      const on = malwareBusy();
      if (on === malwareOn) return;
      malwareOn = on;
      tell({ type: "busy", what: "iloveyou", on });
    });

    const videoPlaying = () => {
      const mediaIds = new Set(
        store
          .get(windowsAtom)
          .filter((win) => win.content === "videoPlayer")
          .map((win) => win.id),
      );
      if (mediaIds.size === 0) return false;
      for (const video of document.querySelectorAll<HTMLVideoElement>(
        "[data-desktop-window] video",
      )) {
        const holder = video.closest<HTMLElement>("[data-desktop-window]");
        const id = holder?.dataset.desktopWindow;
        if (!id || !mediaIds.has(id)) continue;
        if (!video.paused && !video.ended) return true;
      }
      return false;
    };
    let videoOn = videoPlaying();
    if (videoOn) tell({ type: "busy", what: "video", on: true });
    const syncVideoBusy = () => {
      const on = videoPlaying();
      if (on === videoOn) return;
      videoOn = on;
      tell({ type: "busy", what: "video", on });
    };
    for (const type of MEDIA_EVENTS) {
      document.addEventListener(type, syncVideoBusy, true);
    }

    const unsubscribePower = store.sub(poweredOffAtom, () => {
      if (store.get(poweredOffAtom)) leave();
    });
    if (store.get(poweredOffAtom)) leave();

    // --- Tabs, language and the clock ---
    const onVisibility = () => {
      if (leaving || left) return;
      tell({ type: document.hidden ? "hidden" : "visible" });
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onLanguage = () => {
      const todo = handleEvent({ type: "language" });
      if (todo.length) act(todo);
      if (speaking) {
        const text = words.line(speaking.key, speaking.facts);
        if (text !== null) {
          setBubble((previous) => (previous ? { ...previous, text } : previous));
          if (dialogueOpen && !chatActive) {
            // The remark under the field is the first message: keep it in the new language.
            session.close();
            session.start(text);
          }
        }
      }
    };
    i18next.on("languageChanged", onLanguage);

    const onSchemeChange = (event: MediaQueryListEvent) => {
      tell({ type: "scheme", dark: event.matches });
    };
    darkQuery.addEventListener("change", onSchemeChange);

    const onPageHide = () => {
      leaving = true;
      leave();
    };
    window.addEventListener("pagehide", onPageHide);

    // --- Pointer movement: at most one "moved" a second ---
    let lastMove = 0;
    const onMove = () => {
      const at = Date.now();
      if (at - lastMove < 1000) return;
      lastMove = at;
      const todo = handleEvent({ type: "moved" });
      if (todo.length) act(todo);
    };
    for (const type of MOVE_EVENTS) {
      window.addEventListener(type, onMove, { passive: true });
    }

    // --- Typing keeps him quiet; only the Terminal reports `typing` ---
    let typingOn = false;
    let typingTimer: number | undefined;
    const endTyping = () => {
      if (!typingOn) return;
      typingOn = false;
      tell({ type: "busy", what: "typing", on: false });
    };
    const startTyping = () => {
      if (!typingOn) {
        typingOn = true;
        tell({ type: "busy", what: "typing", on: true });
      }
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(endTyping, TYPING_BUSY_MS);
    };
    const onKeyDownTyping = (event: KeyboardEvent) => {
      if (MODIFIER_KEYS.has(event.key)) return;
      startTyping();
    };
    const onPointerDownTyping = () => startTyping();
    window.addEventListener("keydown", onKeyDownTyping, { passive: true });
    window.addEventListener("pointerdown", onPointerDownTyping, { passive: true });

    const onTerminalTyping = (event: KeyboardEvent) => {
      if (stopped || MODIFIER_KEYS.has(event.key)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest('[data-desktop-window="terminal"]')) return;
      tell({ type: "typing", where: "terminal" });
    };
    window.addEventListener("keydown", onTerminalTyping, true);

    // --- Copying: the page's own text, never inputs, the Terminal, A: files or the log ---
    const onCopy = (event: Event) => {
      if (stopped) return;
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      const text = selection.toString();
      if (text.trim() === "") return;
      const target = event.target instanceof Node ? event.target : null;
      const anchor = selection.anchorNode;
      const focus = selection.focusNode;
      if (inEditable(target) || inEditable(anchor) || inEditable(focus)) return;
      if (inDriveA(anchor) || inDriveA(focus)) return;
      const range = selection.getRangeAt(0);
      const start = nodeElement(range.commonAncestorContainer);
      if (!start) return;
      const windowEl = start.closest<HTMLElement>("[data-desktop-window]");
      const windowId = windowEl?.dataset.desktopWindow;
      const what = windowId ? (tracked.get(windowId) ?? windowId) : null;
      if (what === "terminal" || what === "floppy" || what === "log") return;
      const whole = coversWholeElement(start, windowEl, text);
      tell({ type: "copy", text, from: what, part: null, whole });
    };
    document.addEventListener("copy", onCopy);

    // --- Resume: copy messages from its iframe (cross-origin, so no copy events) ---
    const onResumeMessage = (event: MessageEvent) => {
      if (stopped) return;
      const iframe = [
        ...document.querySelectorAll<HTMLIFrameElement>('[data-desktop-window="resume"] iframe'),
      ].find((frame) => frame.src.startsWith(RESUME_ORIGIN));
      const sourceMatches = !!iframe && event.source === iframe.contentWindow;
        if (resumeScrollMessage({ origin: event.origin, sourceMatches, data: event.data })) {
          onResumeScrollRef?.current?.();
          return;
        }
      const part = resumeCopyPart({
        origin: event.origin,
        sourceMatches,
        data: event.data,
        parts: Object.keys(PARTS),
      });
      if (!part) return;
      tell({ type: "copy", text: "", from: "resume", part, whole: false });
    };
    window.addEventListener("message", onResumeMessage);

    // --- File changes on A: (the visitor's drive) ---
    let stopWorkspace: (() => void) | undefined;
    const subscribeWorkspace = (workspace: VisitorWorkspace) => {
      const snapshot = () => {
        const files = new Map<string, Uint8Array>();
        for (const { path, bytes } of workspace.files()) {
          if (path.endsWith("/")) continue;
          files.set(path, bytes);
        }
        return files;
      };
      let before = snapshot();
      return workspace.subscribe(() => {
        if (stopped) return;
        const now = snapshot();
        const changed = new Set<string>();
        for (const [path, bytes] of now) {
          const old = before.get(path);
          if (!old || !sameBytes(old, bytes)) changed.add(path);
        }
        for (const path of before.keys()) {
          if (!now.has(path)) changed.add(path);
        }
        before = now;
        for (const path of changed) {
          const name = path.slice(path.lastIndexOf("/") + 1);
          if (name) tell({ type: "change-file", name });
        }
      });
    };
    void getWorkspace().then(
      (workspace) => {
        if (stopped) return;
        stopWorkspace = subscribeWorkspace(workspace);
      },
      () => {},
    );

    // --- Winamp: audio or video playing wears his headphones ---
    const musicPlaying = () => {
      const status = store.get(winampPlaybackStatusAtom);
      return status === "playing" || status === "buffering";
    };
    let musicOn = musicPlaying();
    tell({ type: "music", on: musicOn });
    const unsubscribeMusic = store.sub(winampPlaybackStatusAtom, () => {
      const on = musicPlaying();
      if (on === musicOn) return;
      musicOn = on;
      tell({ type: "music", on });
    });

    // --- Offline and battery, where the browser has them ---
    const onConnection = (event: Event) => {
      tell({ type: "connection", online: event.type === "online" });
    };
    window.addEventListener("online", onConnection);
    window.addEventListener("offline", onConnection);
    if (!navigator.onLine) tell({ type: "connection", online: false });

    let stopBattery: (() => void) | undefined;
      const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> })
        .getBattery;
    if (typeof getBattery === "function") {
      void getBattery.call(navigator).then(
        (battery) => {
          if (stopped) return;
          const report = () => {
            tell({
              type: "battery",
              percent: Math.round(battery.level * 100),
              charging: battery.charging,
            });
          };
          report();
          battery.addEventListener("levelchange", report);
          battery.addEventListener("chargingchange", report);
          stopBattery = () => {
            battery.removeEventListener("levelchange", report);
            battery.removeEventListener("chargingchange", report);
          };
        },
        () => {},
      );
    }

    const brainTimer = window.setInterval(() => {
      syncVideoBusy();
      const todo = handleTick();
      if (todo.length) act(todo);
    }, 250);

    return () => {
      stopped = true;
      window.clearInterval(brainTimer);
      window.clearTimeout(typingTimer);
      for (const unsubscribe of unsubscribeWindows) unsubscribe();
      unsubscribeScreensaver();
      unsubscribeMalware();
      unsubscribePower();
      unsubscribeMusic();
      stopWorkspace?.();
      stopBattery?.();
      for (const type of MEDIA_EVENTS) {
        document.removeEventListener(type, syncVideoBusy, true);
      }
      document.removeEventListener("visibilitychange", onVisibility);
      i18next.off("languageChanged", onLanguage);
      darkQuery.removeEventListener("change", onSchemeChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener(CLIPPY_SAVE_EVENT, onNotesSaved);
      for (const type of MOVE_EVENTS) {
        window.removeEventListener(type, onMove);
      }
      window.removeEventListener("keydown", onKeyDownTyping);
      window.removeEventListener("pointerdown", onPointerDownTyping);
      window.removeEventListener("keydown", onTerminalTyping, true);
      document.removeEventListener("copy", onCopy);
      window.removeEventListener("message", onResumeMessage);
      window.removeEventListener("online", onConnection);
      window.removeEventListener("offline", onConnection);
      document.removeEventListener("pointerover", onIconOver);
      document.removeEventListener("pointerout", onIconOut);
      unsubscribeChat();
      session.close();
      if (chatApiRef.current === chatApi) chatApiRef.current = null;
      tellRef.current = () => {};
      leave();
    };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      teardown?.();
    };
  }, [
    store,
    playerRef,
    canvasRef,
    onHereRef,
    carryRef,
    onPlaceRef,
    onPeekRef,
    sayGateRef,
    onResumeScrollRef,
    setBubble,
    setChat,
    setDraft,
  ]);

  const click = useCallback(() => {
    tellRef.current({ type: "click" });
  }, []);

  const tell = useCallback((event: ClippyEvent) => {
    tellRef.current(event);
  }, []);

  return { bubble, click, tell, chat, draft, chatActions };
}
