// Clippy's brain. No page code: time, randomness, storage, facts and lines are passed in.
//
//   const brain = createBrain({ now, random, storage, data, lines, words, describeCopy });
//   brain.handle({ type: "open", what: "resume" })  ->  a list of things for the page to do
//   brain.tick()                                    ->  the same, for things that only time brings
//
// The page answers these: say, hush, ride-out, ride-in, headphones, gesture, and the silent ones:
// glance, write, sleep, wake.
//
// Lines and notes are kept as a key plus facts. "words" (words.ts) turns them into text, in
// whatever language is chosen at that moment.
//
// Memory: "memory" is shared by all tabs and read again from storage before every change. "tab" is
// what is only true for this tab (its windows, whether music plays, what he is saying) and is never
// stored; the session keeps when the music started so a reload within the visit still knows it.
//
// Ideas used:
//   Lumiere (arXiv 1301.7385): keep probabilities about the visitor, and weigh the use of
//   speaking against the cost of interrupting.
//   Duolingo, "A Sleeping, Recovering Bandit" (KDD 2020): a line can be asleep (its condition
//   does not hold), and a line that was just used is worth less until it has recovered.

import { CLIPPY_KEY } from "./clippyMemory";

// How talkative Clippy is. THE setting to change: 0 = shy, 1 = chatty.
// Everything else follows from it: what silence is worth, how long a remark keeps him quiet, the
// pause between two remarks and how many he may make in five minutes (see "temper" below).
//   0    45 seconds between remarks, 1 in five minutes
//   0.5  15 seconds, 3 in five minutes
//   1     5 seconds, 5 in five minutes
export const CHATTINESS = 0.5;

export const KEY = CLIPPY_KEY;
export const LIMIT = 50 * 1024;

const SECOND = 1000,
  MINUTE = 60 * SECOND,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR;

export const RULES = {
  window: 5 * MINUTE, // the time in which his remarks are counted
  annoyed: 5 * MINUTE, // for this long after a dismissal, his next bubble has a button that sends him away
  slowerPerDismissal: 0.6, // a remark keeps him quiet this much longer for each dismissal
  clickAnswerCooldown: 3 * MINUTE, // a dismissed click answer can return after this long
  special: 0.7, // what a rare line (special: 1) is worth on top
  askedFresh: 0.5, // an answer is not repeated before it is this fresh again
  afterLook: 1500, // pointer on him: he looks first, then he talks
  copyPause: 10 * SECOND, // copying is a pause in the reading
  occasion: 25 * SECOND, // how long something that happened is still worth a remark
  typing: 8 * SECOND, // typing counts as going on for this long after the last key
  readingStarts: 6 * SECOND, // a page was just opened: a remark is still fine
  readingEnds: 3 * MINUTE,
  rideReturns: MINUTE,
  sameVisit: 30 * MINUTE, // a reload within this time continues the visit
  anotherDay: 6 * HOUR, // away for less is not "yesterday", whatever the date says
  bareDesk: 2 * MINUTE, // first visit, nothing opened: then he suggests something
  early: 3 * MINUTE, // his notes were found "this early"
  quickClose: 4 * SECOND,
  typedEnds: 45 * SECOND, // no key for this long: the letter is finished
  longMusic: 5 * MINUTE,
  offline: 10 * SECOND,
  sleeps: 4 * MINUTE, // nobody moved
  somebodyHere: 10 * MINUTE, // moved within this time: he may say that they are here
  shortStay: MINUTE,
  longAway: 21, // days
  oftenCopied: 4,
};

// What follows from the chattiness c.
export const temper = (c: number) => ({
  silence: 0.7 * (0.5 - c), // added to what silence is worth
  remarkCosts: 1.4 - 0.8 * c, // every unasked remark makes silence worth this much more ...
  remarkHalves: 75 * SECOND * Math.pow(2, 1 - 2 * c), // ... and half of that is gone after this time
  // Two hard limits, whatever a line is worth.
  gap: 15 * SECOND * Math.pow(3, 1 - 2 * c),
  inWindow: Math.round(1 + 4 * c),
});

export const KINDS = ["work", "code", "exploring", "regular"] as const;
export type Kind = (typeof KINDS)[number];

export const PRIOR: Record<Kind, number> = { work: 0.3, code: 0.25, exploring: 0.35, regular: 0.1 };

// How much more likely each kind of visitor is to do this than the others. Set by hand.
export const EVIDENCE: Record<string, Record<Kind, number>> = {
  "open:resume": { work: 2.6, code: 0.8, exploring: 0.8, regular: 0.9 },
  "open:logos": { work: 0.5, code: 0.9, exploring: 1.6, regular: 1 },
  "open:website": { work: 0.6, code: 1, exploring: 1.7, regular: 1 },
  "open:projects": { work: 1.4, code: 1.4, exploring: 0.9, regular: 0.9 },
  "open:source": { work: 0.6, code: 3.2, exploring: 0.8, regular: 1 },
  "change-file": { work: 0.4, code: 1.5, exploring: 1.4, regular: 1.3 },
  music: { work: 0.4, code: 1, exploring: 1.5, regular: 1.3 },
  typing: { work: 0.4, code: 2.4, exploring: 1, regular: 1 },
  copy: { work: 1.6, code: 1.3, exploring: 0.7, regular: 0.8 },
  hover: { work: 0.9, code: 0.9, exploring: 1.2, regular: 0.8 },
  tab: { work: 1.4, code: 1, exploring: 0.8, regular: 1 },
  click: { work: 0.6, code: 0.9, exploring: 1.4, regular: 1.2 },
  touch: { work: 0.5, code: 0.9, exploring: 1.6, regular: 1.2 },
  dismiss: { work: 1.4, code: 1.1, exploring: 0.8, regular: 0.8 },
  "arrive:office-hours": { work: 1.3, code: 1, exploring: 0.9, regular: 1 },
  "arrive:evening": { work: 0.7, code: 1, exploring: 1.3, regular: 1 },
  "arrive:night": { work: 0.5, code: 1.5, exploring: 1.1, regular: 1 },
  "arrive:again": { work: 0.9, code: 1, exploring: 0.9, regular: 2.5 },
  "arrive:often": { work: 0.8, code: 1, exploring: 0.8, regular: 4 },
};

const READS = ["resume", "projects", "website", "source", "log"];
const PROMISE = "bikeRide.promise",
  GREETING = "hello";
// Dismissing one line of these topics silences the topic for the visit.
const SIBLINGS = ["stare", "pet", "copying", GREETING];
// The visitor's own text, or his: never looked at when copied.
const NOT_THE_SITE = ["terminal", "floppy", "log"];
// Things that happen by themselves. They don't show that somebody is there.
const BY_ITSELF = ["battery", "clock", "scheme", "connection", "here", "top", "leave", "hidden"];
const COMPARED = ["resume", "projects"];

export type Facts = Record<string, unknown>;
export type Place = { right: number; bottom: number };

