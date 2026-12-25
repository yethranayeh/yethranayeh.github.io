// Plays one animation at a time from small sheets. A running animation plays to its end, or leaves
// through its exitBranch when something more important waits. Only what has to happen this moment
// (a remark, a look back) cuts it, and never a bike ride or the headphones.
//
// An animation whose sheet is not there yet is asked for and waits; he goes on with what he does.
//   sheets  { has(name), load(name, done) }, done(true) when it is there, done(false) if it failed
//   draw    draw(name, cell): cell null is nothing, 0 the rest pose, n the n-th picture of the sheet

export interface ClippyFrame {
  duration: number;
  exitBranch?: number;
  branching?: { branches: { frameIndex: number; weight: number }[] };
  cell: number | null;
}

export interface ClippyAnimation {
  sheet: string;
  frames: ClippyFrame[];
}

export interface ClippySheet {
  columns: number;
}

export interface ClippySet {
  frame: readonly [number, number];
  sheets: Record<string, ClippySheet>;
  animations: Record<string, ClippyAnimation>;
}

export interface ClippySheets {
  has(name: string): boolean;
  load(name: string, done: (there: boolean) => void): void;
}

export interface SheetImages extends ClippySheets {
  image(sheet: string): HTMLImageElement | undefined;
}

export const PRIORITY = { idle: 0, line: 1, ride: 2 } as const;
export type ClippyPriority = (typeof PRIORITY)[keyof typeof PRIORITY];

// Still picture per animation for reduced motion. Others use the frame that is shown longest.
export const POSES: Record<string, number> = {
  Hearing_1: 9,
  IdleSnooze: 40,
  IdleAtom: 21,
  GetTechy: 21,
  Thinking: 21,
};
export const GONE = ["GoodBye", "Hide"];
export const COMES = ["Greeting", "Show"];
export const WHOLE = [...GONE, ...COMES, "Hearing_1"];
// Held for long, these go around in this part only, so that he does not get up in between.
export const ROUND: Record<string, [number, number]> = { IdleSnooze: [27, 81] };
export const TOO_LATE = 2500; // a small movement whose sheet took longer than this is not wanted any more
export const LOOK_ASIDE = 21; // in Hearing_1: he looks to the side, headphones on

const ready: ClippySheets = {
  has: () => true,
  load: (_name, done) => done(true),
};

export interface ClippyPlayerOptions {
  draw: (name: string, cell: number | null) => void;
  set: ClippySet;
  sheets?: ClippySheets;
  random?: () => number;
  onFrame?: (name: string, frame: number, total: number) => void;
  away?: boolean;
}

export interface PlayOptions {
  priority?: ClippyPriority;
  hold?: boolean;
  cut?: boolean;
  patient?: boolean;
  pose?: number;
  atMost?: number;
  onStart?: () => void;
  onEnd?: (finished: boolean) => void;
}

interface QueuedAnimation {
  name: string;
  priority: ClippyPriority;
  hold: boolean;
  pose: number | undefined;
  atMost: number;
  onStart?: (() => void) | null;
  onEnd?: (finished: boolean) => void;
  cut: boolean;
  patient: boolean;
  waits: boolean;
  exiting?: boolean;
}

interface CurrentAnimation extends QueuedAnimation {
  frame: number;
  spent: number;
  exiting: boolean;
}

export class ClippyPlayer {
  readonly draw: (name: string, cell: number | null) => void;
  readonly set: ClippySet;
  readonly sheets: ClippySheets;
  readonly random: () => number;
  readonly onFrame: (name: string, frame: number, total: number) => void;
  away: boolean;
  queue: QueuedAnimation[] = [];
  current: CurrentAnimation | null = null;
  still = false;
  timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor({
    draw,
    set,
    sheets = ready,
    random = Math.random,
    onFrame = () => {},
    away = false,
  }: ClippyPlayerOptions) {
    this.draw = draw;
    this.set = set;
    this.sheets = sheets;
    this.random = random;
    this.onFrame = onFrame;
    this.away = away;
    this.rest();
  }

  private animation(name: string): ClippyAnimation {
    const animation = this.set.animations[name];
    if (!animation) {
      throw new Error("No animation " + name);
    }
    return animation;
  }

  rest(): void {
    this.draw("RestPose", this.away ? null : 0);
    this.onFrame(this.away ? "away" : "RestPose", 0, 1);
  }

