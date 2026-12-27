import { useMemo, type MouseEvent } from "react";

import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { PixelDrawing } from "@/components/PixelDrawing/PixelDrawing";
import { useIsMobile } from "@/hooks/useIsMobile";
import { addWindowAtom } from "@/stores/window.atom";

import { adBannerNarrow, adBannerWide } from "./adBanner";
import { buildHomeAd, type HomeAdId } from "./homeAds";
import type { Page } from "./pages";

import styles from "./StartPage.module.scss";

interface HomeAdProps {
  adId: HomeAdId;
  onNavigate: (page: Page) => void;
}

/** One ad for this visit, drawn pixel by pixel, in a wide or narrow banner. */
export function HomeAd({ adId, onNavigate }: HomeAdProps) {
  const { t, i18n } = useTranslation("content");
  const addWindow = useSetAtom(addWindowAtom);
  const isMobile = useIsMobile();
  const ad = useMemo(
    () => buildHomeAd(adId, t, i18n.language),
    [adId, t, i18n.language],
  );

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (ad.page) {
      onNavigate(ad.page);
      return;
    }
    addWindow("resume");
  };

  return (
    <div className={styles.adBanner}>
      <PixelDrawing
        drawing={isMobile ? adBannerNarrow : adBannerWide}
        data={ad.drawing}
        href={ad.href}
        onClick={onClick}
        label={ad.name}
        title={ad.tooltip}
      />
    </div>
  );
}