export type CopyInfo = { kind: string; chars: number; part: string | null; from: string | null };
export type HoverInfo = { icon: string; duration: number };
export type QuickInfo = { window: string };
export type ComparedInfo = { first: string; second: string };
export type Follow = { label: string; open: unknown };

export interface LineFollow {
  label: string;
  open: string | ((facts: Facts) => unknown);
}

export interface Line {
  id: string;
  topic: string;
  animation?: string;
  worth: number;
  special?: number;
  fit?: Partial<Record<Kind, number>>;
  asked?: string;
  restHours?: number;
  specific?: number;
  label?: string;
  about?: string | ((c: Context) => string | null | undefined | false);
  needs?: (c: Context) => unknown;
  key?: (c: Context) => string;
  when: (c: Context) => unknown;
  facts?: (c: Context) => Facts;
  follow?: LineFollow;
}

export interface Context {
  asked: string | null;
  wasQuiet: boolean;
  top: string | null;
  topIsAuto: boolean;
  copied: CopyInfo | null;
  copies: number;
  copiesToday: number;
  battery: number | null;
  charging: boolean | null;
  warned: boolean;
  music: boolean;
  musicFor: number | null;
  offline: boolean;
  dark: boolean;
  hover: HoverInfo | null;
  quick: QuickInfo | null;
  compared: ComparedInfo | null;
  now: number;
  night: boolean;
  early: boolean;
  visits: number;
  days: number | null;
  opens: Record<string, number>;
  opensNow: Record<string, number>;
  resumeVisits: number;
  opened: number;
  first: string | null;
  suggested: boolean;
  carries: number;
  place: Place | null;
  changedFile: { name: string; at: number } | null;
  clicks: number;
  hereFor: number;
  on: (name: string, within?: number) => boolean;
  facts: Facts;
}

export type Action =
  | {
      do: "say";
      id: string;
      key: string;
      facts: Facts;
      text: string | null;
      animation: string | undefined;
      follow: Follow | null;
      maySendAway: boolean;
      fromClick: boolean;
    }
  | { do: "hush" }
  | { do: "ride-in"; peek?: boolean }
  | { do: "ride-out" }
  | { do: "headphones"; on: boolean }
  | { do: "gesture"; animation: string }
  | { do: "glance"; what: string }
  | { do: "write" }
  | { do: "sleep" }
  | { do: "wake" };

export type ClippyEvent =
  | { type: "arrive" }
  | { type: "here" }
  | { type: "top"; what: string | null }
  | { type: "open"; what: string; auto?: boolean; by?: string | null; looked?: number }
  | { type: "close"; what: string; quiet?: boolean }
  | { type: "change-file"; name: string }
  | { type: "music"; on: boolean }
  | { type: "typing"; where: string }
  | { type: "busy"; what: string; on: boolean }
  | { type: "copy"; text: string; from?: string | null; part?: string | null; whole?: boolean }
  | { type: "hover"; icon: string; seconds: number }
  | { type: "hidden" }
  | { type: "visible" }
  | { type: "battery"; percent: number; charging?: boolean }
  | { type: "connection"; online: boolean }
  | { type: "scheme"; dark: boolean }
  | { type: "language"; lang?: string }
  | { type: "stare"; seconds: number }
  | { type: "pet" }
  | { type: "unhand" }
  | { type: "lift" }
  | { type: "still-carried" }
  | { type: "drop"; place?: Place | null; seconds: number; home?: boolean }
  | { type: "clock" }
  | { type: "dismiss" }
  | { type: "send-away" }
  | { type: "read" }
  | { type: "follow" }
  | { type: "notes-saved"; text: string; shown: string }
  | { type: "answer-note"; key: string; facts?: Facts }
  | { type: "leave" }
  | { type: "click" }
  | { type: "moved" }
  | { type: "rain"; moment: "start" | "startAgain" | "roof" | "soak" | "dry" };

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WordsLike {
  line(key: string, facts?: Facts, keep?: boolean): string | null;
  log(notes: Note[]): string;
}

export interface CreateBrainOptions {
  now: () => number;
  random: () => number;
  storage?: StorageLike | null;
  data?: Facts;
  lines: Line[];
  words: WordsLike;
  struck?: (id: string) => boolean;
  chattiness?: () => number;
  describeCopy: (text: string) => { kind: string; chars: number } | null;
}

export type Note = [number, string, Facts];

type LineMemory = { said?: number; dismissed?: boolean; dismissedAt?: number };
type TopicMemory = { good: number; bad: number };

interface Memory {
  version: number;
  visits: number;
  lastSeen: number | null;
  opens: Record<string, number>;
  changedFile: { name: string; at: number } | null;
  clicks: number;
  place: Place | null;
  promised: boolean;
  firsts: (string | null)[];
  lastOrder: string[];
  resumeVisits: number;
  copied: { day: number; times: number };
  belief: Record<Kind, number>;
  lines: Record<string, LineMemory>;
  topics: Record<string, TopicMemory>;
  notes: Note[];
  session: Session | null;
}

interface Session {
  arrivedAt: number;
  days: number | null;
  opens: Record<string, number>;
  opened: number;
  order: string[];
  trail: string[];
  copies: number;
  carries: number;
  said: Record<string, boolean>;
  silenced: Record<string, boolean>;
  greeted: boolean;
  suggested: boolean;
  warned: boolean;
  remarks: number[];
  pressure: number;
  pressureAt: number;
  dismissedInRow: number;
  dismissedAt?: number;
  dismissed: number;
  away: { returnAt: number | null } | null;
  returned: boolean;
  promise: boolean;
  quiet: boolean;
  stillAt: number | null;
  midnight: number | null;
  plugged: boolean | null;
  low20: boolean;
  low10: boolean;
  edited: boolean;
  logLeft: boolean;
  lastTime: number | null;
  lastWindow: string | null;
  left: { at: number; window: string | null; music: boolean } | null;
  musicAt: number | null;
}

export interface Speaking {
  id: string;
  topic: string;
  asked: string | null;
  follow: Follow | null;
  key: string;
  facts: Facts;
}

interface Tab {
  occasions: Record<string, number>;
  speaking: Speaking | null;
  pending: { kind: string; from: number; until: number } | null;
  top: string | null;
  open: Record<string, { at: number; auto: boolean; his: boolean }>;
  arriving: boolean;
  out: boolean;
  typingUntil: number | null;
  typed: { where: string; at: number } | null;
  reading: { what: string; from: number; until: number } | null;
  hiddenAt: number | null;
  tabAway: number | null;
  music: number | null;
  musicFor: number | null;
  busy: Record<string, boolean>;
  hover: HoverInfo | null;
  copied: CopyInfo | null;
  quick: QuickInfo | null;
  compared: ComparedInfo | null;
  battery: number | null;
  charging: boolean | null;
  offlineAt: number | null;
  offlineTold: boolean;
  dark: boolean;
  movedAt: number;
  asleep: boolean;
  tickAt: number | null;
}

export type BrainState = Omit<Memory, "session"> & { session: (Session & Tab) | null };

export interface ThoughtLine {
  id: string;
  key: string;
  facts: Facts;
  score: number;
  worth: number;
  special: number;
  fit: number;
  fresh: number;
  learned: number;
}

