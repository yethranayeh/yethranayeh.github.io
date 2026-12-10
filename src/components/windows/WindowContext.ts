import { createContext, useContext } from "react";

export type WindowContextValue = {
  isActive: boolean;
  isMinimized: boolean;
  isPinned: boolean;
  minimize: () => void;
  close: () => void;
  activate: () => void;
  setPinned: (pinned: boolean) => void;
  setTitle: (title: string) => void;
};

export const WindowContext = createContext<WindowContextValue | null>(null);

export function useWindowContext() {
  const context = useContext(WindowContext);
  if (!context) {
    throw new Error("useWindowContext must be used within a window");
  }
  return context;
}
