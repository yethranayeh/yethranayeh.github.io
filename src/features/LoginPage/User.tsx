import { useContext, useEffect, useState } from "react";
import { Button, TextInput } from "react95-tailwind";
import { useTranslation } from "react-i18next";
import useSound from "use-sound";

import { playTypingSound, prepareTypingSound } from "@/utils/interactionSounds";
import { setBodyLoadingState } from "@/utils/setBodyLoadingState";

import { Flex } from "@/components/Styled";
import { BlinkingEyesAvatar } from "@/components/BlinkingEyesAvatar";
import { SVGIcon } from "@/components/SVGIcon";

import ArrowRight from "pixelarticons/svg/arrow-right.svg?react";

import { AuthContext } from "@/context/AuthContext";
import { isLoggedOutKey } from "@/config/storage";

import styles from "./User.module.scss";
import { useAtom, useSetAtom } from "jotai";
import { soundAtom } from "@/stores/soundAtom";
import { resetDesktopWindowsAtom } from "@/stores/window.atom";

export function User() {
  const { setIsLoggedIn } = useContext(AuthContext);
  const { t } = useTranslation();
  const [sound] = useAtom(soundAtom);
  const resetDesktopWindows = useSetAtom(resetDesktopWindowsAtom);

  const [isFormError, setIsFormError] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [playLogin] = useSound("/audio/login.mp3", { volume: 0.25, soundEnabled: sound.enabled });
  const [playError] = useSound("/audio/error.mp3", { volume: 0.5, soundEnabled: sound.enabled });

  useEffect(() => {
    const timeout = setTimeout(() => setIsFormError(false), 820);

    return () => clearTimeout(timeout);
  }, [isFormError]);

  return (
    <Flex gap={12} className={styles.container}>
      <BlinkingEyesAvatar />
      <Flex direction="column" gap={8} className={styles.formContainer}>
        <label htmlFor="password" className={styles["label-user"]}>
          <span>Alper</span>
          <span className={styles["user-role"]}>{t("content:user.title")}</span>
        </label>
        <Flex
          as="form"
          gap={8}
          className={isFormError ? styles.formError : undefined}
          onInvalid={() => {
            setIsFormError(true);
            setShowHint(true);
            playError();
          }}
          onSubmit={(e) => {
            e.preventDefault();
            playLogin();
            resetDesktopWindows();
            setIsLoggedIn(true);
            setBodyLoadingState("false");
            localStorage.setItem(isLoggedOutKey, "false");
          }}
        >
          <TextInput
            required
            id="password"
            fullWidth
            minLength={6}
            className={styles.input}
            placeholder={t("password")}
            onClick={() => void prepareTypingSound()}
            onChange={({ nativeEvent }) =>
              playTypingSound("data" in nativeEvent && nativeEvent.data === " ")
            }
          />
          <Button type="submit" className={styles.button} title={t("btn.login")}>
            <SVGIcon Icon={ArrowRight} />
          </Button>
        </Flex>
        <p className={styles.hint} data-visible={showHint}>
          {t("content:login-screen.hint")}
        </p>
      </Flex>
    </Flex>
  );
}
