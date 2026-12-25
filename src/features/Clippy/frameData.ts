import type { ClippyAnimation, ClippySheet } from "./player";

export const frame: readonly [number, number] = [124, 93];

export const sheets: Record<string, ClippySheet> = {
  RestPose: {
    columns: 1,
  },
  Congratulate: {
    columns: 8,
  },
  LookRight: {
    columns: 5,
  },
  SendMail: {
    columns: 8,
  },
  Thinking: {
    columns: 8,
  },
  Explain: {
    columns: 3,
  },
  IdleRopePile: {
    columns: 8,
  },
  Print: {
    columns: 8,
  },
  Hide: {
    columns: 3,
  },
  GetAttention: {
    columns: 8,
  },
  Save: {
    columns: 8,
  },
  GestureUp: {
    columns: 8,
  },
  Idle1_1: {
    columns: 8,
  },
  Processing: {
    columns: 8,
  },
  Alert: {
    columns: 8,
  },
  LookUpRight: {
    columns: 5,
  },
  IdleSideToSide: {
    columns: 8,
  },
  GoodBye: {
    columns: 8,
  },
  LookLeft: {
    columns: 5,
  },
  IdleHeadScratch: {
    columns: 8,
  },
  LookUpLeft: {
    columns: 5,
  },
  CheckingSomething: {
    columns: 8,
  },
  Hearing_1: {
    columns: 8,
  },
  IdleFingerTap: {
    columns: 8,
  },
  GestureLeft: {
    columns: 8,
  },
  Wave: {
    columns: 8,
  },
  GestureRight: {
    columns: 8,
  },
  Writing: {
    columns: 8,
  },
  IdleSnooze: {
    columns: 8,
  },
  LookDownRight: {
    columns: 5,
  },
  GetArtsy: {
    columns: 8,
  },
  Show: {
    columns: 3,
  },
  LookDown: {
    columns: 5,
  },
  Searching: {
    columns: 8,
  },
  EmptyTrash: {
    columns: 8,
  },
  Greeting: {
    columns: 8,
  },
  LookUp: {
    columns: 5,
  },
  GestureDown: {
    columns: 8,
  },
  LookDownLeft: {
    columns: 5,
  },
};

