// Flattened Writing looks. Each path lists source frame indices, including repeated holds and
// the exit tail to frame 60; the takes reuse the original Writing sheet.
import { animations, frame, sheets } from "./frameData";
import type { ClippyAnimation, ClippyFrame, ClippySet } from "./player";

const span = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, offset) => from + offset);

export const writingTakePaths = {
  Writing_Reverse: [...span(0, 12), ...span(42, 53), ...span(13, 25), 26, ...span(56, 60)],
  Writing_Direct: [...span(0, 12), ...span(13, 25), ...span(26, 30), ...span(55, 60)],
  Writing_Turn: [...span(0, 12), ...span(32, 41), ...span(13, 23), ...span(55, 60)],
  Writing_TwoPasses: [
    ...span(0, 12),
    ...span(32, 41),
    ...span(32, 41),
    ...span(42, 43),
    ...span(55, 60),
  ],
  Writing_Hold: [...span(0, 12), ...span(32, 41), 26, 27, 28, 28, 28, 28, 29, 30, ...span(55, 60)],
  Writing_Short: [...span(0, 12), ...span(13, 25), ...span(32, 37), ...span(54, 60)],
} as const;

export type WritingTakeName = keyof typeof writingTakePaths;
export const writingTakeNames = Object.keys(writingTakePaths) as WritingTakeName[];

export function buildWritingTake(
  source: ClippyAnimation,
  path: readonly number[],
): ClippyAnimation {
  const frames = path.map((sourceIndex, position): ClippyFrame => {
    const sourceFrame = source.frames[sourceIndex];
    const takeFrame: ClippyFrame = { duration: sourceFrame.duration, cell: sourceFrame.cell };
    if (position === path.length - 1) return takeFrame;
    const target = sourceFrame.exitBranch ?? sourceIndex + 1;
    let exitPosition = position + 1;
    while (exitPosition < path.length && path[exitPosition] < target) exitPosition++;
    if (
      exitPosition < path.length &&
      (sourceFrame.exitBranch !== undefined || exitPosition !== position + 1)
    ) {
      takeFrame.exitBranch = exitPosition;
    }
    return takeFrame;
  });
  return { sheet: source.sheet, frames };
}

export const writingTakes: Record<WritingTakeName, ClippyAnimation> = {
  Writing_Reverse: buildWritingTake(animations.Writing, writingTakePaths.Writing_Reverse),
  Writing_Direct: buildWritingTake(animations.Writing, writingTakePaths.Writing_Direct),
  Writing_Turn: buildWritingTake(animations.Writing, writingTakePaths.Writing_Turn),
  Writing_TwoPasses: buildWritingTake(animations.Writing, writingTakePaths.Writing_TwoPasses),
  Writing_Hold: buildWritingTake(animations.Writing, writingTakePaths.Writing_Hold),
  Writing_Short: buildWritingTake(animations.Writing, writingTakePaths.Writing_Short),
};

export function isWritingTake(name: string): name is WritingTakeName {
  return Object.hasOwn(writingTakes, name);
}

export interface WritingPlayerState {
  current: { name: string } | null;
  queue: readonly { name: string }[];
}

// True while Writing or a take is current or waiting.
export function writingIsActive(player: WritingPlayerState): boolean {
  const isWriting = (name: string) => name === "Writing" || isWritingTake(name);
  return (
    (player.current !== null && isWriting(player.current.name)) ||
    player.queue.some((item) => isWriting(item.name))
  );
}

// Equal chance among all takes, or among all but the previous one.
export function pickWritingTake(
  random: () => number,
  previous: WritingTakeName | null = null,
): WritingTakeName {
  const choices =
    previous === null ? writingTakeNames : writingTakeNames.filter((name) => name !== previous);
  const index = Math.min(choices.length - 1, Math.floor(random() * choices.length));
  return choices[index];
}

export const clippySet: ClippySet = {
  frame,
  sheets,
  animations: { ...animations, ...writingTakes },
};
