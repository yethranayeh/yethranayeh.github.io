import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";

import Flex from "@/components/Styled/Flex";

import { ClassicQuizSite } from "./ClassicQuizSite";
import { OldWebGif } from "./OldWebGif";
import { oldWebGifs } from "./oldWebGifs";
import quizStyles from "./QuizContent.module.scss";

const footerAdIds = [
  "nokia-usa-official",
  "nokia-personal-screens",
  "tum-nokia-oyunlari",
  "ucretsiz-kisa-mesaj",
] as const;

const questions = [
  "underConstruction",
  "newSite",
  "slowConnection",
  "bookmarks",
  "homepage",
] as const;
const outcomes = ["forum", "collector", "wanderer", "webmaster"] as const;
type QuestionId = (typeof questions)[number];
type OutcomeId = (typeof outcomes)[number];
type AnswerId = "a" | "b" | "c" | "d";

const answerIds: Array<AnswerId> = ["a", "b", "c", "d"];
const outcomeForAnswer: Record<AnswerId, OutcomeId> = {
  a: "forum",
  b: "collector",
  c: "wanderer",
  d: "webmaster",
};

function getWebPersonality(answers: Partial<Record<QuestionId, AnswerId>>): OutcomeId {
  const counts: Record<OutcomeId, number> = {
    forum: 0,
    collector: 0,
    wanderer: 0,
    webmaster: 0,
  };

  for (const question of questions) {
    const answer = answers[question];
    if (answer) {
      const outcome = outcomeForAnswer[answer];
      counts[outcome] += 1;
    }
  }

  const highestCount = Math.max(...outcomes.map((outcome) => counts[outcome]));
  for (let index = questions.length - 1; index >= 0; index -= 1) {
    const answer = answers[questions[index]];
    if (!answer) {
      continue;
    }

    const outcome = outcomeForAnswer[answer];
    if (counts[outcome] === highestCount) {
      return outcome;
    }
  }

  return outcomes[0];
}

export function WebSurferTestPage() {
  const { t } = useTranslation("content");
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<QuestionId, AnswerId>>>({});
  const [result, setResult] = useState<OutcomeId | null>(null);

  function submitTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(getWebPersonality(answers));
  }

  function restartTest() {
    setAnswers({});
    setResult(null);
    setStarted(false);
  }

  return (
    <ClassicQuizSite
      theme="webSurfer"
      brand="Web"
      brandAccent="Surfer Test"
      topLine={t("explorer.webSurferTest.topLine")}
      tagline={t("explorer.webSurferTest.tagline")}
      utilityLine={t("explorer.webSurferTest.utilityLine")}
      footer={
        <>
          <Flex wrap="wrap" align="center" justify="center" gap={8}>
            {footerAdIds.map((id) => (
              <OldWebGif key={id} gif={oldWebGifs[id]} />
            ))}
          </Flex>
          <p>{t("explorer.webSurferTest.disclaimer")}</p>
          <p>{t("explorer.webSurferTest.footer")}</p>
        </>
      }
    >
      {result ? (
        <section className={quizStyles.result} aria-live="polite">
          <p className={quizStyles.resultBadge}>{t("explorer.webSurferTest.resultBadge")}</p>
          <h2>{t("explorer.webSurferTest.resultTitle")}</h2>
          <p className={quizStyles.categoryName}>
            {t(`explorer.webSurferTest.results.${result}.name`)}
          </p>
          <p>{t(`explorer.webSurferTest.results.${result}.description`)}</p>
          <p className={quizStyles.correctCount}>{t("explorer.webSurferTest.resultNote")}</p>
          <button type="button" className={quizStyles.button} onClick={restartTest}>
            {t("explorer.webSurferTest.retake")}
          </button>
        </section>
      ) : started ? (
        <form onSubmit={submitTest}>
          <h2 className={quizStyles.sectionTitle}>{t("explorer.webSurferTest.formTitle")}</h2>
          <p className={quizStyles.instruction}>{t("explorer.webSurferTest.formIntro")}</p>

          {questions.map((question, index) => {
            return (
              <fieldset className={quizStyles.question} key={question}>
                <legend>
                  <span className={quizStyles.questionNumber}>{index + 1}.</span>{" "}
                  {t(`explorer.webSurferTest.questions.${question}.prompt`)}
                </legend>
                <div className={quizStyles.answers}>
                  {answerIds.map((answer) => {
                    const inputId = `${question}-${answer}`;
                    return (
                      <label className={quizStyles.answer} htmlFor={inputId} key={answer}>
                        <input
                          id={inputId}
                          type="radio"
                          name={question}
                          value={answer}
                          required
                          checked={answers[question] === answer}
                          onChange={() => {
                            setAnswers((current) => ({ ...current, [question]: answer }));
                          }}
                        />
                        <span>
                          {t(`explorer.webSurferTest.questions.${question}.answers.${answer}`)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <div className={quizStyles.actions}>
            <button type="submit" className={quizStyles.button}>
              {t("explorer.webSurferTest.submit")}
            </button>
          </div>
        </form>
      ) : (
        <section className={quizStyles.welcome}>
          <h2>{t("explorer.webSurferTest.welcomeTitle")}</h2>
          <p>{t("explorer.webSurferTest.welcomeCopy")}</p>
          <p className={quizStyles.promise}>{t("explorer.webSurferTest.welcomeNote")}</p>
          <button type="button" className={quizStyles.button} onClick={() => setStarted(true)}>
            {t("explorer.webSurferTest.start")}
          </button>
        </section>
      )}
    </ClassicQuizSite>
  );
}