  // patient: wait until he finished what he does. hold: loop until release(). atMost: leave politely after this many milliseconds.
  play(
    name: string,
    {
      priority = PRIORITY.line,
      hold = false,
      cut = false,
      patient = false,
      pose,
      atMost = 9000,
      onStart,
      onEnd,
    }: PlayOptions = {},
  ): boolean {
    if (this.disposed) {
      return false;
    }
    if (!this.set.animations[name]) {
      throw new Error("No animation " + name);
    }
    if (
      priority === PRIORITY.idle &&
      !patient &&
      (this.current || this.queue.length || this.away)
    ) {
      return false;
    }
    // Other small movements that still wait are out of date.
    if (cut) {
      this.queue = this.queue.filter((q) => WHOLE.includes(q.name));
    }
    const q: QueuedAnimation = {
      name,
      priority,
      hold,
      pose,
      atMost,
      onStart,
      onEnd,
      cut,
      patient,
      waits: false,
    };
    this.queue.push(q);
    if (this.sheets.has(name)) {
      this.begin(q);
      return true;
    }
    q.waits = true;
    const asked = Date.now();
    this.sheets.load(name, (there) => {
      if (this.disposed) {
        return;
      }
      q.waits = false;
      if (!this.queue.includes(q)) {
        return;
      }
      if (there && (hold || WHOLE.includes(name) || Date.now() - asked < TOO_LATE)) {
        this.begin(q);
      } else {
        this.drop(q);
      }
    });
    return true;
  }

  // Its sheet is there: now it may end what is going on.
  begin(q: QueuedAnimation): void {
    if (q.cut && this.current && !WHOLE.includes(this.current.name)) {
      clearTimeout(this.timer);
      const old = this.current;
      this.current = null;
      if (old.onEnd) {
        old.onEnd(false);
      }
    }
    if (!this.current) {
      this.next();
    } else if (!q.patient && q.priority >= this.current.priority) {
      this.leave();
    }
  }

  // It will not be played. A ride still takes him where it leads.
  drop(q: QueuedAnimation): void {
    this.queue = this.queue.filter((x) => x !== q);
    if (GONE.includes(q.name) || COMES.includes(q.name)) {
      this.away = GONE.includes(q.name);
      if (!this.current) {
        this.rest();
      }
    }
    if (q.onEnd) {
      q.onEnd(false);
    }
    if (!this.current) {
      this.next();
    }
  }

  leave(): void {
    if (this.current) {
      this.current.exiting = true;
      if (this.still || this.current.pose !== undefined) {
        this.end();
      }
    }
  }

  release(name: string): void {
    this.queue = this.queue.filter((q) => q.name !== name || !q.hold);
    if (this.current && this.current.name === name) {
      this.leave();
    }
  }

  // One frame, for as long as he is carried. False if he cannot do it now.
  pose(name: string, frame: number): boolean {
    if (this.away || (this.current && WHOLE.includes(this.current.name))) {
      return false;
    }
    return this.play(name, { cut: true, hold: true, pose: frame });
  }

  unpose(): void {
    this.queue = this.queue.filter((q) => q.pose === undefined);
    if (this.current && this.current.pose !== undefined) {
      this.leave();
    }
  }

  // With headphones on he looks aside for a moment. They stay on.
  lookAside(): boolean {
    const c = this.current;
    if (!c || c.name !== "Hearing_1" || c.exiting) {
      return false;
    }
    if (this.still) {
      clearTimeout(this.timer);
      this.draw(c.name, this.animation(c.name).frames[LOOK_ASIDE].cell);
      this.timer = setTimeout(() => {
        if (this.current === c) {
          this.draw(c.name, this.animation(c.name).frames[POSES[c.name]].cell);
        }
      }, 1200);
    } else if (c.frame >= 9 && c.frame <= 30) {
      clearTimeout(this.timer);
      c.frame = LOOK_ASIDE;
      this.show();
    }
    return true;
  }

  // Start again from nothing, for another visitor.
  reset(away: boolean): void {
    clearTimeout(this.timer);
    this.queue = [];
    this.current = null;
    this.away = away;
    this.rest();
  }

  clear(): void {
    this.queue = [];
    this.leave();
  }

  setStill(still: boolean): void {
    if (this.disposed || this.still === still) {
      return;
    }
    const c = this.current;
    this.still = still;
    if (!c) {
      return;
    }
    if (c.hold && !c.exiting) {
      this.queue.unshift({ ...c, exiting: false, onStart: null });
    }
    if (still) {
      this.end();
    } else {
      clearTimeout(this.timer);
      this.finish();
    }
  }

  next(): void {
    if (!this.queue.length || this.queue[0].waits) {
      this.rest();
      return;
    }
    const q = this.queue.shift();
    if (!q) {
      this.rest();
      return;
    }
    const comes = COMES.includes(q.name);
    if (this.away && !comes) {
      if (q.onEnd) {
        q.onEnd(false);
      }
      this.next();
      return;
    }
    this.current = { ...q, frame: 0, spent: 0, exiting: false };
    this.away = false;
    if (q.onStart) {
      q.onStart();
    }
    if (q.pose !== undefined) {
      const frames = this.animation(q.name).frames;
      this.draw(q.name, frames[q.pose].cell);
      this.onFrame(q.name, q.pose, frames.length);
      return;
    }
    if (this.still) {
      const gone = GONE.includes(q.name);
      const frames = this.animation(q.name).frames;
      let pose = POSES[q.name];
      if (pose === undefined) {
        pose = frames.reduce(
          (b, f, i) =>
            f.cell !== null && f.duration > (frames[b].cell !== null ? frames[b].duration : 0)
              ? i
              : b,
          0,
        );
      }
      this.draw(q.name, gone ? null : comes ? 0 : frames[pose].cell);
      this.onFrame(q.name + " (still)", pose, frames.length);
      if (!q.hold) {
        this.timer = setTimeout(() => this.end(), gone || comes ? 50 : 1500);
      }
      return;
    }
    this.show();
  }

