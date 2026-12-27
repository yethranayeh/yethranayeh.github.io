// Conversation state for typed Clippy messages. Pure: no DOM, React or storage.

import type { ClippyActionSpec, ClippyIntent } from "./actions";
import { mapIntents } from "./actions";
import type { ClippyAnswer, ClippyReply, ClippyTalk } from "./engine";
import type { ClippyAnswerNote } from "./notes";
import { answerNoteOf } from "./notes";

export const VISIBLE_MESSAGES = 6;
export const MESSAGE_HISTORY = 30;
export const TICK_LEAD_MS = 20;

export interface ClippyRequestOptions {
  lang: string;
  talk: ClippyTalk | null;
  window: string | null;
  now: number;
  random: number;
}

export interface ClippyTickReply {
  text?: string;
  key?: string;
}

export interface ClippyAdapter {
  answer(text: string, options: ClippyRequestOptions): Promise<ClippyAnswer>;
  choose(id: string, options: ClippyRequestOptions): Promise<ClippyAnswer>;
  press(to: string, options: ClippyRequestOptions): Promise<ClippyAnswer>;
  tick(
    talk: ClippyTalk | null,
    options: { now: number },
  ): Promise<{ reply: ClippyTickReply | null; talk: ClippyTalk }>;
  redact(text: string, lang?: string): Promise<string>;
  address(lang?: string): Promise<string>;
}

export interface ClippyMessage {
  id: number;
  from: "visitor" | "clippy";
  text: string;
}

export interface ClippyOfferButton {
  id: string;
  label: string;
  ask: boolean;
  to?: string;
}

export interface ClippyOfferSuggestion {
  id: string;
  label: string;
}

export interface ClippyLanguageOffer {
  lang: string;
  label: string;
}

export interface ClippyOffers {
  buttons: ClippyOfferButton[];
  suggestions: ClippyOfferSuggestion[];
  change: ClippyLanguageOffer | null;
}

export interface ClippyReplyInfo {
  key: string;
  scene: string;
  fork: string;
  gesture: string | null;
  effect: string | null;
  action: ClippyActionSpec | null;
}

export interface ClippySessionState {
  messages: ClippyMessage[];
  offers: ClippyOffers;
  talk: ClippyTalk | null;
  busy: boolean;
  error: string | null;
  reply: ClippyReplyInfo | null;
  language: string | null;
}

export interface ClippySendResult {
  ok: boolean;
  keepText?: string;
}

export type ClippyPressButton =
  | string
  | { id?: string; to?: string; label?: string; ask?: boolean };

export interface ClippySessionDeps {
  adapter: ClippyAdapter;
  pageLang: () => string;
  window?: () => string | null;
  now?: () => number;
  random?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  onNote?: (note: ClippyAnswerNote) => void;
}

export interface ClippySession {
  getState(): ClippySessionState;
  subscribe(listener: (state: ClippySessionState) => void): () => void;
  start(remarkText: string): ClippySessionState;
  send(rawText: string): Promise<ClippySendResult>;
  choose(id: string, label: string, spokenLang?: string): Promise<ClippySendResult>;
  press(button: ClippyPressButton, spokenLang?: string): Promise<ClippySendResult>;
  changeLanguage(lang: string): void;
  drainIntents(): ClippyIntent[];
  lastMessages(count?: number): ClippyMessage[];
  close(): void;
}

const emptyOffers = (): ClippyOffers => ({ buttons: [], suggestions: [], change: null });

function trim(messages: ClippyMessage[]): ClippyMessage[] {
  return messages.length > MESSAGE_HISTORY ? messages.slice(-MESSAGE_HISTORY) : messages;
}

/** The newest messages, oldest first, copied so callers cannot change the state. */
export function lastMessages(
  messages: readonly ClippyMessage[],
  count = VISIBLE_MESSAGES,
): ClippyMessage[] {
  if (count <= 0) return [];
  return messages.slice(-count).map((message) => ({ ...message }));
}

function offersFrom(reply: ClippyReply): ClippyOffers {
  const buttons: ClippyOfferButton[] = (Array.isArray(reply.buttons) ? reply.buttons : [])
    .filter((b) => b && typeof b === "object")
    .map((b) => {
      const id = String(b.id ?? b.to ?? "");
      const button: ClippyOfferButton = {
        id,
        label: String(b.label ?? ""),
        ask: b.ask === true,
      };
      if (typeof b.to === "string") button.to = b.to;
      return button;
    });
  const suggestions: ClippyOfferSuggestion[] = (
    Array.isArray(reply.suggestions) ? reply.suggestions : []
  )
    .filter((s) => s && typeof s === "object")
    .map((s) => ({ id: String(s.id ?? ""), label: String(s.label ?? "") }));
  const raw = (reply as { change?: unknown }).change;
  const change =
    raw && typeof raw === "object" && typeof (raw as { lang?: unknown }).lang === "string"
      ? {
          lang: (raw as { lang: string }).lang,
          label: String((raw as { label?: unknown }).label ?? ""),
        }
      : null;
  return { buttons, suggestions, change };
}

