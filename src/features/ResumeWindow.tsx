import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Frame } from "react95-tailwind";

import { Anchor } from "@/components/Anchor";
import { Flex } from "@/components/Styled";
import { SocialLink } from "@/components/SocialLink";
import { MailLink } from "@/components/MailLink";
import { ScrollArea } from "@/components/windows/ScrollArea";
import { WindowBody } from "@/components/windows/WindowBody";
import { WindowFooter } from "@/components/windows/WindowFooter";

import Github from "@/assets/icons/github.svg?react";
import LinkedIn from "@/assets/icons/linkedin.svg?react";

import styles from "./ResumeWindow.module.scss";

export function ResumeWindow() {
  const { i18n, t } = useTranslation("content");
  const frameRef = useRef<HTMLDivElement>(null);
  const resumeUrl =
    "https://resume.aktasalper.com/" + (i18n.language === "en" ? "" : `${i18n.language}/`);

  return (
    <>
      <WindowBody as="article" className={styles.body}>
        <Anchor href={resumeUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>
          {t("resume.openExternal")}
        </Anchor>
        <ScrollArea target={frameRef} className={styles.frameArea}>
          <Frame variant="field" ref={frameRef} className={styles.frame}>
            <iframe title="Resume" src={resumeUrl} className={styles.iframe} />
          </Frame>
        </ScrollArea>
      </WindowBody>
      <WindowFooter>
        <MailLink />
        <Flex gap={12}>
          <SocialLink Icon={Github} name="Github" link="https://github.com/yethranayeh" />
          <SocialLink
            Icon={LinkedIn}
            name="LinkedIn"
            link="https://www.linkedin.com/in/aktasalper/"
          />
        </Flex>
      </WindowFooter>
    </>
  );
}
