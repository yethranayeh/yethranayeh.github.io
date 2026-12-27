import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, MessageBox } from "react95-tailwind";
import { useTranslation } from "react-i18next";

import { MenuBar, type Menu } from "@/components/windows/MenuBar";
import { ScrollArea } from "@/components/windows/ScrollArea";
import { useCloseCheck, useWindowContext } from "@/components/windows/WindowContext";
import type { WindowContentProps } from "@/config/windowContent";
import { useWindowTitle } from "@/hooks/useWindowTitle";
import {
  playButtonSound,
  playMessageBoxButtonSound,
  playTypingEdit,
  prepareTypingSound,
} from "@/utils/interactionSounds";
import { answerNoteText } from "../Clippy/answers/loader";
import { requestClippyNotesSaved } from "../Clippy/clippyMemory";
import {
  clippyLanguage,
  nextClippyLogUpdate,
  renderClippyLog,
  renderClippyLogFromRaw,
} from "../Clippy/logText";
import { useClippyAnswerNotes, useClippyNotesSnapshot } from "../Clippy/useClippyLog";
import { useWorkspace } from "../VisitorWorkspace/browser-workspace";
import { downloadFile } from "../VisitorWorkspace/export";
import { workspaceErrorMessage, type WorkspaceTranslator } from "../VisitorWorkspace/messages";
import { sameBytes, textContent, type VisitorWorkspace } from "../VisitorWorkspace/workspace";
import { loadedSourceText, loadSourceText } from "./sourceText";
import styles from "./Notepad.module.scss";

/** The file as it was last read or saved. The bytes tell whether it changed elsewhere since. */
type FileContent = { text: string; bytes: Uint8Array };

function fromText(text: string): FileContent {
  return { text, bytes: new TextEncoder().encode(text) };
}

function readVisitorFile(workspace: VisitorWorkspace, path: string): FileContent {
  const bytes = workspace.read(path);
  return { text: textContent(bytes), bytes };
}

function loadedSource(path: string) {
  const text = loadedSourceText(path);
  return text === undefined ? undefined : fromText(text);
}

type LogSelection = {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none" | undefined;
  scrollTop: number;
};