function actionNow(reply: ClippyReply): ClippyActionSpec | null {
  const action = reply.action;
  if (!action || typeof action !== "object") return null;
  const how = (action as { how?: unknown }).how;
  if (how === undefined || how === null || how === "" || how === "now") return action;
  return null;
}

export function createSession(deps: ClippySessionDeps): ClippySession {
  const now = deps.now ?? (() => Date.now());
  const random = deps.random ?? (() => Math.random());
  const currentWindow = deps.window ?? (() => null);
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));

  let state: ClippySessionState = {
    messages: [],
    offers: emptyOffers(),
    talk: null,
    busy: false,
    error: null,
    reply: null,
    language: null,
  };
  let nextId = 1;
  let intents: ClippyIntent[] = [];
  let timer: unknown = null;
  let timerSet = false;
  let generation = 0;
  let spokenLang: string | null = null;
  const listeners = new Set<(state: ClippySessionState) => void>();

  function snapshot(): ClippySessionState {
    return {
      messages: state.messages.map((message) => ({ ...message })),
      offers: {
        buttons: state.offers.buttons.map((button) => ({ ...button })),
        suggestions: state.offers.suggestions.map((suggestion) => ({ ...suggestion })),
        change: state.offers.change ? { ...state.offers.change } : null,
      },
      talk: state.talk,
      busy: state.busy,
      error: state.error,
      reply: state.reply ? { ...state.reply } : null,
      language: state.language,
    };
  }

  function setState(patch: Partial<ClippySessionState>) {
    state = { ...state, ...patch };
    const snap = snapshot();
    for (const listener of listeners) listener(snap);
  }

  function cancelTimer() {
    if (timerSet) {
      clearTimer(timer);
      timer = null;
      timerSet = false;
    }
  }

  function request(lang: string, talk: ClippyTalk | null): ClippyRequestOptions {
    return {
      lang,
      talk,
      window: currentWindow() ?? null,
      now: now(),
      random: random(),
    };
  }

  async function runTick() {
    const gen = generation;
    const talk = state.talk;
    if (!talk) return;
    try {
      const result = await deps.adapter.tick(talk, { now: now() });
      if (gen !== generation) return;
      const messages = [...state.messages];
      const text = result.reply?.text;
      if (typeof text === "string" && text) {
        messages.push({ id: nextId++, from: "clippy", text });
      }
      setState({ talk: result.talk ?? state.talk, messages: trim(messages) });
    } catch {
      if (gen !== generation) return;
      setState({ error: "failed" });
    }
  }

  function scheduleTick(due: number) {
    cancelTimer();
    const delay = Math.max(0, due - now() + TICK_LEAD_MS);
    timer = setTimer(() => {
      timer = null;
      timerSet = false;
      void runTick();
    }, delay);
    timerSet = true;
  }

  async function take(result: ClippyAnswer) {
    const reply = result.reply as ClippyReply | undefined;
    const talk = (result.talk as ClippyTalk | undefined) ?? state.talk;
    if (typeof result.lang === "string" && result.lang) spokenLang = result.lang;
    const messages = [...state.messages];
    const push = (from: "visitor" | "clippy", text: unknown) => {
      if (typeof text === "string" && text) messages.push({ id: nextId++, from, text });
    };
    if (!reply || typeof reply !== "object") {
      setState({ talk, messages: trim(messages), busy: false, error: null });
      return;
    }
    const first = reply.first as { text?: unknown } | null;
    if (first && typeof first === "object") push("clippy", first.text);
    push("clippy", reply.text);
    const tail = reply.tail as { text?: unknown } | null;
    if (tail && typeof tail === "object") push("clippy", tail.text);

    const offers = offersFrom(reply);
    const action = actionNow(reply);
    let mail: string | null = null;
    if (action && action.do === "email") {
      try {
        mail = await deps.adapter.address();
      } catch {
        mail = null;
      }
    }
    for (const intent of mapIntents(action, reply.effect, mail)) intents.push(intent);

    const info: ClippyReplyInfo = {
      key: String(reply.key ?? ""),
      scene: String(reply.scene ?? ""),
      fork: String(reply.fork ?? ""),
      gesture: typeof reply.gesture === "string" ? reply.gesture : null,
      effect: typeof reply.effect === "string" ? reply.effect : null,
      action,
    };

    const then = reply.then as { due?: unknown } | null;
    if (then && typeof then === "object" && typeof then.due === "number") {
      scheduleTick(then.due);
    } else cancelTimer();

    setState({
      messages: trim(messages),
      offers,
      talk,
      reply: info,
      busy: false,
      error: null,
    });
    const answerNote = answerNoteOf(reply.note);
    if (answerNote) deps.onNote?.(answerNote);
  }

  async function send(rawText: string): Promise<ClippySendResult> {
    if (typeof rawText !== "string") return { ok: false, keepText: "" };
    const raw = rawText.trim();
    if (!raw) return { ok: true };
    if (state.busy) return { ok: false, keepText: rawText };
    const gen = ++generation;
    cancelTimer();
    setState({ busy: true, error: null });
    const page = deps.pageLang() || "en";
    let safe: string;
    try {
      safe = await deps.adapter.redact(raw, page);
    } catch {
      if (gen !== generation) return { ok: false, keepText: rawText };
      setState({ busy: false, error: "failed" });
      return { ok: false, keepText: rawText };
    }
    if (gen !== generation) return { ok: false, keepText: rawText };
    const visitorId = nextId++;
    setState({
      messages: trim([...state.messages, { id: visitorId, from: "visitor", text: safe }]),
    });
    const options = request(page, state.talk);
    try {
      const result = await deps.adapter.answer(raw, options);
      if (gen !== generation) return { ok: false, keepText: rawText };
      await take(result);
      return { ok: true };
    } catch {
      if (gen !== generation) return { ok: false, keepText: rawText };
      setState({
        messages: state.messages.filter((message) => message.id !== visitorId),
        busy: false,
        error: "failed",
      });
      return { ok: false, keepText: rawText };
    }
  }

  async function runChoice(
    kind: "choose" | "press",
    id: string,
    label: string,
    spoken?: string,
  ): Promise<ClippySendResult> {
    if (state.busy) return { ok: false, keepText: label };
    const gen = ++generation;
    cancelTimer();
    setState({ busy: true, error: null });
    const msgId = nextId++;
    setState({
      messages: trim([...state.messages, { id: msgId, from: "visitor", text: label }]),
    });
    const lang = spoken ?? spokenLang ?? (deps.pageLang() || "en");
    const options = request(lang, state.talk);
    try {
      const result =
        kind === "choose"
          ? await deps.adapter.choose(id, options)
          : await deps.adapter.press(id, options);
      if (gen !== generation) return { ok: false, keepText: label };
      await take(result);
      return { ok: true };
    } catch {
      if (gen !== generation) return { ok: false, keepText: label };
      setState({
        messages: state.messages.filter((message) => message.id !== msgId),
        busy: false,
        error: "failed",
      });
      return { ok: false, keepText: label };
    }
  }

  function pressButton(
    button: Exclude<ClippyPressButton, string>,
    spoken?: string,
  ): Promise<ClippySendResult> {
    if (button.ask) return send(button.label ?? "");
    const id = button.to ?? button.id ?? "";
    const label = button.label ?? id;
    if (!id) return Promise.resolve({ ok: false, keepText: label });
    return runChoice("press", id, label, spoken);
  }

  const session: ClippySession = {
    getState: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start(remarkText) {
      const text = typeof remarkText === "string" ? remarkText.trim() : "";
      if (state.talk || state.messages.length || !text) return snapshot();
      setState({ messages: [{ id: nextId++, from: "clippy", text }] });
      return snapshot();
    },
    send,
    choose: (id, label, spokenLangArg) => runChoice("choose", id, label, spokenLangArg),
    press(button, spoken) {
      if (typeof button === "string") {
        const found = state.offers.buttons.find((b) => b.to === button || b.id === button);
        if (found) return pressButton(found, spoken);
        return pressButton({ id: button, to: button, label: button }, spoken);
      }
      return pressButton(button, spoken);
    },
    changeLanguage(lang) {
      if (typeof lang !== "string" || !lang) return;
      intents.push({ type: "language", lang });
      spokenLang = lang;
      setState({
        language: lang,
        offers: emptyOffers(),
      });
    },
    drainIntents() {
      const out = intents;
      intents = [];
      return out;
    },
    lastMessages(count) {
      return lastMessages(state.messages, count);
    },
    close() {
      generation++;
      cancelTimer();
      spokenLang = null;
      intents = [];
      setState({
        messages: [],
        offers: emptyOffers(),
        talk: null,
        busy: false,
        error: null,
        reply: null,
        language: null,
      });
    },
  };
  return session;
}
