import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { MessageBox } from "react95-tailwind";

import { addBookmarkAtom } from "@/stores/bookmarks.atom";
import { playMessageBoxButtonSound } from "@/utils/interactionSounds";

import type { Page } from "./pages";

interface AddFavoriteDialogProps {
  page: Page;
  onClose: () => void;
}

/** The browser's own question before a page goes into Favorites. */
export function AddFavoriteDialog({ page, onClose }: AddFavoriteDialogProps) {
  const { t } = useTranslation("content");
  const addBookmark = useSetAtom(addBookmarkAtom);

  return (
    <MessageBox
      placement="window"
      title={t("explorer.addFavorite.title")}
      icon={<img src="/icon/folder_favorites.ico" alt="" />}
      onCancel={onClose}
      buttons={[
        {
          label: t("general:btn.ok"),
          onClick: () => {
            playMessageBoxButtonSound();
            addBookmark(page);
            onClose();
          },
        },
        {
          label: t("general:btn.cancel"),
          onClick: () => {
            playMessageBoxButtonSound();
            onClose();
          },
        },
      ]}
    >
      {t("explorer.addFavorite.message")}
    </MessageBox>
  );
}