export interface Thought {
  at: number;
  because: string;
  speaks: boolean;
  why: string;
  silence: number;
  usual: number;
  recent: number;
  remarks: number;
  atMost: number;
  lines: ThoughtLine[];
}

const midnight = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const daysBetween = (a: number, b: number) => Math.round((midnight(b) - midnight(a)) / DAY);
const isNight = (t: number) => {
  const h = new Date(t).getHours();
  return h >= 22 || h < 6;
};
function byteLength(text: string) {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    n += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
  }
  return n;
}
const short = (facts: Facts): Facts =>
  Object.fromEntries(
    Object.entries(facts).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 80) : v]),
  );

const newMemory = (): Memory => ({
  version: 4,
  visits: 0,
  lastSeen: null,
  opens: {},
  changedFile: null,
  clicks: 0,
  place: null,
  promised: false,
  firsts: [], // per visit the first window they opened, or null
  lastOrder: [], // the first three windows of the visit before
  resumeVisits: 0, // visits on which they opened the resume themselves
  copied: { day: 0, times: 0 },
  belief: { ...PRIOR },
  lines: {},
  topics: {},
  notes: [],
  session: null,
});
// One visit, shared by all its tabs.
const newSession = (now: number, days: number | null): Session => ({
  arrivedAt: now,
  days,
  opens: {},
  opened: 0,
  order: [],
  trail: [],
  copies: 0,
  carries: 0,
  said: {},
  silenced: {},
  greeted: false,
  suggested: false,
  warned: false,
  remarks: [],
  pressure: 0,
  pressureAt: now,
  dismissedInRow: 0,
  dismissed: 0,
  away: null,
  returned: false,
  promise: false,
  quiet: false,
  stillAt: null,
  midnight: null,
  plugged: null,
  low20: false,
  low10: false,
  edited: false,
  logLeft: false,
  lastTime: null,
  lastWindow: null,
  left: null, // set when a tab closes, gone again when another one shows that somebody is here
  musicAt: null, // when the music started, so a reload within the visit picks it up again
});
const newTab = (now: number): Tab => ({
  occasions: {},
  speaking: null,
  pending: null,
  top: null,
  open: {},
  arriving: false,
  out: false,
  typingUntil: null,
  typed: null,
  reading: null,
  hiddenAt: null,
  tabAway: null,
  music: null,
  musicFor: null,
  busy: {},
  hover: null,
  copied: null,
  quick: null,
  compared: null,
  battery: null,
  charging: null,
  offlineAt: null,
  offlineTold: false,
  dark: false,
  movedAt: now,
  asleep: false,
  tickAt: null,
});

type HandledEventType = Exclude<ClippyEvent["type"], "moved">;
type EventOf<T extends ClippyEvent["type"]> = Extract<ClippyEvent, { type: T }>;
type Handlers = {
  [T in HandledEventType]: (event: EventOf<T>) => Action[] | undefined;
};

