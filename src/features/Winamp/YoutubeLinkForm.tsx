import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import type { WinampTrack } from "@/stores/winamp.atom";
import { parseYoutubeTrack } from "./youtubeTrack";
import { useWinampTypingSounds } from "./winampTypingSounds";

interface YoutubeLinkFormProps {
  onAdd(track: WinampTrack): void;
  onClose(): void;
}

export function YoutubeLinkForm({ onAdd, onClose }: YoutubeLinkFormProps) {
  const { t } = useTranslation();
  const linkTypingSounds = useWinampTypingSounds();
  const [link, setLink] = useState("");
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();

  return (
    <form
      className="wa-youtube-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const track = parseYoutubeTrack(link);
        if (!track) {
          setInvalid(true);
          return;
        }
        onAdd(track);
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <label className="wa-youtube-field">
        {t("content:winamp.youtubeLink")}
        <input
          type="url"
          value={link}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => {
            linkTypingSounds.onChange(event);
            setLink(event.currentTarget.value);
            setInvalid(false);
          }}
          onKeyDown={linkTypingSounds.onKeyDown}
          onPointerDown={linkTypingSounds.onPointerDown}
        />
      </label>
      {invalid && (
        <div className="wa-youtube-error" id={errorId} role="alert">
          {t("content:winamp.invalidYoutubeLink")}
        </div>
      )}
      <div className="wa-youtube-actions">
        <button type="submit" className="wa-mini-pill">
          {t("content:winamp.addYoutubeLink")}
        </button>
        <button type="button" className="wa-mini-pill" onClick={onClose}>
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