export const animations: Record<string, ClippyAnimation> = {
  RestPose: {
    sheet: "RestPose",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Congratulate: {
    sheet: "Congratulate",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 10,
        cell: 1,
      },
      {
        duration: 10,
        cell: 2,
      },
      {
        duration: 10,
        cell: 3,
      },
      {
        duration: 10,
        cell: 4,
      },
      {
        duration: 10,
        cell: 5,
      },
      {
        duration: 10,
        cell: 6,
      },
      {
        duration: 10,
        cell: 7,
      },
      {
        duration: 10,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 1200,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 1200,
        cell: 12,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        exitBranch: 21,
        cell: 19,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  LookRight: {
    sheet: "LookRight",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  SendMail: {
    sheet: "SendMail",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        exitBranch: 24,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        exitBranch: 26,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 27,
        cell: 26,
      },
      {
        duration: 100,
        exitBranch: 28,
        cell: 27,
      },
      {
        duration: 100,
        exitBranch: 29,
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 30,
        cell: 29,
      },
      {
        duration: 100,
        exitBranch: 31,
        cell: 30,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        cell: 40,
      },
      {
        duration: 100,
        cell: 41,
      },
      {
        duration: 100,
        cell: 42,
      },
      {
        duration: 100,
        cell: 43,
      },
      {
        duration: 100,
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        cell: 46,
      },
      {
        duration: 100,
        exitBranch: 48,
        cell: 47,
      },
      {
        duration: 100,
        exitBranch: 49,
        cell: 48,
      },
      {
        duration: 100,
        cell: 49,
      },
      {
        duration: 100,
        cell: 50,
      },
      {
        duration: 100,
        cell: 51,
      },
      {
        duration: 100,
        cell: 52,
      },
      {
        duration: 600,
        cell: null,
      },
      {
        duration: 100,
        cell: 53,
      },
      {
        duration: 100,
        cell: 54,
      },
      {
        duration: 100,
        cell: 55,
      },
      {
        duration: 100,
        cell: 56,
      },
      {
        duration: 100,
        cell: 57,
      },
      {
        duration: 100,
        cell: 58,
      },
      {
        duration: 100,
        cell: 59,
      },
      {
        duration: 100,
        cell: 60,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Thinking: {
    sheet: "Thinking",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 33,
        branching: {
          branches: [
            {
              frameIndex: 21,
              weight: 100,
            },
          ],
        },
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Explain: {
    sheet: "Explain",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 900,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleRopePile: {
    sheet: "IdleRopePile",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        exitBranch: 74,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        exitBranch: 40,
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        exitBranch: 42,
        cell: 40,
      },
      {
        duration: 100,
        cell: 41,
      },
      {
        duration: 100,
        exitBranch: 44,
        cell: 42,
      },
      {
        duration: 100,
        cell: 43,
      },
      {
        duration: 100,
        exitBranch: 46,
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        exitBranch: 48,
        cell: 46,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        exitBranch: 50,
        cell: 48,
      },
      {
        duration: 100,
        cell: 49,
      },
      {
        duration: 100,
        exitBranch: 52,
        cell: 50,
      },
      {
        duration: 100,
        cell: 51,
      },
      {
        duration: 100,
        exitBranch: 54,
        cell: 52,
      },
      {
        duration: 100,
        cell: 53,
      },
      {
        duration: 100,
        exitBranch: 56,
        cell: 54,
      },
      {
        duration: 100,
        cell: 55,
      },
      {
        duration: 100,
        exitBranch: 58,
        cell: 56,
      },
      {
        duration: 100,
        cell: 57,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 58,
      },
      {
        duration: 100,
        cell: 59,
      },
      {
        duration: 100,
        exitBranch: 70,
        cell: 60,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 61,
              weight: 95,
            },
          ],
        },
        cell: 61,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 61,
              weight: 25,
            },
            {
              frameIndex: 67,
              weight: 25,
            },
            {
              frameIndex: 65,
              weight: 25,
            },
          ],
        },
        cell: 62,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 63,
              weight: 95,
            },
          ],
        },
        cell: 63,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 61,
              weight: 25,
            },
            {
              frameIndex: 67,
              weight: 25,
            },
            {
              frameIndex: 63,
              weight: 25,
            },
          ],
        },
        cell: 64,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 65,
              weight: 95,
            },
          ],
        },
        cell: 65,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 61,
              weight: 25,
            },
            {
              frameIndex: 65,
              weight: 25,
            },
            {
              frameIndex: 63,
              weight: 25,
            },
          ],
        },
        cell: 64,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 67,
              weight: 95,
            },
          ],
        },
        cell: 66,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 65,
              weight: 25,
            },
            {
              frameIndex: 67,
              weight: 25,
            },
            {
              frameIndex: 63,
              weight: 25,
            },
          ],
        },
        cell: 64,
      },
      {
        duration: 100,
        exitBranch: 70,
        branching: {
          branches: [
            {
              frameIndex: 61,
              weight: 95,
            },
          ],
        },
        cell: 67,
      },
      {
        duration: 100,
        cell: 68,
      },
      {
        duration: 100,
        cell: 69,
      },
      {
        duration: 100,
        cell: 70,
      },
      {
        duration: 100,
        cell: 71,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleAtom: {
    sheet: "Thinking",
    frames: [
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 44,
              weight: 97,
            },
          ],
        },
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 33,
        branching: {
          branches: [
            {
              frameIndex: 21,
              weight: 95,
            },
          ],
        },
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Print: {
    sheet: "Print",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 150,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 450,
        cell: 22,
      },
      {
        duration: 200,
        cell: 23,
      },
      {
        duration: 100,
        exitBranch: 26,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 28,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        exitBranch: 30,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 600,
        exitBranch: 32,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 34,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        exitBranch: 36,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 600,
        exitBranch: 38,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        exitBranch: 40,
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        exitBranch: 44,
        cell: 40,
      },
      {
        duration: 600,
        cell: 41,
      },
      {
        duration: 100,
        exitBranch: 44,
        cell: 42,
      },
      {
        duration: 100,
        cell: 43,
      },
      {
        duration: 100,
        exitBranch: 46,
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        exitBranch: 48,
        cell: 46,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        exitBranch: 51,
        cell: 48,
      },
      {
        duration: 600,
        cell: 49,
      },
      {
        duration: 100,
        cell: 50,
      },
      {
        duration: 100,
        exitBranch: 53,
        cell: 51,
      },
      {
        duration: 100,
        cell: 52,
      },
      {
        duration: 100,
        cell: 53,
      },
      {
        duration: 100,
        cell: 54,
      },
      {
        duration: 100,
        cell: 55,
      },
      {
        duration: 100,
        exitBranch: 58,
        cell: 56,
      },
      {
        duration: 100,
        cell: 57,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Hide: {
    sheet: "Hide",
    frames: [
      {
        duration: 10,
        cell: 0,
      },
      {
        duration: 10,
        cell: 1,
      },
      {
        duration: 10,
        cell: 2,
      },
      {
        duration: 10,
        cell: 3,
      },
      {
        duration: 10,
        cell: null,
      },
    ],
  },
  GetAttention: {
    sheet: "GetAttention",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 150,
        cell: 10,
      },
      {
        duration: 150,
        cell: 9,
      },
      {
        duration: 150,
        cell: 10,
      },
      {
        duration: 150,
        cell: 9,
      },
      {
        duration: 150,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        exitBranch: 23,
        cell: 19,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Save: {
    sheet: "Save",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 130,
        cell: 2,
      },
      {
        duration: 130,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 10,
        cell: 7,
      },
      {
        duration: 450,
        cell: 8,
      },
      {
        duration: 100,
        exitBranch: 10,
        cell: 7,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 130,
        cell: 12,
      },
      {
        duration: 130,
        cell: 13,
      },
      {
        duration: 130,
        cell: 14,
      },
      {
        duration: 130,
        cell: 15,
      },
      {
        duration: 130,
        cell: 16,
      },
      {
        duration: 130,
        cell: 17,
      },
      {
        duration: 130,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 160,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        exitBranch: 34,
        cell: 25,
      },
      {
        duration: 450,
        cell: 26,
      },
      {
        duration: 100,
        exitBranch: 34,
        cell: 27,
      },
      {
        duration: 400,
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 34,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GetTechy: {
    sheet: "Thinking",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 33,
        branching: {
          branches: [
            {
              frameIndex: 21,
              weight: 100,
            },
          ],
        },
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GestureUp: {
    sheet: "GestureUp",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 11,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 5,
              weight: 50,
            },
          ],
        },
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 1200,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Idle1_1: {
    sheet: "Idle1_1",
    frames: [
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 37,
              weight: 20,
            },
          ],
        },
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 2,
        branching: {
          branches: [
            {
              frameIndex: 1,
              weight: 95,
            },
          ],
        },
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 300,
        exitBranch: 5,
        branching: {
          branches: [
            {
              frameIndex: 4,
              weight: 95,
            },
          ],
        },
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 16,
        branching: {
          branches: [
            {
              frameIndex: 9,
              weight: 25,
            },
            {
              frameIndex: 12,
              weight: 25,
            },
            {
              frameIndex: 15,
              weight: 25,
            },
          ],
        },
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 300,
        exitBranch: 8,
        branching: {
          branches: [
            {
              frameIndex: 7,
              weight: 94,
            },
            {
              frameIndex: 5,
              weight: 3,
            },
          ],
        },
        cell: 7,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 300,
        exitBranch: 11,
        branching: {
          branches: [
            {
              frameIndex: 10,
              weight: 94,
            },
            {
              frameIndex: 8,
              weight: 2,
            },
            {
              frameIndex: 5,
              weight: 2,
            },
          ],
        },
        cell: 10,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 300,
        exitBranch: 14,
        branching: {
          branches: [
            {
              frameIndex: 13,
              weight: 93,
            },
            {
              frameIndex: 11,
              weight: 3,
            },
            {
              frameIndex: 5,
              weight: 2,
            },
          ],
        },
        cell: 13,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 300,
        exitBranch: 17,
        branching: {
          branches: [
            {
              frameIndex: 16,
              weight: 95,
            },
          ],
        },
        cell: 16,
      },
      {
        duration: 100,
        exitBranch: 36,
        branching: {
          branches: [
            {
              frameIndex: 36,
              weight: 90,
            },
          ],
        },
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 300,
        exitBranch: 35,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 21,
      },
      {
        duration: 300,
        exitBranch: 23,
        branching: {
          branches: [
            {
              frameIndex: 22,
              weight: 94,
            },
            {
              frameIndex: 23,
              weight: 3,
            },
          ],
        },
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 35,
        branching: {
          branches: [
            {
              frameIndex: 24,
              weight: 25,
            },
            {
              frameIndex: 27,
              weight: 25,
            },
            {
              frameIndex: 30,
              weight: 25,
            },
          ],
        },
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 300,
        exitBranch: 26,
        branching: {
          branches: [
            {
              frameIndex: 25,
              weight: 94,
            },
            {
              frameIndex: 23,
              weight: 3,
            },
          ],
        },
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 300,
        exitBranch: 29,
        branching: {
          branches: [
            {
              frameIndex: 28,
              weight: 94,
            },
            {
              frameIndex: 23,
              weight: 3,
            },
          ],
        },
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 300,
        exitBranch: 32,
        branching: {
          branches: [
            {
              frameIndex: 31,
              weight: 94,
            },
            {
              frameIndex: 23,
              weight: 3,
            },
          ],
        },
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 300,
        exitBranch: 35,
        branching: {
          branches: [
            {
              frameIndex: 34,
              weight: 80,
            },
          ],
        },
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        exitBranch: 42,
        cell: 0,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 900,
        cell: 38,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Processing: {
    sheet: "Processing",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        exitBranch: 33,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        exitBranch: 31,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        exitBranch: 31,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        exitBranch: 28,
        branching: {
          branches: [
            {
              frameIndex: 7,
              weight: 100,
            },
          ],
        },
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Alert: {
    sheet: "Alert",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 500,
        exitBranch: 13,
        cell: 10,
      },
      {
        duration: 100,
        exitBranch: 13,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  LookUpRight: {
    sheet: "LookUpRight",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleSideToSide: {
    sheet: "IdleSideToSide",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 2,
        branching: {
          branches: [
            {
              frameIndex: 1,
              weight: 95,
            },
          ],
        },
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 300,
        exitBranch: 5,
        branching: {
          branches: [
            {
              frameIndex: 4,
              weight: 95,
            },
          ],
        },
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 16,
        branching: {
          branches: [
            {
              frameIndex: 9,
              weight: 25,
            },
            {
              frameIndex: 12,
              weight: 25,
            },
            {
              frameIndex: 15,
              weight: 25,
            },
          ],
        },
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 300,
        exitBranch: 8,
        branching: {
          branches: [
            {
              frameIndex: 7,
              weight: 92,
            },
            {
              frameIndex: 5,
              weight: 5,
            },
          ],
        },
        cell: 7,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 300,
        exitBranch: 11,
        branching: {
          branches: [
            {
              frameIndex: 10,
              weight: 91,
            },
            {
              frameIndex: 8,
              weight: 5,
            },
            {
              frameIndex: 5,
              weight: 2,
            },
          ],
        },
        cell: 10,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 300,
        exitBranch: 14,
        branching: {
          branches: [
            {
              frameIndex: 13,
              weight: 91,
            },
            {
              frameIndex: 11,
              weight: 3,
            },
            {
              frameIndex: 5,
              weight: 2,
            },
          ],
        },
        cell: 13,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 300,
        exitBranch: 17,
        branching: {
          branches: [
            {
              frameIndex: 16,
              weight: 75,
            },
          ],
        },
        cell: 16,
      },
      {
        duration: 100,
        exitBranch: 36,
        branching: {
          branches: [
            {
              frameIndex: 36,
              weight: 90,
            },
          ],
        },
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 300,
        exitBranch: 35,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 21,
      },
      {
        duration: 300,
        exitBranch: 23,
        branching: {
          branches: [
            {
              frameIndex: 22,
              weight: 91,
            },
            {
              frameIndex: 23,
              weight: 5,
            },
          ],
        },
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 35,
        branching: {
          branches: [
            {
              frameIndex: 24,
              weight: 25,
            },
            {
              frameIndex: 27,
              weight: 25,
            },
            {
              frameIndex: 30,
              weight: 25,
            },
          ],
        },
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 0,
        exitBranch: 26,
        branching: {
          branches: [
            {
              frameIndex: 25,
              weight: 91,
            },
            {
              frameIndex: 23,
              weight: 5,
            },
          ],
        },
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 300,
        exitBranch: 29,
        branching: {
          branches: [
            {
              frameIndex: 28,
              weight: 91,
            },
            {
              frameIndex: 23,
              weight: 5,
            },
          ],
        },
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 300,
        exitBranch: 32,
        branching: {
          branches: [
            {
              frameIndex: 31,
              weight: 91,
            },
            {
              frameIndex: 23,
              weight: 5,
            },
          ],
        },
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 35,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 300,
        exitBranch: 35,
        branching: {
          branches: [
            {
              frameIndex: 34,
              weight: 80,
            },
          ],
        },
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GoodBye: {
    sheet: "GoodBye",
    frames: [
      {
        duration: 100,
        exitBranch: 34,
        branching: {
          branches: [
            {
              frameIndex: 34,
              weight: 50,
            },
          ],
        },
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 250,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 200,
        cell: 14,
      },
      {
        duration: 200,
        cell: 15,
      },
      {
        duration: 200,
        cell: 14,
      },
      {
        duration: 200,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 200,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 37,
        branching: {
          branches: [
            {
              frameIndex: 37,
              weight: 100,
            },
          ],
        },
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: null,
      },
    ],
  },
  LookLeft: {
    sheet: "LookLeft",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleHeadScratch: {
    sheet: "IdleHeadScratch",
    frames: [
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 18,
              weight: 85,
            },
          ],
        },
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        exitBranch: 16,
        branching: {
          branches: [
            {
              frameIndex: 6,
              weight: 80,
            },
          ],
        },
        cell: 10,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        exitBranch: 16,
        branching: {
          branches: [
            {
              frameIndex: 12,
              weight: 80,
            },
          ],
        },
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
    ],
  },
  LookUpLeft: {
    sheet: "LookUpLeft",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  CheckingSomething: {
    sheet: "CheckingSomething",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 200,
        cell: 8,
      },
      {
        duration: 200,
        cell: 9,
      },
      {
        duration: 200,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        exitBranch: 52,
        cell: 12,
      },
      {
        duration: 140,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 200,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 200,
        exitBranch: 22,
        branching: {
          branches: [
            {
              frameIndex: 21,
              weight: 50,
            },
          ],
        },
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 200,
        exitBranch: 25,
        branching: {
          branches: [
            {
              frameIndex: 24,
              weight: 50,
            },
          ],
        },
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 200,
        exitBranch: 29,
        branching: {
          branches: [
            {
              frameIndex: 28,
              weight: 50,
            },
          ],
        },
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 200,
        exitBranch: 32,
        branching: {
          branches: [
            {
              frameIndex: 31,
              weight: 50,
            },
          ],
        },
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 200,
        exitBranch: 37,
        branching: {
          branches: [
            {
              frameIndex: 36,
              weight: 50,
            },
          ],
        },
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 200,
        exitBranch: 40,
        branching: {
          branches: [
            {
              frameIndex: 39,
              weight: 50,
            },
          ],
        },
        cell: 39,
      },
      {
        duration: 100,
        cell: 40,
      },
      {
        duration: 100,
        exitBranch: 50,
        cell: 41,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 14,
              weight: 75,
            },
          ],
        },
        cell: 42,
      },
      {
        duration: 100,
        cell: 43,
      },
      {
        duration: 200,
        exitBranch: 51,
        branching: {
          branches: [
            {
              frameIndex: 44,
              weight: 50,
            },
          ],
        },
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        cell: 46,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        exitBranch: 49,
        branching: {
          branches: [
            {
              frameIndex: 48,
              weight: 85,
            },
          ],
        },
        cell: 48,
      },
      {
        duration: 100,
        cell: 49,
      },
      {
        duration: 100,
        exitBranch: 52,
        branching: {
          branches: [
            {
              frameIndex: 10,
              weight: 100,
            },
          ],
        },
        cell: 50,
      },
      {
        duration: 100,
        cell: 51,
      },
      {
        duration: 100,
        cell: 52,
      },
      {
        duration: 100,
        cell: 53,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Hearing_1: {
    sheet: "Hearing_1",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 500,
        exitBranch: 32,
        cell: 10,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 6,
              weight: 60,
            },
          ],
        },
        cell: 11,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 9,
      },
      {
        duration: 500,
        branching: {
          branches: [
            {
              frameIndex: 12,
              weight: 50,
            },
          ],
        },
        cell: 11,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 400,
        exitBranch: 32,
        cell: 16,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 18,
              weight: 50,
            },
          ],
        },
        cell: 17,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 20,
      },
      {
        duration: 500,
        exitBranch: 32,
        cell: 21,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 17,
              weight: 50,
            },
          ],
        },
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 32,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        exitBranch: 32,
        branching: {
          branches: [
            {
              frameIndex: 12,
              weight: 100,
            },
          ],
        },
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GetWizardy: {
    sheet: "Congratulate",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 10,
        cell: 1,
      },
      {
        duration: 10,
        cell: 2,
      },
      {
        duration: 10,
        cell: 3,
      },
      {
        duration: 10,
        cell: 4,
      },
      {
        duration: 10,
        cell: 5,
      },
      {
        duration: 10,
        cell: 6,
      },
      {
        duration: 10,
        cell: 7,
      },
      {
        duration: 10,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 1200,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 1200,
        cell: 12,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        exitBranch: 21,
        cell: 19,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleFingerTap: {
    sheet: "IdleFingerTap",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        exitBranch: 8,
        cell: 3,
      },
      {
        duration: 100,
        exitBranch: 8,
        cell: 4,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 7,
              weight: 3,
            },
          ],
        },
        cell: 5,
      },
      {
        duration: 150,
        exitBranch: 7,
        branching: {
          branches: [
            {
              frameIndex: 6,
              weight: 98,
            },
            {
              frameIndex: 5,
              weight: 2,
            },
          ],
        },
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 8,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GestureLeft: {
    sheet: "GestureLeft",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        exitBranch: 12,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 4,
              weight: 60,
            },
          ],
        },
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 1200,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 450,
        cell: 11,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Wave: {
    sheet: "Wave",
    frames: [
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 15,
              weight: 33,
            },
          ],
        },
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        exitBranch: 13,
        cell: 3,
      },
      {
        duration: 100,
        exitBranch: 13,
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 13,
        cell: 5,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 9,
              weight: 100,
            },
          ],
        },
        cell: 6,
      },
      {
        duration: 100,
        exitBranch: 11,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        exitBranch: 11,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        exitBranch: 26,
        branching: {
          branches: [
            {
              frameIndex: 26,
              weight: 100,
            },
          ],
        },
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        exitBranch: 24,
        cell: 20,
      },
      {
        duration: 1200,
        cell: 21,
      },
      {
        duration: 100,
        exitBranch: 24,
        cell: 22,
      },
      {
        duration: 1300,
        cell: 21,
      },
      {
        duration: 50,
        cell: 23,
      },
      {
        duration: 50,
        cell: 16,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GestureRight: {
    sheet: "GestureRight",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 11,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 5,
              weight: 50,
            },
          ],
        },
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 1200,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 550,
        cell: 5,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Writing: {
    sheet: "Writing",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 26,
              weight: 45,
            },
            {
              frameIndex: 32,
              weight: 25,
            },
            {
              frameIndex: 42,
              weight: 15,
            },
          ],
        },
        cell: 12,
      },
      {
        duration: 100,
        exitBranch: 55,
        cell: 13,
      },
      {
        duration: 100,
        exitBranch: 55,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 200,
        cell: 16,
      },
      {
        duration: 200,
        exitBranch: 55,
        cell: 17,
      },
      {
        duration: 200,
        cell: 18,
      },
      {
        duration: 200,
        cell: 19,
      },
      {
        duration: 200,
        exitBranch: 55,
        cell: 20,
      },
      {
        duration: 200,
        cell: 21,
      },
      {
        duration: 200,
        cell: 22,
      },
      {
        duration: 200,
        exitBranch: 55,
        cell: 23,
      },
      {
        duration: 200,
        cell: 24,
      },
      {
        duration: 200,
        branching: {
          branches: [
            {
              frameIndex: 32,
              weight: 20,
            },
            {
              frameIndex: 42,
              weight: 15,
            },
          ],
        },
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 56,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 400,
        branching: {
          branches: [
            {
              frameIndex: 28,
              weight: 80,
            },
          ],
        },
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 30,
        cell: 29,
      },
      {
        duration: 400,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 30,
              weight: 75,
            },
          ],
        },
        cell: 30,
      },
      {
        duration: 100,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 13,
              weight: 25,
            },
            {
              frameIndex: 42,
              weight: 20,
            },
          ],
        },
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 200,
        cell: 34,
      },
      {
        duration: 200,
        exitBranch: 54,
        cell: 35,
      },
      {
        duration: 200,
        cell: 36,
      },
      {
        duration: 200,
        exitBranch: 54,
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 200,
        cell: 39,
      },
      {
        duration: 200,
        exitBranch: 55,
        cell: 40,
      },
      {
        duration: 200,
        branching: {
          branches: [
            {
              frameIndex: 13,
              weight: 25,
            },
            {
              frameIndex: 26,
              weight: 25,
            },
            {
              frameIndex: 32,
              weight: 25,
            },
          ],
        },
        cell: 41,
      },
      {
        duration: 100,
        cell: 42,
      },
      {
        duration: 100,
        exitBranch: 55,
        cell: 43,
      },
      {
        duration: 100,
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        cell: 46,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        cell: 48,
      },
      {
        duration: 100,
        cell: 49,
      },
      {
        duration: 100,
        cell: 50,
      },
      {
        duration: 100,
        cell: 51,
      },
      {
        duration: 100,
        exitBranch: 57,
        cell: 52,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 26,
              weight: 33,
            },
            {
              frameIndex: 32,
              weight: 33,
            },
            {
              frameIndex: 13,
              weight: 34,
            },
          ],
        },
        cell: 53,
      },
      {
        duration: 100,
        cell: 54,
      },
      {
        duration: 100,
        cell: 55,
      },
      {
        duration: 100,
        cell: 56,
      },
      {
        duration: 100,
        cell: 57,
      },
      {
        duration: 100,
        cell: 58,
      },
      {
        duration: 100,
        cell: 59,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleSnooze: {
    sheet: "IdleSnooze",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 400,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        exitBranch: 20,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        exitBranch: 23,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 26,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 26,
      },
      {
        duration: 200,
        cell: 27,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 28,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 29,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 30,
      },
      {
        duration: 200,
        cell: 31,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 32,
      },
      {
        duration: 200,
        cell: 33,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 34,
      },
      {
        duration: 200,
        cell: 35,
      },
      {
        duration: 200,
        cell: 36,
      },
      {
        duration: 200,
        exitBranch: 83,
        branching: {
          branches: [
            {
              frameIndex: 27,
              weight: 90,
            },
            {
              frameIndex: 46,
              weight: 5,
            },
            {
              frameIndex: 52,
              weight: 5,
            },
          ],
        },
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 39,
      },
      {
        duration: 100,
        cell: 40,
      },
      {
        duration: 1200,
        cell: 41,
      },
      {
        duration: 100,
        cell: 42,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 43,
      },
      {
        duration: 100,
        cell: 44,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 45,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 46,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 47,
      },
      {
        duration: 400,
        cell: 48,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 49,
      },
      {
        duration: 100,
        cell: 50,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 51,
      },
      {
        duration: 100,
        cell: 52,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 53,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 54,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 55,
      },
      {
        duration: 600,
        cell: 56,
      },
      {
        duration: 300,
        exitBranch: 83,
        cell: 57,
      },
      {
        duration: 300,
        exitBranch: 83,
        cell: 58,
      },
      {
        duration: 300,
        exitBranch: 60,
        cell: 59,
      },
      {
        duration: 100,
        cell: 60,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 61,
      },
      {
        duration: 100,
        cell: 62,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 63,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 64,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 65,
      },
      {
        duration: 100,
        cell: 66,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 67,
      },
      {
        duration: 200,
        cell: 68,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 69,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 70,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 71,
      },
      {
        duration: 200,
        cell: 72,
      },
      {
        duration: 200,
        exitBranch: 83,
        cell: 73,
      },
      {
        duration: 200,
        exitBranch: 75,
        branching: {
          branches: [
            {
              frameIndex: 69,
              weight: 20,
            },
          ],
        },
        cell: 74,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 75,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 76,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 77,
      },
      {
        duration: 100,
        cell: 78,
      },
      {
        duration: 100,
        exitBranch: 83,
        cell: 79,
      },
      {
        duration: 100,
        cell: 80,
      },
      {
        duration: 100,
        cell: 81,
      },
      {
        duration: 300,
        cell: 82,
      },
      {
        duration: 100,
        cell: 83,
      },
      {
        duration: 100,
        cell: 84,
      },
      {
        duration: 100,
        cell: 85,
      },
      {
        duration: 100,
        cell: 86,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  LookDownRight: {
    sheet: "LookDownRight",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GetArtsy: {
    sheet: "GetArtsy",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 400,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 2400,
        cell: 11,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        exitBranch: 22,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Show: {
    sheet: "Show",
    frames: [
      {
        duration: 10,
        cell: null,
      },
      {
        duration: 10,
        cell: 1,
      },
      {
        duration: 10,
        cell: 2,
      },
      {
        duration: 10,
        cell: 3,
      },
      {
        duration: 10,
        cell: 0,
      },
    ],
  },
  LookDown: {
    sheet: "LookDown",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Searching: {
    sheet: "Searching",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 800,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 19,
              weight: 40,
            },
          ],
        },
        cell: 19,
      },
      {
        duration: 100,
        exitBranch: 55,
        cell: 20,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 1000,
        exitBranch: 54,
        branching: {
          branches: [
            {
              frameIndex: 27,
              weight: 65,
            },
          ],
        },
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 500,
        exitBranch: 33,
        branching: {
          branches: [
            {
              frameIndex: 32,
              weight: 75,
            },
          ],
        },
        cell: 31,
      },
      {
        duration: 100,
        exitBranch: 34,
        branching: {
          branches: [
            {
              frameIndex: 32,
              weight: 50,
            },
          ],
        },
        cell: 32,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        exitBranch: 55,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 19,
              weight: 20,
            },
            {
              frameIndex: 40,
              weight: 80,
            },
          ],
        },
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        cell: 40,
      },
      {
        duration: 100,
        cell: 41,
      },
      {
        duration: 100,
        cell: 42,
      },
      {
        duration: 100,
        cell: 43,
      },
      {
        duration: 100,
        cell: 44,
      },
      {
        duration: 100,
        cell: 45,
      },
      {
        duration: 100,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 48,
              weight: 75,
            },
          ],
        },
        cell: 46,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        cell: 48,
      },
      {
        duration: 100,
        cell: 47,
      },
      {
        duration: 100,
        cell: 46,
      },
      {
        duration: 100,
        exitBranch: 55,
        branching: {
          branches: [
            {
              frameIndex: 49,
              weight: 50,
            },
          ],
        },
        cell: 49,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 28,
              weight: 100,
            },
          ],
        },
        cell: 50,
      },
      {
        duration: 100,
        cell: 51,
      },
      {
        duration: 100,
        cell: 52,
      },
      {
        duration: 100,
        cell: 53,
      },
      {
        duration: 100,
        cell: 54,
      },
      {
        duration: 100,
        cell: 55,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  EmptyTrash: {
    sheet: "EmptyTrash",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        exitBranch: 16,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        exitBranch: 23,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 100,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        exitBranch: 29,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        cell: 28,
      },
      {
        duration: 100,
        exitBranch: 31,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 900,
        cell: null,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        cell: 36,
      },
      {
        duration: 100,
        cell: 37,
      },
      {
        duration: 100,
        cell: 38,
      },
      {
        duration: 100,
        cell: 39,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  Greeting: {
    sheet: "Greeting",
    frames: [
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 30,
              weight: 40,
            },
          ],
        },
        cell: null,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 100,
        cell: 13,
      },
      {
        duration: 100,
        cell: 14,
      },
      {
        duration: 100,
        cell: 15,
      },
      {
        duration: 100,
        cell: 16,
      },
      {
        duration: 100,
        cell: 17,
      },
      {
        duration: 300,
        cell: 18,
      },
      {
        duration: 100,
        cell: 19,
      },
      {
        duration: 450,
        cell: 18,
      },
      {
        duration: 100,
        cell: 20,
      },
      {
        duration: 100,
        cell: 21,
      },
      {
        duration: 100,
        cell: 22,
      },
      {
        duration: 100,
        cell: 23,
      },
      {
        duration: 100,
        cell: 24,
      },
      {
        duration: 100,
        cell: 25,
      },
      {
        duration: 100,
        cell: 26,
      },
      {
        duration: 100,
        cell: 27,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 38,
              weight: 100,
            },
          ],
        },
        cell: 28,
      },
      {
        duration: 100,
        cell: 29,
      },
      {
        duration: 100,
        cell: 30,
      },
      {
        duration: 100,
        cell: 31,
      },
      {
        duration: 100,
        cell: 32,
      },
      {
        duration: 100,
        cell: 33,
      },
      {
        duration: 100,
        cell: 34,
      },
      {
        duration: 100,
        cell: 35,
      },
      {
        duration: 100,
        exitBranch: 38,
        cell: 36,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  LookUp: {
    sheet: "LookUp",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  GestureDown: {
    sheet: "GestureDown",
    frames: [
      {
        duration: 100,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        exitBranch: 14,
        cell: 5,
      },
      {
        duration: 100,
        cell: 6,
      },
      {
        duration: 100,
        branching: {
          branches: [
            {
              frameIndex: 5,
              weight: 50,
            },
          ],
        },
        cell: 7,
      },
      {
        duration: 100,
        cell: 8,
      },
      {
        duration: 100,
        cell: 9,
      },
      {
        duration: 100,
        exitBranch: 14,
        cell: 10,
      },
      {
        duration: 100,
        cell: 11,
      },
      {
        duration: 100,
        cell: 12,
      },
      {
        duration: 450,
        cell: 13,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  IdleEyeBrowRaise: {
    sheet: "Explain",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 900,
        cell: 3,
      },
      {
        duration: 100,
        cell: 2,
      },
      {
        duration: 100,
        cell: 1,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
  LookDownLeft: {
    sheet: "LookDownLeft",
    frames: [
      {
        duration: 100,
        exitBranch: 6,
        cell: 0,
      },
      {
        duration: 100,
        exitBranch: 5,
        cell: 1,
      },
      {
        duration: 100,
        exitBranch: 4,
        cell: 2,
      },
      {
        duration: 1200,
        cell: 3,
      },
      {
        duration: 100,
        cell: 4,
      },
      {
        duration: 100,
        cell: 5,
      },
      {
        duration: 100,
        cell: 0,
      },
    ],
  },
};
