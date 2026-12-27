import { Suspense, use } from "react";

import { getVisitorNumber } from "@/utils/visitorNumber";

import styles from "./StartPage.module.scss";

const DIGITS = 6;

function NoNumber() {
  return (
    <span className={styles.counter} aria-hidden="true">
      {"-".repeat(DIGITS)}
    </span>
  );
}

function VisitorNumber() {
  const count = use(getVisitorNumber());
  if (count === null) {
    return <NoNumber />;
  }
  return (
    <span className={styles.counter} role="img" aria-label={String(count)}>
      {String(count).padStart(DIGITS, "0")}
    </span>
  );
}

export function VisitorCounter() {
  return (
    <Suspense fallback={<NoNumber />}>
      <VisitorNumber />
    </Suspense>
  );
}
