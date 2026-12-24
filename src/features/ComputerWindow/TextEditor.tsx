import { useEffect, useRef, useState } from "react";
import { Button } from "react95-tailwind";
import { useTranslation } from "react-i18next";
import { StatusBar } from "@/components/windows/StatusBar";
import { playTypingEdit, prepareTypingSound } from "@/utils/interactionSounds";
import { sameBytes, textContent, type VisitorWorkspace } from "../VisitorWorkspace/workspace";
import { downloadFile } from "../VisitorWorkspace/export";
import { loadedSourceText, loadSourceText } from "./sourceText";
import styles from "./ComputerWindow.module.scss";

/** A visitor file arrives with its content. The text of a source file is downloaded by the editor. */
export type EditorDocument =
  | { path: string; readOnly: false; text: string; bytes: Uint8Array }
  | { path: string; readOnly: true };

function initialContent(document: EditorDocument) {
  if (!document.readOnly) return { text: document.text, bytes: document.bytes };
  const text = loadedSourceText(document.path);
  return text === undefined ? undefined : { text, bytes: new TextEncoder().encode(text) };
}

export function TextEditor({
  document,
  workspace,
  onClose,
  onDirtyChange,
  pendingOpen,
  onCancelOpen,
  onConfirmOpen,
}: {
  document: EditorDocument;
  workspace: VisitorWorkspace;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  pendingOpen: boolean;
  onCancelOpen: () => void;
  onConfirmOpen: () => void;
}) {
  const { t } = useTranslation("content");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [initial] = useState(() => initialContent(document));
  const [draft, setDraft] = useState(initial?.text ?? "");
  const [base, setBase] = useState(initial ?? { text: "", bytes: new Uint8Array() });
  const [download, setDownload] = useState<"loading" | "failed" | "done">(
    initial ? "done" : "loading",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const dirty = draft !== base.text;
  const canEdit = !document.readOnly && !busy;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  useEffect(() => {
    if (download !== "loading") return;
    let closed = false;
    loadSourceText(document.path).then(
      (text) => {
        if (closed) return;
        setBase({ text, bytes: new TextEncoder().encode(text) });
        setDraft(text);
        setDownload("done");
      },
      () => {
        if (!closed) setDownload("failed");
      },
    );
    return () => {
      closed = true;
    };
  }, [download, document.path]);
  useEffect(
    () =>
      workspace.subscribe(() => {
        if (dirty || document.readOnly) return;
        try {
          const bytes = workspace.read(document.path);
          const text = textContent(bytes);
          setBase({ text, bytes });
          setDraft(text);
        } catch {
          setError(t("computer.fileGone"));
        }
      }),
    [workspace, document.path, document.readOnly, dirty, t],
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await workspace.saveText(document.path, draft, base.bytes);
      setBase({ text: draft, bytes: new TextEncoder().encode(draft) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save file.");
    } finally {
      setBusy(false);
    }
  }
  function reload() {
    try {
      const bytes = workspace.read(document.path);
      const text = textContent(bytes);
      setBase({ text, bytes });
      setDraft(text);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reload file.");
    }
  }
  let changed = false;
  if (!document.readOnly) {
    try {
      changed = !sameBytes(workspace.read(document.path), base.bytes);
    } catch {
      changed = true;
    }
  }
  return (
    <dialog
      ref={dialogRef}
      className={`${styles.dialog} ${styles.editor}`}
      aria-label={`${t("computer.editor")} ${document.path}`}
      onCancel={(event) => {
        event.preventDefault();
        if (dirty) setDiscard(true);
        else onClose();
      }}
    >
      <header>
        {document.path.split("/").pop()} {dirty ? "*" : ""} - {t("computer.editor")}
        {document.readOnly ? ` (${t("computer.readOnlyShort")})` : ""}
      </header>
      <div className={styles.actions}>
        {!document.readOnly && (
          <Button size="sm" disabled={!dirty || busy} onClick={() => void save()}>
            {t("computer.save")}
          </Button>
        )}
        {download === "failed" && (
          <Button size="sm" onClick={() => setDownload("loading")}>
            {t("computer.retry")}
          </Button>
        )}
        <Button
          size="sm"
          disabled={busy || download !== "done"}
          onClick={() =>
            downloadFile(
              document.path.split("/").pop()!,
              new TextEncoder().encode(draft),
              "text/plain;charset=utf-8",
            )
          }
        >
          {t("computer.download")}
        </Button>
        {!document.readOnly && (
          <Button size="sm" disabled={busy} onClick={() => (dirty ? setDiscard(true) : reload())}>
            {t("computer.reload")}
          </Button>
        )}
        <Button size="sm" disabled={busy} onClick={() => (dirty ? setDiscard(true) : onClose())}>
          {t("terminal.close")}
        </Button>
      </div>
      <textarea
        aria-label={t("computer.text")}
        value={download === "loading" ? t("computer.sourceLoading") : draft}
        readOnly={!canEdit}
        spellCheck={false}
        onClick={canEdit ? () => void prepareTypingSound() : undefined}
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          playTypingEdit(event.nativeEvent);
        }}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "s") {
            event.preventDefault();
            if (!document.readOnly && dirty && !busy) void save();
          }
        }}
      />
      {(error || changed || download === "failed") && (
        <p role="alert" className={styles.error}>
          {error || t(changed ? "computer.changed" : "computer.sourceFailed")}
        </p>
      )}
      <StatusBar>
        <StatusBar.Cell grow role="status">
          {document.readOnly
            ? t("computer.readOnly")
            : dirty
              ? t("computer.unsaved")
              : t("computer.saved")}
        </StatusBar.Cell>
      </StatusBar>
      {(discard || pendingOpen) && (
        <div role="alertdialog" aria-label={t("computer.unsaved")} className={styles.discard}>
          <p>{t("computer.discardDescription")}</p>
          <Button
            size="sm"
            onClick={() => {
              setDiscard(false);
              if (pendingOpen) onConfirmOpen();
              else onClose();
            }}
          >
            {pendingOpen ? t("computer.discardOpen") : t("computer.discardClose")}
          </Button>{" "}
          {!pendingOpen && (
            <Button
              size="sm"
              onClick={() => {
                setDiscard(false);
                reload();
              }}
            >
              {t("computer.discardReload")}
            </Button>
          )}{" "}
          <Button
            size="sm"
            onClick={() => {
              setDiscard(false);
              onCancelOpen();
            }}
          >
            {t("computer.cancel")}
          </Button>
        </div>
      )}
    </dialog>
  );
}
