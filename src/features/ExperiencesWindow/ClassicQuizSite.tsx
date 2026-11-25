import type { ReactNode } from "react";

import styles from "./ClassicQuizSite.module.scss";

interface ClassicQuizSiteProps {
  brand: string;
  brandAccent: string;
  topLine: string;
  tagline: string;
  utilityLine: string;
  children: ReactNode;
  footer: ReactNode;
}

export function ClassicQuizSite({
  brand,
  brandAccent,
  topLine,
  tagline,
  utilityLine,
  children,
  footer,
}: ClassicQuizSiteProps) {
  return (
    <main className={styles.page}>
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
    </main>
  );
}
