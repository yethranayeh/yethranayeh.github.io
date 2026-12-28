import { useTranslation } from "react-i18next";

import { OldWebGif } from "./OldWebGif";
import { oldWebGifs } from "./oldWebGifs";

import styles from "./OldWebBookmarkButton.module.scss";

/** The "Bookmark this page" gif. Like a page of its time, it can only ask the browser to add the page. */
export function OldWebBookmarkButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation("content");

  return (
    <button
      type="button"
      className={styles.button}
      aria-label={t("explorer.bookmarkPage")}
      onClick={onClick}
    >
      <OldWebGif gif={oldWebGifs["bookmark-this-page"]} />
    </button>
  );
}
