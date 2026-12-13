import { useAtom, useAtomValue } from "jotai";

import { useWindowContext } from "@/components/windows/WindowContext";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  winampCurrentTrackAtom,
  winampSignalAtom,
  winampVisualizerModeAtom,
} from "@/stores/winamp.atom";

import { ModernVisualizer, VisualizerPicker } from "../ModernVisualizer";
import { resolveMode } from "./modes";

import styles from "./Visualizer.module.scss";

export function VisualizerWindow({ isVisible }: { isVisible: boolean }) {
  const { isActive } = useWindowContext();
  const fullscreenShell = useIsMobile();
  const signal = useAtomValue(winampSignalAtom);
  const track = useAtomValue(winampCurrentTrackAtom);
  const [preferredMode, setMode] = useAtom(winampVisualizerModeAtom);
  const ambientOnly = Boolean(track?.youtube);
  const mode = resolveMode(preferredMode, ambientOnly);

  return (
    <div className={styles.detached}>
      <div className={styles.toolbar}>
        <VisualizerPicker
          mode={mode}
          ambientOnly={ambientOnly}
          onChange={(value) => {
            if (value !== "video") {
              setMode(value);
            }
          }}
        />
      </div>
      <ModernVisualizer
        mode={mode}
        signal={signal}
        visible={isVisible && (!fullscreenShell || isActive)}
      />
    </div>
  );
}
