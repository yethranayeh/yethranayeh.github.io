import type { ReactNode } from "react";
import { useRef } from "react";

import Flex from "@/components/Styled/Flex";
import { ScrollArea } from "@/components/windows/ScrollArea";

import styles from "./ClassicQuizSite.module.scss";

interface ClassicQuizSiteProps {
  theme?: "webSurfer";
  brand: string;
  brandAccent: string;
  topLine: string;
  tagline: string;
  utilityLine: string;
  children: ReactNode;
  footer: ReactNode;
  leftAd?: ReactNode;
  rightAd?: ReactNode;
}

export function ClassicQuizSite({
  theme,
  brand,
  brandAccent,
  topLine,
  tagline,
  utilityLine,
  children,
  footer,
  leftAd,
  rightAd,
}: ClassicQuizSiteProps) {
  const pageRef = useRef<HTMLElement>(null);
  return (
    <ScrollArea target={pageRef} className={styles.pageArea}>
      <main ref={pageRef} className={`${styles.page} readable ${theme ? styles[theme] : ""}`}>
        <Flex align="flex-start" justify="center" gap={16}>
          {leftAd && <div className={styles.adRail}>{leftAd}</div>}
          <article className={styles.site}>
            <div className={styles.topLine}>{topLine}</div>

            <header className={styles.header}>
              <h1 className={styles.wordArt}>
                <span>{brand}</span> <span className={styles.wordArtAccent}>{brandAccent}</span>
              </h1>
              <p className={styles.tagline}>{tagline}</p>
            </header>

            <div className={styles.utilityLine}>{utilityLine}</div>
            <div className={styles.content}>{children}</div>
            <footer className={styles.footer}>{footer}</footer>
          </article>
          {rightAd && <div className={styles.adRail}>{rightAd}</div>}
        </Flex>
      </main>
    </ScrollArea>
  );
}
