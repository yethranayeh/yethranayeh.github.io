import ReactDOM from "react-dom";

/**
 * React 19 removed `findDOMNode`, and react95 4 still calls it in `Slider` (the video player), always
 * with a DOM element, for which it returned that element. Without this, opening a video crashes the
 * whole site. Must be imported before react95.
 *
 * A bridge only: commit 3 of PORT-112 removes react95, and removes this file and its import in
 * `main.tsx` with it.
 */
(ReactDOM as unknown as { findDOMNode: (node: Element | null) => Element | null }).findDOMNode = (
  node,
) => node;
