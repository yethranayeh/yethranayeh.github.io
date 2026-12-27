import { useMemo, type MouseEvent } from "react";

import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

import { PixelDrawing } from "@/components/PixelDrawing/PixelDrawing";
import { useIsMobile } from "@/hooks/useIsMobile";
import { addWindowAtom } from "@/stores/window.atom";

import { adBannerNarrow, adBannerWide } from "./adBanner";
import { buildHomeAd, isHomeAdId, type HomeSlotId } from "./homeAds";
import { OldWebGif } from "./OldWebGif";
import { oldWebGif } from "./oldWebGifs";
import type { Page } from "./pages";

import styles from "./StartPage.module.scss";

interface HomeAdProps {
  slotId: HomeSlotId;
  onNavigate: (page: Page) => void;
  className?: string;
}

/** One banner: an owner ad drawn pixel by pixel, or an old web banner. */
export function HomeAd({ slotId, onNavigate, className }: HomeAdProps) {
  const { t, i18n } = useTranslation("content");
  const addWindow = useSetAtom(addWindowAtom);
  const isMobile = useIsMobile();
  const ownerAd = isHomeAdId(slotId);
  const ad = useMemo(
    () => (ownerAd && isHomeAdId(slotId) ? buildHomeAd(slotId, t, i18n.language) : null),
    [ownerAd, slotId, t, i18n.language],
  );
  const bannerClass = className ? `${styles.adBanner} ${className}` : styles.adBanner;

  if (!ad) {
    const gif = oldWebGif(slotId);
    return <div className={bannerClass}>{gif ? <OldWebGif gif={gif} /> : null}</div>;
  }

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (ad.page) {
      onNavigate(ad.page);
      return;
    }
    addWindow("resume");
  };

  return (
    <div className={bannerClass}>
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
