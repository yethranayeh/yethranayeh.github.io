import { atom, useAtom } from "jotai";

import { AppTabs } from "@/components/AppTabs";
import { projects } from "@/config/projects";

import { Project } from "./Project";
import styles from "./ProjectsWindow.module.scss";

const activeProjectAtom = atom(projects[0].name);

export function ProjectsWindow() {
  const [activeTab, setActiveTab] = useAtom(activeProjectAtom);

  return (
    <AppTabs
      value={activeTab}
      onChange={setActiveTab}
      tabListClassName={styles.tabList}
      tabBodyProps={{ as: "article", className: styles.tabBody }}
    >
      {projects.map((project) => (
        <AppTabs.Tab key={project.id} title={project.name}>
          <Project key={project.id} project={project} />
        </AppTabs.Tab>
      ))}
    </AppTabs>
  );
}