export function Notepad({ path, readOnly, url, textKey, clippyLog }: WindowContentProps["notepad"]) {
  const { t, i18n } = useTranslation("content");
  const { isActive, close } = useWindowContext();
  const workspace = useWorkspace();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const notesSnapshot = useClippyNotesSnapshot();
  const logLang = clippyLanguage(i18n.resolvedLanguage ?? i18n.language);
  useClippyAnswerNotes(logLang, clippyLog === true);
  const logText = clippyLog
    ? renderClippyLogFromRaw(notesSnapshot, logLang, answerNoteText)
    : undefined;
  const localText = readOnly && textKey ? t(textKey) : undefined;
  const [file, setFile] = useState(() => {
    if (clippyLog) return fromText(logText ?? "");
    return readOnly && !url && !textKey ? loadedSource(path) : undefined;
  });
  const [draft, setDraft] = useState(file?.text ?? "");
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [wordWrap, setWordWrap] = useState(true);
  const [question, setQuestion] = useState<"close" | "reload">();
  const shownRef = useRef(clippyLog ? (logText ?? "") : "");
  const draftRef = useRef(draft);
  const pendingReplaceRef = useRef(false);
  const pendingSelectionRef = useRef<LogSelection | null>(null);

  const name = path.split(/[\\/]/).pop()!;
  const isLoaded = clippyLog || localText !== undefined || file !== undefined;
  const text = localText ?? draft;
  const dirty = localText === undefined && isLoaded && file !== undefined && draft !== file.text;
  const canEdit = isLoaded && (clippyLog || !readOnly) && !busy;

  useWindowTitle(
    `${dirty ? "*" : ""}${name} - ${t("notepad.title")}${readOnly ? ` (${t("notepad.readOnly")})` : ""}`,
  );

  const closeNow = useCloseCheck(() => {
    if (busy) return false;
    if (dirty) setQuestion("close");
    return !dirty;
  });

  const [focusOnOpen] = useState(isActive);
  useLayoutEffect(() => {
    // On a touch screen the focus would bring up the keyboard before the text can be read.
    if (focusOnOpen && !matchMedia("(pointer: coarse)").matches) textRef.current?.focus();
  }, [focusOnOpen]);

  // The log's live update compares against the newest draft, including one typed since the last commit.
  useLayoutEffect(() => {
    draftRef.current = draft;
  });

  // Clippy's log follows his notes while it is open: a new note appends, a save replaces.
  useLayoutEffect(() => {
    if (!clippyLog || logText === undefined) return;
    if (logText === shownRef.current) return;
    const area = textRef.current;
    const selection: LogSelection | undefined = area
      ? {
          start: area.selectionStart,
          end: area.selectionEnd,
          direction: area.selectionDirection ?? undefined,
          scrollTop: area.scrollTop,
        }
      : undefined;
    const result = nextClippyLogUpdate({
      shown: shownRef.current,
      draft: draftRef.current,
      next: logText,
      replace: pendingReplaceRef.current,
    });
    shownRef.current = result.shown;
    pendingReplaceRef.current = false;
    setFile(fromText(logText));
    if (result.draft !== draftRef.current) {
      if (selection) pendingSelectionRef.current = selection;
      setDraft(result.draft);
    }
  }, [clippyLog, logText]);

  // Put the caret and scroll back where the visitor had them after the log text grew.
  useLayoutEffect(() => {
    if (!clippyLog) return;
    const pending = pendingSelectionRef.current;
    if (!pending) return;
    pendingSelectionRef.current = null;
    const area = textRef.current;
    if (!area) return;
    const length = area.value.length;
    area.setSelectionRange(
      Math.min(pending.start, length),
      Math.min(pending.end, length),
      pending.direction,
    );
    area.scrollTop = pending.scrollTop;
  }, [clippyLog, draft]);

  useEffect(() => {
    // Filling the field leaves the caret at the end of the text.
    if (isLoaded && document.activeElement === textRef.current)
      textRef.current?.setSelectionRange(0, 0);
  }, [isLoaded]);

  useEffect(() => {
    if (!question) return;
    const text = textRef.current;
    return () => text?.focus();
  }, [question]);

  useEffect(() => {
    if (clippyLog || !readOnly || isLoaded || downloadFailed) return;
    let closed = false;
    const load = url
      ? fetch(url).then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.text();
        })
      : loadSourceText(path);
    load.then(
      (text) => {
        if (closed) return;
        setFile(fromText(text));
        setDraft(text);
      },
      () => {
        if (!closed) setDownloadFailed(true);
      },
    );
    return () => {
      closed = true;
    };
  }, [clippyLog, readOnly, isLoaded, downloadFailed, path, url]);

  // Without unsaved text the window follows the file. A file that is gone leaves its last text.
  useEffect(() => {
    if (clippyLog || readOnly || !workspace || dirty) return;
    const follow = () => {
      if (isLoaded && !workspace.exists(path)) return;
      try {
        const next = readVisitorFile(workspace, path);
        setFile(next);
        setDraft(next.text);
        setError(undefined);
      } catch (err) {
        setError(err instanceof Error ? err : "notepad.openFailed");
      }
    };
    follow();
    return workspace.subscribe(follow);
  }, [clippyLog, readOnly, workspace, dirty, isLoaded, path]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (clippyLog) {
      if (!dirty || busy) return false;
      setError(undefined);
      pendingReplaceRef.current = true;
      requestClippyNotesSaved(draft, file?.text ?? "");
      return true;
    }
    if (!workspace || !file) return false;
    setBusy(true);
    setError(undefined);
    try {
      await workspace.saveText(path, draft, file.bytes);
      setFile(fromText(draft));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : "notepad.saveFailed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function reload() {
    if (clippyLog) {
      const next = renderClippyLog(logLang, undefined, answerNoteText);
      shownRef.current = next;
      setFile(fromText(next));
      setDraft(next);
      setError(undefined);
      pendingReplaceRef.current = false;
      return;
    }
    if (!workspace) return;
    try {
      const next = readVisitorFile(workspace, path);
      setFile(next);
      setDraft(next.text);
      setError(undefined);
    } catch (err) {
      setError(err instanceof Error ? err : "notepad.reloadFailed");
    }
  }

  function changeElsewhere() {
    if (clippyLog || readOnly || !workspace || !isLoaded || busy) return undefined;
    if (!workspace.exists(path)) return "gone";
    if (!dirty) return undefined;
    try {
      return sameBytes(workspace.read(path), file.bytes) ? undefined : "changed";
    } catch {
      return "changed";
    }
  }
  const elsewhere = changeElsewhere();
  const problem = elsewhere
    ? t(`notepad.${elsewhere}`)
    : error !== undefined
      ? error instanceof Error
        ? workspaceErrorMessage(error, t as unknown as WorkspaceTranslator)
        : t(error as "notepad.openFailed" | "notepad.saveFailed" | "notepad.reloadFailed")
      : downloadFailed
        ? t("notepad.loadFailed")
        : "";

  const menus: Menu[] = [
    {
      label: t("notepad.file"),
      items: [
        ...(readOnly
          ? []
          : [
              {
                label: t("notepad.save"),
                hint: "Ctrl+S",
                onSelect: () => void save(),
                disabled: !dirty || busy,
              },
              {
                label: t("notepad.reload"),
                onSelect: () => (dirty ? setQuestion("reload") : reload()),
                disabled: !isLoaded || busy,
              },
            ]),
        {
          label: t("notepad.download"),
          onSelect: () =>
            downloadFile(name, new TextEncoder().encode(text), "text/plain;charset=utf-8"),
          disabled: !isLoaded,
        },
        { separator: true },
        { label: t("notepad.exit"), onSelect: close },
      ],
    },
    {
      label: t("notepad.edit"),
      items: [
        {
          label: t("notepad.selectAll"),
          hint: "Ctrl+A",
          onSelect: () => {
            textRef.current?.focus();
            textRef.current?.select();
          },
          disabled: !isLoaded,
        },
        { separator: true },
        {
          label: t("notepad.wordWrap"),
          checked: wordWrap,
          onSelect: () => setWordWrap(!wordWrap),
        },
      ],
    },
  ];

  return (
    <section
      className={styles.notepad}
      aria-label={`${name} - ${t("notepad.title")}`}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          if (canEdit && dirty && !question) void save();
        }
      }}
    >
      <div className={styles.content} inert={question !== undefined}>
        <MenuBar menus={menus} aria-label={t("notepad.menu")} />
        <ScrollArea target={textRef} className={styles.textArea}>
          <textarea
            ref={textRef}
            className={styles.text}
            aria-label={t("notepad.text")}
            value={isLoaded || problem ? text : t("notepad.loading")}
            readOnly={!canEdit}
            spellCheck={false}
            wrap={wordWrap ? "soft" : "off"}
            onClick={canEdit ? () => void prepareTypingSound() : undefined}
            onChange={(event) => {
              const value = event.currentTarget.value;
              draftRef.current = value;
              setDraft(value);
              playTypingEdit(event.nativeEvent);
            }}
          />
        </ScrollArea>
        {problem && (
          <div role="alert" className={styles.problem}>
            <p>{problem}</p>
            {downloadFailed && (
              <Button
                size="sm"
                onClick={() => {
                  playButtonSound();
                  setDownloadFailed(false);
                }}
              >
                {t("notepad.retry")}
              </Button>
            )}
          </div>
        )}
      </div>
      {question === "close" && (
        <MessageBox
          placement="window"
          title={t("notepad.title")}
          icon={<img src="/icon/dialog_warning.ico" alt="" />}
          onCancel={() => setQuestion(undefined)}
          buttons={[
            {
              label: t("notepad.yes"),
              onClick: () => {
                playMessageBoxButtonSound();
                setQuestion(undefined);
                void save().then((saved) => {
                  if (saved) closeNow();
                });
              },
            },
            {
              label: t("notepad.no"),
              onClick: () => {
                playMessageBoxButtonSound();
                closeNow();
              },
            },
            {
              label: t("notepad.cancel"),
              onClick: () => {
                playMessageBoxButtonSound();
                setQuestion(undefined);
              },
            },
          ]}
        >
          {t("notepad.saveQuestion", { name, interpolation: { escapeValue: false } })}
        </MessageBox>
      )}
      {question === "reload" && (
        <MessageBox
          placement="window"
          title={t("notepad.title")}
          icon={<img src="/icon/dialog_warning.ico" alt="" />}
          onCancel={() => setQuestion(undefined)}
          buttons={[
            {
              label: t("notepad.yes"),
              onClick: () => {
                playMessageBoxButtonSound();
                setQuestion(undefined);
                reload();
              },
            },
            {
              label: t("notepad.no"),
              onClick: () => {
                playMessageBoxButtonSound();
                setQuestion(undefined);
              },
            },
          ]}
        >
          {t("notepad.reloadQuestion", { name, interpolation: { escapeValue: false } })}
        </MessageBox>
      )}
    </section>
  );
}