  show(): void {
    const c = this.current;
    if (!c) {
      return;
    }
    const frames = this.animation(c.name).frames;
    const f = frames[c.frame];
    this.draw(c.name, f.cell);
    this.onFrame(c.name, c.frame, frames.length);
    this.timer = setTimeout(() => this.step(), f.duration);
  }

  step(): void {
    const c = this.current;
    if (!c) {
      return;
    }
    const frames = this.animation(c.name).frames;
    const f = frames[c.frame];
    c.spent += f.duration;
    if (!c.hold && c.spent > c.atMost) {
      c.exiting = true;
    }
    let to = c.frame + 1;
    if (c.exiting && f.exitBranch !== undefined && c.frame > 0) {
      to = f.exitBranch;
    } else if (f.branching && c.frame > 0) {
      // The first frame often branches straight to the end, so that an idle does nothing most of
      // the time. Here an animation that was asked for always plays, so that branch is skipped.
      let roll = this.random() * 100;
      for (const b of f.branching.branches) {
        if (roll < b.weight) {
          if (!(c.exiting && b.frameIndex <= c.frame)) {
            to = b.frameIndex;
          }
          break;
        }
        roll -= b.weight;
      }
    }
    const round = c.hold && !c.exiting && ROUND[c.name];
    if (round && to > round[1]) {
      to = round[0];
    }
    if (to >= frames.length) {
      if (c.hold && !c.exiting) {
        c.frame = 0;
        this.show();
        return;
      }
      this.finish();
      return;
    }
    c.frame = to;
    this.show();
  }

  end(): void {
    clearTimeout(this.timer);
    this.finish();
  }

  finish(): void {
    const c = this.current;
    this.current = null;
    if (!c) {
      return;
    }
    this.away = GONE.includes(c.name);
    this.rest();
    if (c.onEnd) {
      c.onEnd(true);
    }
    if (!this.current) {
      this.next();
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    clearTimeout(this.timer);
    this.queue = [];
    this.current = null;
  }
}

// A sheet image is loaded when an animation first needs it.
export function createSheetImages(
  set: ClippySet,
  urlForSheet: (sheet: string) => string,
): SheetImages {
  const images = new Map<string, HTMLImageElement>();
  return {
    has(name) {
      const image = images.get(set.animations[name].sheet);
      return !!image && image.complete && image.naturalWidth > 0;
    },
    load(name, done) {
      const id = set.animations[name].sheet;
      let image = images.get(id);
      if (!image) {
        const created = new Image();
        images.set(id, created);
        created.src = urlForSheet(id);
        image = created;
      }
      const current = image;
      current.decode().then(
        () => done(true),
        () => {
          if (current.naturalWidth) {
            return done(true);
          }
          images.delete(id);
          done(false);
        },
      );
    },
    image(sheet) {
      return images.get(sheet);
    },
  };
}

export interface CanvasDraw {
  draw: (name: string, cell: number | null) => void;
  dispose: () => void;
}

export function createCanvasDraw(
  canvas: HTMLCanvasElement,
  set: ClippySet,
  sheetImages: SheetImages,
): CanvasDraw {
  const g = canvas.getContext("2d");
  if (!g) {
    throw new Error("No 2D canvas context");
  }
  const [W, H] = set.frame;
  let now: [string, number | null] = ["RestPose", null];
  let dead = false;

  const draw = (name: string, cell: number | null) => {
    if (dead) {
      return;
    }
    now = [name, cell];
    g.clearRect(0, 0, W, H);
    if (cell === null) {
      return;
    }
    const from = cell === 0 ? "RestPose" : name;
    const i = cell === 0 ? 0 : cell - 1;
    if (!sheetImages.has(from)) {
      sheetImages.load(from, (there) => {
        if (there && !dead && now[0] === name && now[1] === cell) {
          draw(name, cell);
        }
      });
      return;
    }
    const { sheet } = set.animations[from];
    const { columns } = set.sheets[sheet];
    const image = sheetImages.image(sheet);
    if (!image) {
      return;
    }
    g.drawImage(image, (i % columns) * W, Math.floor(i / columns) * H, W, H, 0, 0, W, H);
  };

  return {
    draw,
    dispose: () => {
      dead = true;
    },
  };
}
