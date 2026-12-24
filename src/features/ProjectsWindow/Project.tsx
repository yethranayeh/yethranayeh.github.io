import { useSetAtom } from "jotai";
import { Anchor, Button, Frame } from "react95-tailwind";
import { useTranslation } from "react-i18next";

import { Flex, Text } from "@/components/Styled";
import { SocialLink } from "@/components/SocialLink";
import { SVGIcon } from "@/components/SVGIcon";
import { WindowFooter } from "@/components/windows/WindowFooter";
import type { Project as ProjectData } from "@/config/projects";
import { addWindowAtom } from "@/stores/window.atom";

import Github from "@/assets/icons/github.svg?react";
import OpenIcon from "pixelarticons/svg/open.svg?react";

import styles from "./Project.module.scss";

export function Project({ project }: { project: ProjectData }) {
  const { t } = useTranslation();
  const addWindow = useSetAtom(addWindowAtom);
  const { teaser, picture, website, repo, action } = project;

  return (
    <Flex direction="column" gap={16} className={styles.layout}>
      <article className={styles.description}>
        <Text>{t(`content:project-teasers.${teaser}`)}</Text>
        {action && <Button onClick={() => addWindow(action.opens)}>{t(action.label)}</Button>}
        <Frame variant="well" className={styles.previewFrame}>
          <img
            src={picture.src}
            alt={picture.alt}
            width={picture.width}
            height={picture.height}
            className={styles.preview}
          />
        </Frame>
      </article>

      <WindowFooter>
        <Anchor href={website} target="_blank" rel="noopener noreferrer" className={styles.webLink}>
          <SVGIcon marginRight Icon={OpenIcon} />
          {t("btn.go-to-page")}
        </Anchor>
        {repo && <SocialLink Icon={Github} name="Github" link={repo} />}
      </WindowFooter>
    </Flex>
  );
}
