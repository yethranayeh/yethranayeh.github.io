import { useTranslation } from "react-i18next";

import { useMediaQuery } from "./useMediaQuery";

/** The Windows path of a folder inside the user's own, shortened on narrow screens. */
export function useUserPath(folders: string[] = []) {
  const { t } = useTranslation("content");
  const biggerThanSm = useMediaQuery("sm");

  return [biggerThanSm ? t("base-url") : "\\..", "alper", ...folders, ""].join("\\");
}