export function createBrain({
  now,
  random,
  storage,
  data = {},
  lines,
  words,
  struck = () => false,
  chattiness = () => CHATTINESS,
  describeCopy,
}: CreateBrainOptions) {
  let stored = read();
  let memory = parse(stored);
  let tab = newTab(now());
  let last: Thought | null = null; // the latest decision, returned by thoughts()
  let lastSpoke: Thought | null = null;
  let lastCopy: string | null = null; // only to notice the same text twice: never saved
  let written = 0; // notes written by this tab

  function read(): string | null {
    try {
      return storage ? storage.getItem(KEY) : null;
    } catch {
      return null;
    }
  }
  // A place is kept only if it has finite right and bottom distances.
  function validPlace(value: unknown): Place | null {
    if (!value || typeof value !== "object") return null;
    const p = value as { right?: unknown; bottom?: unknown };
    return typeof p.right === "number" &&
      Number.isFinite(p.right) &&
      typeof p.bottom === "number" &&
      Number.isFinite(p.bottom)
      ? { ...(value as Place), right: p.right, bottom: p.bottom }
      : null;
  }
  function parse(text: string | null): Memory {
    if (text === null) return newMemory();
    try {
      const saved = JSON.parse(text) as (Partial<Memory> & { version?: number }) | null;
      if (saved && (saved.version === 4 || saved.version === 3)) {
        if (saved.session) saved.session = { ...newSession(now(), null), ...saved.session };
        // Version 3 never used place, so it only counts if it still has the right shape.
        const place = saved.version === 3 ? validPlace(saved.place) : (saved.place ?? null);
        return { ...newMemory(), ...saved, version: 4, place } as Memory;
      }
    } catch {
      /* unreadable: start fresh */
    }
    return newMemory();
  }
  const forgotten = (): Memory => ({
    ...newMemory(),
    visits: 1,
    firsts: [null],
    session: newSession(now(), null),
  });
  // Another tab may have written since. Nothing is there any more: it was told to forget everything.
  function sync() {
    const text = read();
    if (text === stored) return;
    stored = text;
    memory = text === null ? forgotten() : parse(text);
  }
  function save() {
    let text = JSON.stringify(memory);
    // The oldest go first, but never the very first one.
    while (byteLength(text) > LIMIT && memory.notes.length > 1) {
      memory.notes.splice(1, Math.max(1, Math.ceil(memory.notes.length / 20)));
      text = JSON.stringify(memory);
    }
    try {
      if (storage) storage.setItem(KEY, text);
    } catch {
      /* full or blocked: he remembers until the page closes */
    }
    stored = read();
  }

  const note = (key: string, facts: Facts = {}, at = now()) => {
    memory.notes.push([at, key, short(facts)]);
    written += 1;
  };
  const session = () => memory.session || (memory.session = newSession(now(), null));
  const happened = (name: string) => {
    tab.occasions[name] = now();
  };

  function learnAbout(name: string) {
    const e = EVIDENCE[name];
    if (!e) return;
    let sum = 0;
    for (const k of KINDS) {
      memory.belief[k] = Math.max(0.03, memory.belief[k] * e[k]);
      sum += memory.belief[k];
    }
    for (const k of KINDS) memory.belief[k] /= sum;
  }

  // Why he may not speak now, whatever the line is worth.
  function busyWith(): string | null {
    const t = now();
    if (tab.hiddenAt !== null) return "they are in another tab";
    if (tab.typingUntil !== null && t < tab.typingUntil) return "they are typing";
    for (const what of Object.keys(tab.busy)) return "they are busy: " + what;
    if (tab.music !== null) return "music is playing and he wears headphones";
    if (tab.reading && t >= tab.reading.from && t < tab.reading.until)
      return "they are reading (" + tab.reading.what + ")";
    return null;
  }
  function blocked(): string | null {
    const s = session();
    if (s.away)
      return s.away.returnAt === null ? "he left for the rest of this visit" : "he is out on the bike";
    if (tab.arriving || tab.out) return "he is still riding in";
    if (tab.asleep) return "he is asleep, because nobody moves";
    if (tab.speaking) return "he is already saying something";
    if (s.quiet) return "he promised to be quiet until he is clicked";
    return busyWith() || overLimit();
  }
  function recentRemarks() {
    const s = session();
    return (s.remarks = s.remarks.filter((at) => now() - at < RULES.window));
  }
  function overLimit(): string | null {
    const said = recentRemarks(),
      { gap, inWindow } = temper(chattiness());
    if (said.length && now() - said[said.length - 1] < gap)
      return "his last remark was less than " + Math.round(gap / SECOND) + " seconds ago";
    if (said.length >= inWindow)
      return (
        said.length + (said.length === 1 ? " remark" : " remarks") + " in five minutes is enough"
      );
    return null;
  }
  // Lumiere's cost of interrupting: high right after a remark, then it fades. It fades more slowly
  // for a visitor who dismisses him.
  function pressure() {
    const s = session(),
      half = temper(chattiness()).remarkHalves * (1 + RULES.slowerPerDismissal * s.dismissed);
    return s.pressure * Math.pow(0.5, (now() - s.pressureAt) / half);
  }
  function settlePressure(more: number) {
    const s = session();
    s.pressure = pressure() + more;
    s.pressureAt = now();
  }

  function context(asked: string | null, wasQuiet: boolean): Context {
    const s = session(),
      t = now();
    return {
      asked,
      wasQuiet,
      top: tab.top,
      topIsAuto: !!(tab.top !== null && tab.open[tab.top] && tab.open[tab.top].auto),
      copied: tab.copied,
      copies: s.copies,
      copiesToday: memory.copied.times,
      battery: tab.battery,
      charging: tab.charging,
      warned: s.warned,
      music: tab.music !== null,
      musicFor: tab.musicFor,
      offline: tab.offlineAt !== null,
      dark: tab.dark,
      hover: tab.hover,
      quick: tab.quick,
      compared: tab.compared,
      now: t,
      night: isNight(t),
      early: t - s.arrivedAt < RULES.early,
      visits: memory.visits,
      days: s.days,
      opens: memory.opens,
      opensNow: s.opens,
      resumeVisits: memory.resumeVisits,
      opened: s.opened,
      first: s.order[0] || null,
      suggested: s.suggested,
      carries: s.carries,
      place: memory.place,
      changedFile: memory.changedFile,
      clicks: memory.clicks,
      hereFor: t - s.arrivedAt,
      on: (name: string, within = RULES.occasion) => {
        const at = tab.occasions[name];
        return at !== undefined && t - at < within;
      },
      facts: {
        ...data,
        time: t,
        visits: memory.visits || null,
        days: s.days,
        times: memory.opens.resume,
        chars: tab.copied && tab.copied.chars,
        copies: memory.copied.times || null,
        away: tab.tabAway,
        battery: tab.battery,
        lastTime: s.lastTime,
        lastWindow: s.lastWindow,
      },
    };
  }

  const freshness = (line: Line) => {
    const l = memory.lines[line.id];
    const said = l && l.said;
    return said
      ? 1 - Math.pow(0.5, (now() - said) / ((line.restHours || 48) * HOUR))
      : 1;
  };
  // Between 0.75 and 1.25, and shared by lines on the same topic.
  const learned = (line: Line) => {
    const entry = memory.topics[line.topic];
    const good = entry?.good ?? 0;
    const bad = entry?.bad ?? 0;
    return 1 + (0.25 * (good - bad)) / (good + bad + 3);
  };
  const usualSilence = () =>
    0.44 + 0.22 * memory.belief.work - 0.06 * memory.belief.regular + temper(chattiness()).silence;
  const worthOfSilence = () => {
    const usual = usualSilence(),
      recent = pressure();
    return {
      silence: usual + recent,
      usual,
      recent,
      remarks: recentRemarks().length,
      atMost: temper(chattiness()).inWindow,
    };
  };

  // A line about a window needs that window on top. "needs" is for anything else that must stay
  // true for as long as the line stands there.
  function stands(line: Line, c: Context): boolean {
    const about = typeof line.about === "function" ? line.about(c) : line.about;
    return !!((!about || about === c.top) && (!line.needs || line.needs(c)));
  }
  function fits(id: string): boolean {
    const line = lines.find((l) => l.id === id);
    return !!line && stands(line, context(null, false));
  }
  // What he is saying stopped being true: he drops it. Neither read nor dismissed.
  function dropIfWrong(): Action[] {
    if (!tab.speaking || fits(tab.speaking.id)) return [];
    tab.speaking = null;
    return [{ do: "hush" }];
  }
  // Which text, and what goes into it.
  const wording = (line: Line, c: Context) => ({
    key: line.key ? line.key(c) : line.id,
    facts: { ...c.facts, ...(line.facts ? line.facts(c) : {}) },
  });

  type Qualified = {
    line: Line;
    key: string;
    facts: Facts;
    text: string;
    parts: { worth: number; special: number; fit: number; fresh: number; learned: number };
    score: number;
  };

  function qualified(asked: string | null, wasQuiet: boolean): Qualified[] {
    const c = context(asked, wasQuiet),
      s = session();
    let out: Qualified[] = [];
    for (const line of lines) {
      if (line.id === PROMISE || struck(line.id)) continue;
      const remembered = memory.lines[line.id];
      if (remembered?.dismissed && line.asked !== "click") continue;
      if (
        line.asked === "click" &&
        remembered?.dismissedAt !== undefined &&
        now() - remembered.dismissedAt < RULES.clickAnswerCooldown
      )
        continue;
      if (s.silenced[line.topic]) continue;
      if (
        asked === "click"
          ? line.asked && line.asked !== "click"
          : asked
            ? line.asked !== asked
            : line.asked
      )
        continue;
      if (asked && freshness(line) < RULES.askedFresh) continue;
      if (!asked && s.said[line.id]) continue;
      if (line.topic === GREETING && (asked || s.greeted)) continue;
      if (!stands(line, c) || !line.when(c)) continue;
      const { key, facts } = wording(line, c),
        text = words.line(key, facts);
      if (text === null) continue; // a fact is missing
      const fit = KINDS.reduce(
        (sum, k) => sum + memory.belief[k] * (line.fit?.[k] ?? 1),
        0,
      );
      const parts = {
        worth: line.worth,
        special: line.special || 0,
        fit,
        fresh: freshness(line),
        learned: learned(line),
      };
      // The tiny random part only decides between equals.
      out.push({
        line,
        key,
        facts,
        text,
        parts,
        score:
          (parts.worth + RULES.special * parts.special) *
            parts.fit *
            parts.fresh *
            parts.learned +
          random() * 0.02,
      });
    }
    // Only the most specific greeting counts, unless it was used a short while ago.
    const hello = out.filter((x) => x.line.topic === GREETING),
      fresh = hello.filter((x) => x.parts.fresh >= RULES.askedFresh);
    const best = (fresh.length ? fresh : hello).sort(
      (a, b) => (b.line.specific ?? 0) - (a.line.specific ?? 0),
    )[0];
    out = out.filter((x) => x.line.topic !== GREETING || x === best);
    return out.sort((a, b) => b.score - a.score);
  }

  function speak(
    line: Line,
    { key, facts, text }: { key: string; facts: Facts; text: string | null },
    asked: string | null,
  ): Action {
    const s = session();
    (memory.lines[line.id] ||= {}).said = now();
    s.said[line.id] = true;
    if (line.topic === GREETING) s.greeted = true;
    if (line.topic === "suggestions") s.suggested = true;
    if (line.id === "device.batteryLow") s.warned = true;
    if (line.id === "device.chargerPluggedIn") s.warned = false;
    const open =
      line.follow &&
      (typeof line.follow.open === "function" ? line.follow.open(facts) : line.follow.open);
    const follow: Follow | null = line.follow ? { label: line.follow.label, open } : null;
    tab.speaking = { id: line.id, topic: line.topic, asked, follow, key, facts };
    if (!asked) {
      s.remarks.push(now());
      settlePressure(temper(chattiness()).remarkCosts);
    }
    return {
      do: "say",
      id: line.id,
      key,
      facts,
      text,
      animation: line.animation,
      follow,
      maySendAway:
        s.dismissedInRow > 0 && now() - (s.dismissedAt ?? -Infinity) < RULES.annoyed,
      fromClick: asked === "click",
    };
  }

  function consider({
    because,
    asked = null,
    wasQuiet = false,
  }: {
    because: string;
    asked?: string | null;
    wasQuiet?: boolean;
  }): Action[] {
    const list = qualified(asked, wasQuiet);
    const best = list[0],
      quiet = worthOfSilence();
    const stop = asked ? null : blocked();
    const speaks = !stop && !!best && (!!asked || best.score > quiet.silence);
    let why;
    if (stop) why = "Quiet: " + stop + ".";
    else if (!best && asked) why = "Quiet: he has no fresh answer to that.";
    else if (!best) why = "Quiet: nothing he knows fits right now.";
    else if (speaks && asked) why = "Speaks: this was done to him, so the best answer wins.";
    else if (speaks) why = "Speaks: the best line is worth more than silence.";
    else why = "Quiet: silence is worth more than the best line.";
    last = {
      at: now(),
      because,
      speaks,
      why,
      ...quiet,
      lines: list.map(({ line, key, facts, parts, score }) => ({
        id: line.id,
        key,
        facts,
        score,
        ...parts,
      })),
    };
    if (!speaks) return [];
    lastSpoke = last;
    return [speak(best.line, best, asked)];
  }

  // The first time ever he explains his return. He rides in on time, but keeps the sentence until
  // they are not busy.
  function promise(): Action[] {
    if (busyWith() || overLimit() || tab.arriving || tab.speaking) return [];
    session().promise = false;
    const line = lines.find((l) => l.id === PROMISE);
    if (!line || struck(PROMISE) || memory.promised) return [];
    memory.promised = true;
    const { key, facts } = wording(line, context(null, false));
    last = lastSpoke = {
      at: now(),
      because: "he came back",
      speaks: true,
      why: "Speaks: the first time ever, he explains his return.",
      ...worthOfSilence(),
      lines: [
        { id: PROMISE, key, facts, score: 1, worth: 1, special: 0, fit: 1, fresh: 1, learned: 1 },
      ],
    };
    return [speak(line, { key, facts, text: words.line(key, facts) }, null)];
  }

  function endLine(result: string): Action[] {
    const s = session(),
      said = tab.speaking;
    if (!said) return [];
    tab.speaking = null;
    const topic = (memory.topics[said.topic] ||= { good: 0, bad: 0 });
    if (result !== "dismiss" && result !== "send-away") {
      topic.good += result === "follow" ? 2 : 1;
      s.dismissedInRow = 0;
      return [{ do: "hush" }];
    }
    topic.bad += 1;
    if (lines.find((line) => line.id === said.id)?.asked === "click") {
      const remembered = (memory.lines[said.id] ||= {});
      remembered.dismissedAt = now();
      delete remembered.said;
    } else {
      (memory.lines[said.id] ||= {}).dismissed = true;
    }
    if (SIBLINGS.includes(said.topic)) s.silenced[said.topic] = true;
    learnAbout("dismiss");
    settlePressure(0); // what faded so far stays faded
    s.dismissed += 1;
    if (said.id === PROMISE) {
      note("bubble.dismissedDuringPromise");
      return [{ do: "hush" }];
    }
    if (result === "dismiss") {
      s.dismissedInRow += 1;
      s.dismissedAt = now();
      note("bubble.dismissed");
      return [{ do: "hush" }];
    }
    s.dismissedInRow = 0;
    s.away = { returnAt: s.returned ? null : now() + RULES.rideReturns };
    tab.out = true;
    tab.pending = null;
    note("bikeRide.left");
    return [{ do: "hush" }, { do: "ride-out" }];
  }

  function arrive(): Action[] {
    const t = now(),
      before = memory.lastSeen,
      old = memory.session;
    tab = newTab(t);
    if (old && before !== null && t - before < RULES.sameVisit) {
      // A reload, or one more tab. Only a tab that left with music playing gets it back; music
      // plays in one tab only.
      if (old.left && old.left.music && typeof old.musicAt === "number") tab.music = old.musicAt;
      if (old.left && t - old.left.at > MINUTE) note("visit.gone", { duration: t - old.left.at });
      tab.out = !!old.away;
      tab.arriving = !old.away;
      return old.away ? [] : [{ do: "ride-in" }];
    }
    const gone = before === null ? null : t - before;
    const days =
      gone === null || before === null
        ? null
        : gone >= RULES.anotherDay
          ? daysBetween(before, t)
          : 0;
    if (old && before !== null) {
      if (old.left && old.left.music) note("music.leftOn", {}, before);
      const stayed = before - old.arrivedAt;
      if (stayed < RULES.shortStay) note("visit.leftSoon", { duration: stayed }, before);
      else note("visit.left", {}, before);
      memory.lastOrder = old.order;
    }
    memory.visits += 1;
    memory.firsts = [...memory.firsts, null].slice(-20);
    const s = (memory.session = newSession(t, days));
    tab.arriving = true;
    s.lastTime = before;
    s.lastWindow = old && old.left ? old.left.window : null;
    // People change their mind between visits: half of what he believed is forgotten.
    for (const k of KINDS) memory.belief[k] = (memory.belief[k] + PRIOR[k]) / 2;
    const d = new Date(t);
    if (isNight(t)) learnAbout("arrive:night");
    else if (d.getDay() % 6 && d.getHours() >= 9 && d.getHours() < 17)
      learnAbout("arrive:office-hours");
    else if (d.getHours() >= 17) learnAbout("arrive:evening");
    if (memory.visits >= 3) learnAbout("arrive:often");
    else if (memory.visits === 2) learnAbout("arrive:again");
    if (memory.visits === 1) note("visit.firstTime");
    else if (days !== null && days >= RULES.longAway) note("visit.backAfterWeeks", { days });
    else note("visit.back");
    happened("arrive");
    return [{ do: "ride-in" }];
  }

  // auto: it opened by itself. by "clippy": through his own button. looked: for how many seconds
  // the pointer rested on the icon before.
  function open({
    what,
    auto = false,
    by = null,
    looked = 0,
  }: EventOf<"open">): Action[] | undefined {
    const s = session(),
      t = now(),
      was = tab.open[what];
    if (auto) {
      tab.open[what] = { at: t, auto: true, his: false };
      return undefined;
    }
    const his = by === "clippy";
    delete tab.open[what]; // the latest one goes to the end
    tab.open[what] = { at: was && !was.auto ? was.at : t, auto: false, his };
    delete tab.occasions.hover; // it was opened after all
    tab.reading = READS.includes(what)
      ? { what, from: t + RULES.readingStarts, until: t + RULES.readingEnds }
      : null;
    if (what !== "log") s.opened += 1;
    if (his) {
      // his own doing, not their habit
      note(["resume", "projects", "website", "source"].includes(what) ? "opened." + what : "opened.window", {
        window: what,
      });
      return undefined;
    }
    const total = (memory.opens[what] = (memory.opens[what] || 0) + 1);
    const here = (s.opens[what] = (s.opens[what] || 0) + 1);
    if (what === "resume" && here === 1) memory.resumeVisits += 1;
    const first = what !== "log" && s.order.length === 0;
    if (looked >= 3) note("noticed.lookedThenOpened", { icon: what, duration: looked * SECOND });
    if (what === "logos" && first) {
      const earlier = memory.firsts.slice(0, -1).filter(Boolean);
      note(earlier.length && earlier.every((f) => f === "logos") ? "opened.logosAlways" : "opened.logosFirst");
    } else if (what === "logos" && here > 1) note("opened.logosMore", { here });
    else if (what === "projects") note(here === 1 ? "opened.projects" : "opened.projectsAgain");
    else if (what === "resume")
      note(total === 1 ? "opened.resume" : total === 2 ? "opened.resumeAgain" : "opened.resumeManyTimes", {
        times: total,
      });
    else if (["website", "source", "log"].includes(what)) note("opened." + what);
    else if (looked < 3) note(what === "logos" ? "opened.logos" : "opened.window", { window: what });
    if (what !== "log") {
      if (first) {
        memory.firsts[memory.firsts.length - 1] = what;
        const three = memory.firsts.slice(-3);
        if (three.length === 3 && three.every((f) => f === what)) happened("first-again");
      }
      if (s.order.length < 3 && s.order[s.order.length - 1] !== what) {
        s.order.push(what);
        if (s.order.length === 3 && s.order.join() === memory.lastOrder.join())
          happened("same-order");
      }
      if (s.trail[s.trail.length - 1] !== what) s.trail = [...s.trail, what].slice(-3);
      const [a, b, c] = s.trail;
      if (a === c && a !== b && COMPARED.includes(a) && COMPARED.includes(b)) {
        tab.compared = { first: a, second: b };
        happened("compare");
      }
    }
    learnAbout("open:" + what);
    happened("open:" + what);
    return undefined;
  }

  function forgetMemory(): Action[] {
    const out = tab.out;
    memory = forgotten();
    tab.arriving = out || tab.arriving;
    tab.out = false;
    tab.speaking = tab.pending = tab.copied = tab.hover = tab.quick = tab.compared = tab.typed =
      tab.typingUntil = null;
    tab.occasions = {};
    last = lastSpoke = lastCopy = null;
    try {
      if (storage) storage.removeItem(KEY);
    } catch {
      /* nothing stored */
    }
    stored = read();
    return [{ do: "hush" }, ...(out ? [{ do: "ride-in" as const }] : [])];
  }

  // Something done to him. He answers now, or when the look is over.
  const answer = (kind: string) => consider({ because: "done to him: " + kind, asked: kind });
  const answerLater = (kind: string, wait: number, look?: string): Action[] => {
    tab.pending = { kind, from: now() + wait, until: now() + wait + RULES.occasion };
    return look ? [{ do: "gesture", animation: look }] : [];
  };
  const isHere = () => !session().away && !tab.out && !tab.arriving;
  const mayAnswer = () => !session().quiet && isHere() && tab.music === null;
  // With headphones on he only looks up.
  const hearsNothing = () => isHere() && tab.music !== null;
  const LOOK_UP: Action[] = [{ do: "gesture", animation: "Hearing_1" }];

  // They turned away from the Terminal: now he may mention the letter.
  function letterFinished() {
    if (!tab.typed) return;
    if (tab.typed.where === "terminal") happened("typed");
    tab.typed = null;
    tab.typingUntil = null;
  }
  // At most once an hour.
  function stillHere() {
    const s = session(),
      t = now();
    if (t - (s.stillAt ?? s.arrivedAt) < HOUR) return;
    s.stillAt = t;
    note("visit.stillHere");
  }
  function moved(): Action[] {
    tab.movedAt = now();
    if (!tab.asleep) return [];
    tab.asleep = false;
    return [{ do: "wake" }];
  }

  const handlers: Handlers = {
    arrive,
    // The ride in is over. Until then he says nothing.
    here() {
      if (!tab.arriving) return undefined;
      tab.arriving = false;
      if (tab.occasions.arrive === session().arrivedAt) happened("arrive");
      const todo: Action[] = [];
      if (tab.music !== null) todo.push({ do: "headphones", on: true });
      if (session().promise) todo.push(...promise());
      return todo;
    },
    // Which window is on top now, or null.
    top({ what }) {
      const old = tab.top;
      tab.top = what;
      if (tab.typed && what !== tab.typed.where) letterFinished();
      return what && what !== old && isHere() && !tab.asleep
        ? [{ do: "glance", what }]
        : [];
    },
    open,
    // quiet: the page tidied up, not the visitor.
    close({ what, quiet = false }) {
      const s = session(),
        w = tab.open[what];
      delete tab.open[what];
      if (tab.reading && tab.reading.what === what) tab.reading = null;
      if (tab.typed && tab.typed.where === what) letterFinished();
      if (quiet || !w || w.auto || w.his) return undefined;
      const lasted = now() - w.at;
      if (lasted <= RULES.quickClose) {
        note("opened.closedQuickly", { window: what, duration: lasted });
        tab.quick = { window: what };
        happened("quick-close");
      } else if (what === "log" && !s.edited && !s.logLeft) {
        s.logLeft = true;
        note("clippyLog.leftAsItWas");
      }
      return undefined;
    },
    "change-file"({ name }) {
      memory.changedFile = { name, at: now() };
      note("floppy.changedFile", { name });
      learnAbout("change-file");
      happened("change-file");
      return undefined;
    },
    music({ on }) {
      if (on && tab.music === null) {
        tab.music = now();
        session().musicAt = tab.music;
        learnAbout("music");
        note(isHere() || tab.arriving ? "music.started" : "music.startedWhileOut");
        return isHere() ? [{ do: "headphones", on: true }] : [];
      }
      if (!on && tab.music !== null) {
        tab.musicFor = now() - tab.music;
        tab.music = null;
        session().musicAt = null;
        note("music.stopped", { duration: tab.musicFor });
        if (tab.musicFor >= RULES.longMusic && isHere()) happened("music-end");
        return [{ do: "headphones", on: false }];
      }
      return undefined;
    },
    // where: the window they type in.
    typing({ where }) {
      const started = !tab.typed || tab.typed.where !== where;
      tab.typed = { where, at: now() };
      tab.typingUntil = now() + RULES.typing;
      if (started && where !== "log") {
        note("noticed.typed", { where });
        learnAbout("typing");
      }
      return undefined;
    },
    // Any other thing that needs their attention, such as { what: "game", on: true }.
    busy({ what, on }) {
      if (on) tab.busy[what] = true;
      else delete tab.busy[what];
      return undefined;
    },
    // The text is looked at once and never kept: only its kind and its length.
    // part: which passage of the resume it is from, if it is from exactly one.
    // whole: the selection is the whole content of its element, not one word picked out of more text.
    copy({ text, from = null, part = null, whole = false }) {
      if (from !== null && NOT_THE_SITE.includes(from)) return undefined;
      const s = session(),
        t = now(),
        empty = typeof text !== "string" || text.trim() === "",
        knownPart = !!part && lines.some((l) => l.id === "resume.copied." + part);
      // An empty text is only a copy when it names a known resume passage from the resume itself.
      if (empty && (!knownPart || from === null)) return undefined;
      const seen = empty ? null : describeCopy(text);
      if (!empty && !seen) return undefined;
      let kind: string, chars: number;
      if (empty) {
        kind = "part";
        chars = 0;
      } else {
        kind = seen!.kind;
        chars = seen!.chars;
        if (text === lastCopy) kind = "same";
        else if (knownPart && from !== null && (kind === "plain" || kind === "email")) kind = "part";
        else if (whole === true && kind === "single") kind = "plain";
        lastCopy = text;
      }
      s.copies += 1;
      if (memory.copied.day !== midnight(t)) memory.copied = { day: midnight(t), times: 0 };
      memory.copied.times += 1;
      tab.copied = { kind, chars, part, from };
      if (tab.reading) tab.reading.from = t + RULES.copyPause;
      if (kind === "part") note("copying.fromResume");
      else note("copying.text", { what: "copying.what." + kind, chars });
      learnAbout("copy");
      happened("copy");
      return undefined;
    },
    hover({ icon, seconds }) {
      tab.hover = { icon, duration: seconds * SECOND };
      note("noticed.lookedAtIcon", tab.hover);
      learnAbout("hover");
      happened("hover");
      return undefined;
    },
    hidden() {
      if (tab.hiddenAt === null) {
        tab.hiddenAt = now();
        note("noticed.otherTab");
      }
      return undefined;
    },
    visible() {
      if (tab.hiddenAt === null) return undefined;
      tab.tabAway = now() - tab.hiddenAt;
      tab.hiddenAt = null;
      note("noticed.backFromOtherTab", { duration: tab.tabAway });
      learnAbout("tab");
      if (tab.tabAway >= 20 * SECOND) happened("tab");
      return undefined;
    },
    battery({ percent, charging }) {
      const s = session(),
        wasCharging = tab.charging;
      tab.battery = percent;
      tab.charging = !!charging;
      // Every tab hears this. The note is written once.
      if (s.plugged !== null && s.plugged !== tab.charging) {
        if (charging) note("device.chargerPluggedIn");
        else if (percent > 20) note("device.chargerUnplugged");
        else note("device.battery", { battery: percent });
      } else if (
        !charging &&
        ((percent <= 10 && !s.low10) || (percent <= 20 && !s.low20))
      )
        note("device.battery", { battery: percent });
      s.plugged = tab.charging;
      s.low20 = !charging && (s.low20 || percent <= 20);
      s.low10 = !charging && (s.low10 || percent <= 10);
      if (charging && wasCharging === false && s.warned) happened("charging");
      happened("battery");
      return undefined;
    },
    connection({ online }) {
      if (online) {
        tab.offlineAt = null;
        tab.offlineTold = false;
      } else tab.offlineAt ??= now();
      return undefined;
    },
    // The colour scheme of their system.
    scheme({ dark }) {
      tab.dark = !!dark;
      if (dark) happened("scheme");
      return undefined;
    },
    // They switched to another language. The words already changed.
    language() {
      happened("language");
      return undefined;
    },
    // The pointer rests on him, or strokes him.
    stare({ seconds }) {
      note("touched.staredAt", { duration: seconds * SECOND });
      learnAbout("touch");
      if (hearsNothing()) return LOOK_UP;
      return mayAnswer() ? answerLater("stare", RULES.afterLook, "LookUpLeft") : [];
    },
    pet() {
      note("touched.petted");
      learnAbout("touch");
      if (hearsNothing()) return LOOK_UP;
      return mayAnswer() ? answerLater("pet", RULES.afterLook, "IdleEyeBrowRaise") : [];
    },
    unhand() {
      if (tab.pending && (tab.pending.kind === "stare" || tab.pending.kind === "pet"))
        tab.pending = null;
      return undefined;
    },
    lift() {
      session().carries += 1;
      tab.pending = null;
      learnAbout("touch");
      if (hearsNothing()) return LOOK_UP;
      if (!mayAnswer()) return undefined;
      tab.speaking = null;
      return [{ do: "hush" }, ...answer("lift")];
    },
    "still-carried"() {
      if (mayAnswer()) return answerLater("still-carried", 0);
      return undefined;
    },
    // place: where he stands now, null for his corner. home: they put him back there.
    drop({ place, seconds, home }) {
      memory.place = home ? null : (place ?? null);
      if (tab.pending && tab.pending.kind === "still-carried") tab.pending = null;
      if (home) note("touched.backInHisCorner");
      else note("touched.carried", { duration: Math.max(1, seconds) * SECOND });
      return home && mayAnswer() ? answerLater("home", 0) : [];
    },
    clock() {
      stillHere();
      happened("clock");
      return undefined;
    },
    dismiss: () => endLine("dismiss"),
    "send-away": () => endLine("send-away"),
    read() {
      if (tab.speaking) note("bubble.read");
      return endLine("read");
    },
    follow() {
      if (tab.speaking) note("bubble.followed");
      return endLine("follow");
    },
    "answer-note"({ key, facts }) {
      note(key, facts ?? {});
      return undefined;
    },
    "notes-saved"({ text, shown }) {
      if (text === shown) return undefined;
      if (text.trim() !== "") {
        session().edited = true;
        note("clippyLog.corrected");
        return undefined;
      }
      const todo = forgetMemory();
      session().edited = true;
      note("clippyLog.deleted");
      return todo;
    },
    // This tab closes, or is reloaded.
    leave() {
      const mine = Object.entries(tab.open)
        .filter(([what, w]) => what !== "log" && !w.auto)
        .map(([what]) => what);
      session().left = {
        at: now(),
        window: mine.includes(tab.top ?? "") ? tab.top : mine[mine.length - 1] || null,
        music: tab.music !== null,
      };
      return undefined;
    },
    click() {
      return undefined;
    },
    // Said at once when the rain reaches that moment.
    rain({ moment }) {
      if (!isHere()) return undefined;
      const line = lines.find((l) => l.id === "rain." + moment);
      if (!line) return undefined;
      const c = context(null, false);
      const { key, facts } = wording(line, c);
      tab.speaking = null;
      return [{ do: "hush" }, speak(line, { key, facts, text: words.line(key, facts) }, "rain")];
    },
  };

  const SETTLED = [
    "dismiss",
    "send-away",
    "read",
    "follow",
    "notes-saved",
    "answer-note",
    "typing",
    "close",
    "top",
    "stare",
    "pet",
    "unhand",
    "lift",
    "still-carried",
    "drop",
    "rain",
  ];
  function handle(event: ClippyEvent): Action[] {
    if (event.type === "moved") {
      // Many of these come in. Only now and then they are worth writing down.
      if (now() - (memory.lastSeen || 0) > MINUTE && memory.session) {
        sync();
        memory.lastSeen = now();
        session().left = null;
        save();
      }
      return moved();
    }
    const handler = handlers[event.type] as ((e: ClippyEvent) => Action[] | undefined) | undefined;
    if (!handler) throw new Error("Clippy does not know the event " + event.type);
    sync();
    const before = written,
      todo: Action[] = BY_ITSELF.includes(event.type) ? [] : moved();
    if (event.type === "click") return finish(todo.concat(clicked()), before);
    const untouched = memory.visits <= 1 && !memory.notes.length;
    todo.push(...(handler(event) || []));
    memory.lastSeen = now();
    if (event.type === "leave") {
      if (!untouched) save();
      return todo;
    } // nothing to keep after "Forget everything"
    session().left = null;
    if (["hover", "visible", "change-file", "music", "typing"].includes(event.type))
      tab.reading = null; // they moved on
    todo.push(...dropIfWrong());
    if (!SETTLED.includes(event.type) && !todo.some((x) => x.do === "say")) {
      const what = "what" in event ? event.what : undefined;
      todo.push(...consider({ because: event.type + (what ? ": " + what : "") }));
    }
    return finish(todo, before);
  }
  // Whenever something was written, he is seen writing. Not if he says something, that is more important.
  function finish(todo: Action[], before: number): Action[] {
    save();
    if (
      written > before &&
      isHere() &&
      !tab.asleep &&
      tab.music === null &&
      !todo.some((x) => x.do === "say" || x.do === "gesture")
    )
      todo.push({ do: "write" });
    return todo;
  }

  function clicked(): Action[] {
    const s = session();
    if (!isHere() || tab.speaking) return [];
    tab.pending = null;
    memory.clicks += 1;
    memory.lastSeen = now();
    if (tab.music !== null) {
      note("touched.clickedDuringMusic");
      return LOOK_UP;
    }
    note("touched.clicked");
    learnAbout("click");
    const wasQuiet = s.quiet;
    s.quiet = false;
    s.promise = false;
    const answers = consider({ because: "he was clicked", asked: "click", wasQuiet });
    if (answers.length) return answers;
    const interim = lines.filter((line) => line.id.startsWith("clicked.interim."));
    const line = interim[Math.min(interim.length - 1, Math.floor(random() * interim.length))];
    const c = context("click", wasQuiet);
    const { key, facts } = wording(line, c);
    return [speak(line, { key, facts, text: words.line(key, facts) }, "click")];
  }

  let lastLook = -Infinity;
  function tick(): Action[] {
    if (!memory.session) return [];
    sync();
    const before = written,
      todo = passTime();
    return written > before || todo.length ? finish(todo, before) : todo;
  }
  function passTime(): Action[] {
    const s = session(),
      t = now(),
      visible = tab.hiddenAt === null,
      before = tab.tickAt,
      day = midnight(t);
    const somebody = visible && t - tab.movedAt < RULES.somebodyHere;
    tab.tickAt = t;
    if (tab.typingUntil !== null && t >= tab.typingUntil) tab.typingUntil = null;
    if (tab.typed && t - tab.typed.at >= RULES.typedEnds) letterFinished();
    if (tab.offlineAt !== null && !tab.offlineTold && t - tab.offlineAt >= RULES.offline) {
      tab.offlineTold = true;
      happened("offline");
    }
    // The other tab sent him away, or he already came back there.
    if (s.away && !tab.out) {
      tab.out = true;
      tab.speaking = tab.pending = null;
      tab.asleep = false;
      return [{ do: "hush" }, { do: "ride-out" }];
    }
    if (!s.away && tab.out) {
      tab.out = false;
      tab.arriving = true;
      return [{ do: "ride-in", peek: true }];
    }
    if (s.away) {
      if (s.away.returnAt === null || t < s.away.returnAt || !visible) return [];
      s.away = null;
      s.returned = true;
      s.quiet = true;
      s.promise = !memory.promised;
      tab.out = false;
      tab.arriving = true;
      note("bikeRide.returned");
      return [{ do: "ride-in", peek: true }];
    }
    if (somebody) {
      // The clock really ran past midnight, it was not a sleeping computer that woke up.
      if (
        before !== null &&
        before < day &&
        t - before < 5 * MINUTE &&
        t - day < 3 * MINUTE &&
        s.midnight !== day
      ) {
        s.midnight = day;
        note("visit.midnight");
        happened("midnight");
      }
      stillHere();
    }
    if (tab.pending && t >= tab.pending.from && !tab.speaking) {
      const { kind, until } = tab.pending;
      tab.pending = null;
      if (t < until && mayAnswer()) {
        const todo = answer(kind);
        if (todo.length) return todo;
      }
    }
    if (s.promise) return promise();
    if (
      !tab.asleep &&
      visible &&
      isHere() &&
      !tab.speaking &&
      tab.music === null &&
      !Object.keys(tab.busy).length &&
      t - tab.movedAt >= RULES.sleeps
    ) {
      tab.asleep = true;
      return [{ do: "sleep" }];
    }
    if (t - lastLook >= SECOND) {
      lastLook = t;
      return consider({ because: "time passed" });
    }
    return [];
  }

  return {
    handle,
    tick,
    forget() {
      sync();
      return forgetMemory();
    },
    notesText: () => words.log(memory.notes),
    state: () =>
      JSON.parse(
        JSON.stringify({ ...memory, session: memory.session && { ...memory.session, ...tab } }),
      ) as BrainState,
    thoughts: () => ({ belief: { ...memory.belief }, now: last, spoke: lastSpoke }),
    // What stands in the bubble, to say it again in another language.
    speaking: () => tab.speaking,
    // May this line (still) stand there? The page asks once more when the bubble appears.
    fits,
    place: () => memory.place,
    // The line's text; with factsOnly only the page's data fills in, other facts stay in {braces}.
    preview: (line: Line, factsOnly?: boolean) => {
      const { key, facts } = wording(line, context(null, false));
      return words.line(key, factsOnly ? data : facts, true);
    },
  };
}
