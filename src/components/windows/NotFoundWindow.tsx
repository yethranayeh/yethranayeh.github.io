import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { DraggableWindow } from "./DraggableWindow";
import { WindowBody } from "./WindowBody";

export function NotFoundWindow() {
  const { t } = useTranslation("content");
  const navigate = useNavigate();
  const path = useLocation().pathname.replace("/", "");

  return (
    <DraggableWindow
      title={t("404.title")}
      slotProps={{
        closeButton: {
          onClick: () => navigate("/"),
        },
      }}
    >
      <WindowBody>{t("404.descripton", { path })}</WindowBody>
    </DraggableWindow>
  );
}
