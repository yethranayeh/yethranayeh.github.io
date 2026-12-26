import { useEffect, useRef, useState } from "react";
import { Button, GroupBox } from "react95-tailwind";
import { useTranslation } from "react-i18next";

import { ScrollArea } from "@/components/windows/ScrollArea";
import { speedSummary } from "./data";
import { formatNumber, formatSpeed } from "./format";
import styles from "./KeyboardProperties.module.scss";

// The Queen race text from my TypeRacer history (text 4950011, Bohemian Rhapsody).
const SAMPLE =
  "Is this the real life? Is this just fantasy? Caught in a landslide. No escape from reality. Open your eyes, look up to the skies and see. I'm just a poor boy, I need no sympathy. Because I'm easy come, easy go, Little high, little low.";
const summary = speedSummary();

/** Every letter with its index in SAMPLE, grouped into unbreakable words. */
function buildSampleWords(): { char: string; index: number }[][] {
  const words: { char: string; index: number }[][] = [];
  let index = 0;
  const parts = SAMPLE.split(" ");
  parts.forEach((word, wordIndex) => {
    const letters = [...word].map((char) => ({ char, index: index++ }));
    if (wordIndex < parts.length - 1) letters.push({ char: " ", index: index++ });
    words.push(letters);
  });
  return words;
}

const SAMPLE_WORDS = buildSampleWords();

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function SpeedTab() {
  const { t, i18n } = useTranslation("content");
  const language = i18n.language;
  const [reducedInitially] = useState(prefersReducedMotion);
  const [typed, setTyped] = useState(() => (reducedInitially ? SAMPLE.length : 0));
  const [playToken, setPlayToken] = useState(reducedInitially ? 0 : 1);
  const scrollRef = useRef<HTMLDivElement>(null);

  const averageWpm = summary.averageWpm;

  useEffect(() => {
    if (playToken === 0 || averageWpm === null || averageWpm <= 0) return;
    const delay = 60000 / (averageWpm * 5);
    if (!Number.isFinite(delay) || delay <= 0) return;
    let index = 0;
    let timer: number | undefined;
    const step = () => {
      index += 1;
      setTyped(index);
      if (index < SAMPLE.length) timer = window.setTimeout(step, delay);
    };
    timer = window.setTimeout(step, delay);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [playToken, averageWpm]);

  function replay() {
    setTyped(0);
    setPlayToken((token) => token + 1);
  }

  if (summary.raceCount === 0 || averageWpm === null) {
    return <p className={styles.empty}>{t("keyboard.speed.noRaces")}</p>;
  }

  const bestWpm = summary.bestWpm;
  const marker =
    bestWpm !== null && bestWpm > 0 ? Math.min(100, Math.max(0, (averageWpm / bestWpm) * 100)) : 0;
  const bestText = bestWpm === null ? undefined : formatSpeed(language, bestWpm);

  return (
    <ScrollArea target={scrollRef} className={styles.tabScrollArea}>
      <div ref={scrollRef} className={styles.tabScroll}>
        <div className={styles.speedTab}>
          <dl className={styles.stats}>
            <div>
              <dt>{t("keyboard.speed.average")}</dt>
              <dd>{t("keyboard.speed.wpm", { value: formatSpeed(language, averageWpm) })}</dd>
            </div>
            {summary.lastRacesAverage !== null && (
              <div>
                <dt>{t("keyboard.speed.lastRaces", { count: summary.lastRacesCount })}</dt>
                <dd>
                  {t("keyboard.speed.wpm", {
                    value: formatSpeed(language, summary.lastRacesAverage),
                  })}
                </dd>
              </div>
            )}
            <div>
              <dt>{t("keyboard.speed.races")}</dt>
              <dd>{formatNumber(language, summary.raceCount)}</dd>
            </div>
          </dl>

          {bestText !== undefined && (
            <div className={styles.scaleBlock}>
              <div
                className={styles.scale}
                role="img"
                aria-label={t("keyboard.speed.scale", { best: bestText })}
              >
                <span className={styles.scaleWord} aria-hidden="true">
                  {t("keyboard.speed.slow")}
                </span>
                <div className={styles.scaleTrack} aria-hidden="true">
                  <span className={styles.scaleMarker} style={{ left: `${marker}%` }} />
                </div>
                <span className={styles.scaleWord} aria-hidden="true">
                  {t("keyboard.speed.fast")}
                </span>
              </div>
              <div className={styles.scaleBest}>
                {t("keyboard.speed.bestValue", { value: bestText })}
              </div>
            </div>
          )}

          <GroupBox label={t("keyboard.speed.seeThisSpeed")} className={styles.sampleGroup}>
            <div className={styles.sampleRow}>
              <p className={styles.sampleText} data-testid="keyboard-speed-sample">
                {SAMPLE_WORDS.map((word, wordIndex) => (
                  <span className={styles.word} key={wordIndex} aria-hidden="true">
                    {word.map(({ char, index }) => {
                      const typedClass = index < typed ? styles.typed : "";
                      const caretClass =
                        playToken > 0
                          ? typed < SAMPLE.length
                            ? index === typed
                              ? styles.caretBefore
                              : ""
                            : index === SAMPLE.length - 1
                              ? styles.caretAfter
                              : ""
                          : "";
                      return (
                        <span
                          key={index}
                          className={`${styles.letter} ${typedClass} ${caretClass}`}
                        >
                          {char}
                        </span>
                      );
                    })}
                  </span>
                ))}
                <span className={styles.srOnly}>{SAMPLE}</span>
              </p>
              <Button size="sm" onClick={replay} className={styles.replayButton}>
                {t("keyboard.speed.replay")}
              </Button>
            </div>
            <p className={styles.sampleSource}>{t("keyboard.speed.sampleSource")}</p>
          </GroupBox>
        </div>
      </div>
    </ScrollArea>
  );
}
