import { useEffect, useLayoutEffect, useRef } from "react";

import { registerWebMcpTools, type WebMcpTool } from "./model-context";

export function useWebMcpTools<State>(
  state: State,
  createTools: (getState: () => State) => readonly WebMcpTool[],
) {
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);

  // Keep the tool identities stable while the mounted app changes state.
  useEffect(
    () =>
      registerWebMcpTools(
        document,
        createTools(() => latest.current),
      ),
    [createTools],
  );
}
