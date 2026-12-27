import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";

import Flex from "@/components/Styled/Flex";

import { ClassicQuizSite } from "./ClassicQuizSite";
import { OldWebGif } from "./OldWebGif";
import { oldWebGifs } from "./oldWebGifs";
import quizStyles from "./QuizContent.module.scss";
import styles from "./IQTesterPage.module.scss";

const footerAdIds = ["free-nokia"] as const;

const questions = ["sequence", "oddOneOut", "logic", "pattern", "popup"] as const;
type QuestionId = (typeof questions)[number];
type AnswerId = "a" | "b" | "c" | "d";

const answerIds: Array<AnswerId> = ["a", "b", "c", "d"];
const correctAnswers: Record<QuestionId, AnswerId> = {
  sequence: "b",
  oddOneOut: "c",
  logic: "a",
  pattern: "b",
  popup: "a",
};

interface TestResult {
  correct: number;
  iq: number;
}

function getCorrectAnswerCount(answers: Partial<Record<QuestionId, AnswerId>>) {
  return questions.reduce((count, question) => {
    if (answers[question] === correctAnswers[question]) {
      return count + 1;
    }
    return count;
  }, 0);
}

function getResultMessage(correct: number) {
  if (correct === questions.length) {
    return "genius";
  }
  if (correct >= 3) {
    return "webmaster";
  }
  return "dialup";
}

export function IQTesterPage() {
  const { t } = useTranslation("content");
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<QuestionId, AnswerId>>>({});
  const [result, setResult] = useState<TestResult | null>(null);

  function submitTest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const correct = getCorrectAnswerCount(answers);
    setResult({ correct, iq: 85 + correct * 12 });
  }

  function restartTest() {
    setAnswers({});
    setResult(null);
    setStarted(false);
  }

  return (
    <ClassicQuizSite
      brand="IQ"
      brandAccent="Tester"
      topLine={t("explorer.iqTester.topLine")}
      tagline={t("explorer.iqTester.tagline")}
      utilityLine={t("explorer.iqTester.utilityLine")}
      leftAd={<OldWebGif gif={oldWebGifs["petersons-test-prep"]} />}
      rightAd={<OldWebGif gif={oldWebGifs["ibm-lotus-elearning"]} />}
      footer={
        <>
          <Flex wrap="wrap" align="center" justify="center" gap={8}>
            {footerAdIds.map((id) => (
              <OldWebGif key={id} gif={oldWebGifs[id]} />
            ))}
          </Flex>
          <p>{t("explorer.iqTester.disclaimer")}</p>
          <p>{t("explorer.iqTester.footer")}</p>
        </>
      }
    >
      {result ? (
        <section className={quizStyles.result} aria-live="polite">
          <p className={quizStyles.resultBadge}>
            {t(`explorer.iqTester.results.${getResultMessage(result.correct)}`)}
          </p>
          <h2>{t("explorer.iqTester.resultTitle")}</h2>
          <p className={styles.score}>{result.iq}</p>
          <p>{t("explorer.iqTester.resultFormula")}</p>
          <p className={quizStyles.correctCount}>
            {t("explorer.iqTester.correctCount", {
              correct: result.correct,
              total: questions.length,
            })}
          </p>
          <button type="button" className={quizStyles.button} onClick={restartTest}>
            {t("explorer.iqTester.retake")}
          </button>
        </section>
      ) : started ? (
        <form onSubmit={submitTest}>
          <h2 className={quizStyles.sectionTitle}>{t("explorer.iqTester.formTitle")}</h2>
          <p className={quizStyles.instruction}>{t("explorer.iqTester.formIntro")}</p>

          {questions.map((question, index) => {
            return (
              <fieldset className={quizStyles.question} key={question}>
                <legend>
                  <span className={quizStyles.questionNumber}>{index + 1}.</span>{" "}
                  {t(`explorer.iqTester.questions.${question}.prompt`)}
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
                          {t(`explorer.iqTester.questions.${question}.answers.${answer}`)}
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
              {t("explorer.iqTester.submit")}
            </button>
          </div>
        </form>
      ) : (
        <section className={quizStyles.welcome}>
          <h2>{t("explorer.iqTester.welcomeTitle")}</h2>
          <p>{t("explorer.iqTester.welcomeCopy")}</p>
          <p className={quizStyles.promise}>{t("explorer.iqTester.welcomeNote")}</p>
          <button type="button" className={quizStyles.button} onClick={() => setStarted(true)}>
            {t("explorer.iqTester.start")}
          </button>
        </section>
      )}
    </ClassicQuizSite>
  );
}
