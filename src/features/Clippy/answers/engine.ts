// Understands short typed messages without a language model. It knows nothing about any site:
// topics, example phrases, word groups, names, scenes and texts come in as data, time and chance
// are passed in. Works in Node and in the browser.
//
//   const engine = create(data)
//   const { reply, result, talk } = engine.answer(text, { lang, talk, window, now, random })
//   const { reply, talk } = engine.tick(talk, { now })   a second message that is due, or null
//
//   const team = team(get, words)   one engine per language, team.answer() picks the one a message is written in
//
// An answer whose texts are not loaded yet is { needs }. The page loads them and asks again.
// talk is plain data. Of what the visitor typed it holds the last message only, without private values.

import { numberFormatter } from "../words";

export type ClippyLang = "en" | "de" | "tr";

export interface ClippyWord {
  raw: string;
  word: string;
  umlaut: boolean;
  gap: boolean;
  ends: boolean;
  mark: string;
  loud: boolean;
}

export interface ClippyThing {
  id: string;
  kind: string;
  loose: boolean;
  from: number;
  to: number;
  typed: string;
  off: number;
}

export interface ClippyPrivate {
  found: { kind: string; holds: boolean }[];
  masked: string;
}

export interface ClippyAmount {
  value: number;
  currency: string;
}

export interface ClippySum {
  value: number | null;
  zero: boolean;
  parts: any[];
}

export interface ClippyReply {
  text: string | null;
  key: string;
  tail: any;
  first: any;
  then: any;
  action: any;
  scene: string;
  fork: string;
  suggestions: { id: string; label: string }[];
  buttons: { id: string; to?: string; ask?: boolean; label?: string }[];
  note: any;
  gesture: string | null;
  effect: any;
  [key: string]: any;
}

export interface ClippyResult {
  kind: string;
  topic: string | null;
  thing: string | null;
  suggestions: string[];
  scene: string;
  fork: string;
  why: any;
  [key: string]: any;
}

export interface ClippyTalk {
  topic: string | null;
  thing: string | null;
  things: string[];
  scene: string | null;
  fork: string | null;
  line: any;
  asked: string[];
  offer: any;
  inRow: any;
  said: any;
  amounts: ClippyAmount[];
  misses: number;
  waiting: any;
  told: string[];
  tech: boolean;
  kind: string | null;
  heard: any;
  past: any[];
  asks: number;
  typed: string | null;
  last: any;
  followed: string | null;
  list: string[];
  age: number;
  act: any;
  had: boolean;
  switched: boolean;
  n: number;
  bad: boolean;
  joke: string | null;
  ask: boolean;
  [key: string]: any;
}

export interface ClippyAnswer {
  reply?: ClippyReply;
  result?: ClippyResult;
  talk?: ClippyTalk;
  change?: string;
  needs?: number;
  lang?: string;
  [key: string]: any;
}

export interface ClippyData {
  [key: string]: any;
}

export interface ClippySettings {
  [key: string]: number;
}

export interface ClippyEngine {
  index: Map<string, number>;
  learned(among?: Set<string>): any;
  more(lang: string, packed: any): void;
  answer(text: string, options?: any): ClippyAnswer;
  choose(id: string, options?: any): ClippyAnswer;
  press(to: string, options?: any): ClippyAnswer;
  tick(talk: any, options: { now: number }): { reply: any; talk: ClippyTalk };
  read(text: string, asked?: boolean): any;
  label(id: string, lang: string): any;
  title(id: string, lang: string): any;
  value(name: string, c: any): any;
  data: ClippyData;
  topics: string[];
  settings: ClippySettings;
  size: number;
  [key: string]: any;
}

export interface ClippyTeam {
  answer(text: string, options?: any): ClippyAnswer;
  choose(id: string, options?: any): ClippyAnswer;
  press(to: string, options?: any): ClippyAnswer;
  tongueOf(text: string, page: string): any;
  tick(talk: any, options: { now: number }): { reply: any; talk: ClippyTalk };
  [key: string]: any;
}

// ---- Letters and words
const PLAIN: Record<string, string> = {
  ß: "ss",
  ı: "i",
  æ: "ae",
  ø: "o",
  œ: "oe",
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "„": '"',
};
export function normalise(text: string): string {
  return String(text)
    .replace(/[İI]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ßıæøœ’‘“”„]/g, (c: any) => PLAIN[c])
    .replace(/\s+/g, " ")
    .trim();
}
// Words as typed and as compared: { raw, word, umlaut }. gap: a comma or more stands before it. ends: a new sentence
// begins with it. loud: *so* or SO.
export function split(text: string): ClippyWord[] {
  const found = [];
  let end = 0;
  text = String(text);
  for (const m of text.matchAll(/@[a-z]+|[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*|\d+(?:[.,]\d+)*/gu)) {
    const raw = m[0];
    let word = normalise(raw);
    // "winamp'i", "Alper'in": Turkish endings after a name. "what's", "don't": one word.
    const cut = word.indexOf("'");
    if (cut > 0)
      word = /^(s|t|re|ve|ll|d|m)$/.test(word.slice(cut + 1))
        ? word.replace("'", "")
        : word.slice(0, cut);
    const before = text.slice(end, m.index);
    if (found.length && before.includes("?")) found[found.length - 1].mark = "?";
    end = m.index + raw.length;
    if (word)
      found.push({
        raw,
        word,
        umlaut: /[äöü]/i.test(raw.normalize("NFC")),
        gap: /[,.;:!?()\n–—]| - /.test(before),
        ends: !!found.length && /[.!?\n…]/.test(before),
        mark: "",
        loud:
          (before.endsWith("*") && text[end] === "*") ||
          (raw.length > 1 && raw === raw.toUpperCase() && raw !== raw.toLowerCase()),
      });
  }
  if (found.length && text.slice(end).includes("?")) found[found.length - 1].mark = "?";
  if (found.length > 2 && found.filter((w: any) => w.loud).length > found.length / 2)
    for (const w of found) w.loud = false;
  return found;
}
// Endings, longest first. The rest keeps at least four letters. Both sides are cut the same way.
const ENDINGS = {
  tr: "lerinizden larinizdan lerimizden larimizdan lerinden larindan lerinin larinin lerine larina lerini larini lerin larin leriniz lariniz lerim larim leri lari lerde larda lerden lardan lere lara siniz sunuz iniz unuz imiz umuz yorsun yorsunuz iyorsun uyorsun iyor uyor misin musun mis mus acak ecek mek mak ler lar nin nun den dan ten tan yle yla sin sun dir dur tir tur in un im um yi yu ya ye de da te ta si su i u",
  de: "ungen ung erin innen chen lich ern est st en er es em te ten t e n s",
  en: "ations ation ments ment ings ing ers er ies ied ed es ly s y",
};
const ALL_ENDINGS = [...new Set(Object.values(ENDINGS).flatMap((e: any) => e.split(" ")))].sort(
  (a: any, b: any) => b.length - a.length,
);
export function stem(word: string): string {
  if (word.length < 5 || /\d|@/.test(word)) return word;
  for (let round = 0; round < 2; round++) {
    const end = ALL_ENDINGS.find((e: any) => word.length - e.length >= 4 && word.endsWith(e));
    if (!end) break;
    word = word.slice(0, -end.length);
  }
  return word;
}
// Letters wrong, missing, too many or swapped. Stops counting above max.
export function distance(a: string, b: string, max = 9): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [],
    row = Array.from({ length: b.length + 1 }, (_: any, i: any) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d = Math.min(d, before[j - 2] + 1);
      next.push(d);
      if (d < least) least = d;
    }
    if (least > max) return max + 1;
    before = row;
    row = next;
  }
  return row[b.length];
}
const allowed = (word: any) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

// ---- Things recognised by their form
const LENGTH: Record<string, number> = {
  DE: 22,
  TR: 26,
  AT: 20,
  CH: 21,
  NL: 18,
  FR: 27,
  ES: 24,
  IT: 27,
  GB: 22,
  BE: 16,
  PL: 28,
  BG: 22,
  GR: 27,
};
export function ibanHolds(value: string): boolean {
  const s = value.replace(/[\s.-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  if (LENGTH[s.slice(0, 2)] && s.length !== LENGTH[s.slice(0, 2)]) return false;
  let rest = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) rest = Number(String(rest) + parseInt(c, 36)) % 97;
  return rest === 1;
}
export function cardHolds(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length < 13 || d.length > 19 || /^(\d)\1+$/.test(d)) return false;
  let sum = 0;
  [...d].reverse().forEach((c: any, i: any) => {
    let n = +c;
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  });
  return sum % 10 === 0;
}
const IBAN_START = /(?<![\p{L}\d])[a-z]{2}\d{2}[ a-z0-9.-]{11,45}/giu;
const CARD = /(?<![\d+])\d(?:[ -]?\d){12,18}(?!\d)/g;
const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+/giu;
const PHONE =
  /(?<![\d.,])(?:(?:\+|00)[1-9][\d ()/.-]{7,17}\d|\(?0[1-9][\d ()/-]{7,14}\d|\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4})(?!\d)/g;
const DATE = /(?<!\d)(?:\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2})(?!\d)/g;
const STREET = [
  /(?<!\p{L})[\p{L}-]*(?:stra(?:ß|ss)e|str\.|gasse|weg|platz|allee)\s+\d{1,4}\s?[a-z]?(?![\p{L}\d])(?:\s*,?\s*\d{5}(?:\s+\p{L}+)?)?/giu,
  /(?<!\d)\d{1,5}\s+(?:\p{L}+\s+){1,3}(?:street|st\.|avenue|ave\.?|road|rd\.?|lane|drive|boulevard|blvd\.?)(?!\p{L})/giu,
  /(?:\p{L}+\s+){1,3}(?:mahallesi|mah\.|caddesi|cad\.|soka[gğ][iı]|sok\.|sk\.)[^\n]{0,30}?(?:no\s*[:.]?\s*)?\d{1,4}(?:\s*\/\s*\d{1,4})?/giu,
];
const LINK = /(?:https?:\/\/|www\.)\S+/gi;
const EMOJI = /\p{Extended_Pictographic}/u;
// oxlint-disable-next-line no-misleading-character-class -- ZWJ and variation selector stand in the class on purpose.
const NOT_EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{200d}\u{fe0f}\s!?.]/gu;
const HIDDEN = "\x01",
  HELD = "\x02";
// Everything that must not be kept or shown again. Wider than what a scene reacts to: a mistyped IBAN is private too.
function findPrivate(text: any) {
  const found: { kind: string; holds: boolean }[] = [];
  const take = (kind: any, re: any, holds?: any) => {
    text = text.replace(re, (value: any) => {
      const ok = holds ? holds(value) : true;
      if (ok === null) return value;
      found.push({ kind, holds: ok });
      return HIDDEN;
    });
  };
  // The check digits say where an IBAN ends if words follow right behind it.
  text = text.replace(IBAN_START, (v: any) => {
    const ends: number[] = [];
    for (let n = v.length; n > 14; n--)
      if (/[a-z0-9]/i.test(v[n - 1]) && !/[a-z0-9]/i.test(v[n] || " ")) ends.push(n);
    const right = ends.find((n: any) => ibanHolds(v.slice(0, n)));
    if (right) {
      found.push({ kind: "iban", holds: true });
      return HIDDEN + v.slice(right);
    }
    const long = v.match(/^[a-z]{2}\d{2}(?:[ .-]?(?=[a-z]{0,4}\d)[a-z0-9]{1,4}(?![a-z]))+/i);
    if (long && long[0].replace(/\D/g, "").length >= 10) {
      found.push({ kind: "iban", holds: false });
      return HIDDEN + v.slice(long[0].length);
    }
    return v;
  });
  take("card", CARD, (v: any) =>
    cardHolds(v) ? true : v.replace(/\D/g, "").length === 16 ? false : null,
  );
  take("email", EMAIL);
  for (const re of STREET) take("address", re);
  const dates: string[] = [];
  text = text.replace(DATE, (d: any) => {
    dates.push(d);
    return HELD;
  });
  take("phone", PHONE);
  text = text.replaceAll(HELD, () => dates.shift());
  return { found, masked: text };
}
export const redact = (text: string): string =>
  findPrivate(String(text)).masked.replaceAll(HIDDEN, "[private]");

const CURRENCY = [
  ["EUR", "€", "euroluk|euros?|eur"],
  ["USD", "$", "usd|dollars?|dolar"],
  ["TRY", "₺", "try|tl|liras?"],
  ["GBP", "£", "gbp|pounds?|quid|pfund|sterlin"],
  ["CENT", "¢", "cents?|ct"],
];
const NUMBER = "\\d{1,3}(?:[., ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
function readNumber(s: any) {
  s = s.replace(/\s/g, "");
  const m = s.match(/[.,](\d{1,2})$/);
  return m
    ? Number(s.slice(0, -m[0].length).replace(/[.,]/g, "") + "." + m[1])
    : Number(s.replace(/[.,]/g, ""));
}
export function findAmount(text: string, numbers: Record<string, any> = {}): ClippyAmount | null {
  const t = normalise(text),
    words = Object.keys(numbers).join("|") || "\x03";
  for (const [currency, sign, form] of CURRENCY) {
    const m =
      t.match(
        new RegExp(
          "(?<![\\p{L}\\d.,])(" +
            NUMBER +
            "|" +
            words +
            ")\\s*(?:[" +
            sign +
            "]|(?:" +
            form +
            ")(?!\\p{L}))",
          "u",
        ),
      ) || t.match(new RegExp("[" + sign + "]\\s*(" + NUMBER + ")", "u"));
    if (!m) continue;
    const n = numbers[m[1]] ?? readNumber(m[1]);
    if (!(n > 0) || !Number.isFinite(n)) continue;
    return currency === "CENT" ? { value: n / 100, currency: "EUR" } : { value: n, currency };
  }
  return null;
}
// Sums with two or three numbers: "2+2", "what's 12 times 3". words: how the signs are spelled, around: words that may
// stand beside a sum. Anything else in the message, and it is no sum.
const exact = (n: any) => Number(n.toPrecision(12));
export function findSum(
  text: string,
  numbers: Record<string, any> = {},
  { words = {}, around = "" }: { words?: Record<string, string>; around?: string } = {},
): ClippySum | null {
  let t =
    " " +
    normalise(text)
      .replace(/'/g, "")
      .replace(/[×·∙]/g, "*")
      .replace(/[÷:]/g, "/")
      .replace(/[−–]/g, "-")
      .replace(/[?!=]|\.(?!\d)/g, " ") +
    " ";
  for (const [w, sign] of Object.entries<any>(words).sort(
    (a: any, b: any) => b[0].length - a[0].length,
  ))
    t = t.replace(new RegExp("(?<!\\p{L})" + w + "(?!\\p{L})", "gu"), " " + sign + " ");
  t = t
    .replace(/\p{L}+/gu, (w: any) =>
      Object.hasOwn(numbers, w) ? numbers[w] : around.split(" ").includes(w) ? " " : w,
    )
    .trim();
  if (/^24 ?\/ ?7$/.test(t)) return null; // "round the clock"
  const m = t.match(
    /^(-?\d+(?:[.,]\d+)?)\s*([-+*/])\s*(\d+(?:[.,]\d+)?)(?:\s*([-+*/])\s*(\d+(?:[.,]\d+)?))?$/,
  );
  if (!m) return null;
  const [a, b, c] = [m[1], m[3], m[5]].map((n: any) =>
      n === undefined ? null : Number(n.replace(",", ".")),
    ),
    signs = [m[2], m[4]];
  const work = (x: any, sign: any, y: any) =>
    sign === "+" ? x + y : sign === "-" ? x - y : sign === "*" ? x * y : x / y;
  const zero = (signs[0] === "/" && b === 0) || (signs[1] === "/" && c === 0);
  const value = zero
    ? null
    : c === null
      ? work(a, signs[0], b)
      : /[*/]/.test(signs[1]) && /[-+]/.test(signs[0])
        ? work(a, signs[0], work(b, signs[1], c))
        : work(work(a, signs[0], b), signs[1], c);
  if (!zero && Math.abs(value) > 1e12) return null;
  return {
    value: zero ? null : exact(value),
    zero,
    parts: [a, signs[0], b, ...(c === null ? [] : [signs[1], c])],
  };
}
const EMOJI_GROUPS = [
  ["laugh", "😂🤣😆😹😄😁😅😀😃"],
  ["heart", "❤💕💖💙💚💛🧡💜🖤🥰😍😘💗♥"],
  ["thumbs", "👍👏🙌💪👌🎉🔥"],
  ["sad", "😢😭☹🙁😞😔💔🥺"],
  ["angry", "😠😡🤬👎🖕"],
  ["clip", "📎🖇"],
];
// Laughter in any spelling, also with a word or two around it that change nothing ("lmao even", "haha ok").
const LAUGH_WORD =
  /^(?:[bmw]?a*(?:h+[aeiu]+){2,}h*|lo+l+(?:o+l+)*|l+m+f?a+o+|rofl+|lu+l|ke+k+|x+d+|k{3,}|ja(?:ja)+|(?:hi+){2,}|(?:s[jk]|k[sj]|sd|js|dj|kd|lk|sl){2,}[a-zışğ]*|random+|höhö+)$/iu;
const SMILE = /[:;=x]-?[dp)3](?![\p{L}\d])|\^\^/iu,
  AROUND_LAUGH =
    /^(?:even|ok|okay|oh|omg|man|dude|bro|nice|good|one|that|was|so|funny|gut|der|war|ja|echt|alter|ya|abi|iyi|cok|iyiydi|olum|lan|aynen)$/;
function laughs(text: any) {
  const words = text.replace(SMILE, " ").match(/[\p{L}\d]+/gu) || [],
    hits = words.filter((w: any) => LAUGH_WORD.test(w) && !/^(?:ha|he|hi|hu|hey|hehe?r)$/i.test(w));
  if (words.length > 1 && words.every((w: any) => /^h[aeiu]$/i.test(w))) return true;
  if (!words.length) return SMILE.test(text);
  return (
    hits.length > 0 &&
    words.length - hits.length <= 3 &&
    words.every((w: any) => hits.includes(w) || AROUND_LAUGH.test(normalise(w)))
  );
}
export function readForms(text: string, numbers: Record<string, any>, sums: any): any {
  const { found, masked } = findPrivate(text);
  const rest = masked.replaceAll(HIDDEN, " "),
    forms: any = {};
  for (const f of found) forms[f.holds ? f.kind : f.kind + "_wrong"] = true;
  const clean = rest.replace(LINK, " ").trim();
  if (clean !== rest.trim()) forms.link = true;
  if (rest.match(DATE)) forms.date = true;
  const amount = findAmount(rest, numbers);
  if (amount) forms.amount = true;
  const alone = !/[\p{L}\d]/u.test(clean.replace(/(?<!\p{L})iban(?!\p{L})\s*:?/iu, ""));
  if (EMOJI.test(text) && !text.replace(NOT_EMOJI, "")) {
    const group = EMOJI_GROUPS.find(([, all]: any) => [...all].some((e: any) => text.includes(e)));
    forms["emoji_" + (group ? group[0] : "other")] = true;
  } else if (laughs(text)) forms.emoji_laugh = true;
  let sum = !Object.keys(forms).length && sums ? findSum(clean, numbers, sums) : null;
  if (!sum && !Object.keys(forms).length && sums)
    for (const part of clean.split(/[.!?;]+/)) {
      const t = part.trim();
      if (/\d/.test(t)) {
        sum = findSum(t, numbers, sums);
        if (sum) break;
      }
    }
  if (sum) {
    forms.sum = true;
    if (sum.zero) forms.sum_zero = true;
  }
  if (/^[\s?!.]*\?[\s?!.]*$/.test(text)) forms.marks = true;
  if (!Object.keys(forms).length && /^[\d\s.,+*/=-]+$/.test(text) && /\d/.test(text))
    forms.numbers = true;
  if (
    /[{};]\s*$|=>|<\/?[a-z]+[^>]*>|(?<!\p{L})(?:const|let|function|def|import|SELECT)(?!\p{L}).*[=({]/u.test(
      clean,
    ) &&
    !laughs(text)
  )
    forms.code = true;
  return { forms, amount, sum, alone, clean };
}
// Keys hit at random: no vowels, or a run along the keyboard.
const KEYS = ["qwertyuiop", "qwertzuiop", "asdfghjkl", "yxcvbnm", "zxcvbnm"];
const gibberish = (w: any) =>
  w.length >= 5 &&
  (!/[aeiouy]/.test(w) ||
    /[bcdfghjklmnpqrstvwxz]{6}/.test(w) ||
    KEYS.some((k: any) => {
      for (let i = 0; i + 5 <= k.length; i++) if (w.includes(k.slice(i, i + 5))) return true;
      return false;
    }));

// ---- The engine
const NONE = "none",
  LATER = { later: true },
  LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGH";
// sure: least score to answer. lead: how far ahead of the second. ask: least score to offer suggestions.
export const SETTINGS = {
  sure: 0.8,
  sureAgain: 0.6,
  lead: 0.35,
  ask: 0.12,
  show: 0.02,
  showLean: 0.02,
  none: 0.5,
  rounds: 20,
  seed: 7,
  skip: 0.01,
  decay: 0.0014,
  grams: 0.35,
  group: 2,
  unknown: 0.8,
  pair: 0.8,
  context: 2,
  ownWeight: 1,
  kindWeight: 0.25,
  // near: this alike to one example is enough. kind: least likeness to pick a kind of question. met: least share of a message he must know.
  // hangs: at most this much of a decision may rest on one word. offer: least score to offer a topic from offerOnly without its words.
  near: 0.72,
  nearLead: 0.15,
  kind: 0.46,
  met: 0.65,
  metLong: 0.7,
  long: 6,
  hangs: 0.65,
  clear: 0.9,
  offer: 0.45,
  vague: 0.95,
  // lean: least score to answer and add other topics. leanLead: how far ahead. leanMet, leanWord: what he must know of it, at most how much on one word.
  lean: 0.5,
  leanLead: 0.15,
  leanMet: 0.52,
  leanWord: 1,
  leanVague: 0.6,
  // nearly: this alike to a kind of question that is not the best topic, but at most nearlyLead behind it. nearTop: least score of its topic.
  nearly: 0.7,
  nearSame: 0.45,
  leanNear: 0.45,
  nearWeak: 0.3,
  nearlyLead: 0.2,
  nearTop: 0.1,
  // you, loud, he: how much "you", "YOU" and "he" speak for or against questions about himself. not: how much "not X" lowers X.
  you: 0.2,
  loud: 1.5,
  he: 3,
  not: 5,
  notAt: 0.25,
  next: 0.04,
  // wrong: this alike to a complaint. heard: least likeness to keep a kind of question for a pressed suggestion.
  wrong: 0.6,
  heard: 0.3,
  kindLean: 0.4,
  // phrases: 0 leaves out the phrases, to measure without them. either: a topic this likely is no "cats or dogs".
  phrases: 1,
  either: 0.6,
  prior: 1,
  // close, closeLean: a topic this much behind the best one is not offered beside it.
  close: 0.05,
  closeLean: 0,
  // selfNear: least likeness to a question about himself before he leans to one.
  selfNear: 0.4,
  // priorGroup, priorWord: weights smaller than this do not travel along.
  priorGroup: 1.2,
  priorWord: 99,
  // askMet: he asks back only when he knows this much of a message.
  askMet: 0,
  // askTop: he asks back only if the best topic has this score, askOne: with a single button. stated: a statement needs a question he knows this well to be taken as one.
  cueNear: 0.7,
  helps: 0.5,
  cueBelow: 0.6,
  cueNever: 0.9,
  cueLeast: 0.05,
  longAsk: 8,
  askLong: 0.4,
  askTop: 0.12,
  askOne: 0.2,
  stated: 0.6,
};

export function create(data: ClippyData, settings?: Partial<ClippySettings>): ClippyEngine {
  const S = { ...SETTINGS, ...(data.settings || {}), ...(settings || {}) };
  const topics = Object.keys(data.topics),
    classes = [...topics, NONE],
    at = Object.fromEntries(classes.map((c: any, i: any) => [c, i]));
  const numbers = data.numbers || {};
  // "c#" and "a:" lose their sign when a text is split into words, so they get a word of their own first.
  // A star at the end stands for any ending.
  const spellings = Object.entries<any>(data.spellings || {}).map(([from, to]: any) => {
    const open = from.endsWith("*");
    return [
      new RegExp(
        "(?<![\\p{L}\\d])" +
          (open ? from.slice(0, -1) : from).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
          (open ? "\\p{L}*" : "") +
          "(?![\\p{L}\\d])",
        "giu",
      ),
      " " + to + " ",
    ];
  });
  const spell = (text: any) => spellings.reduce((t: any, [re, to]: any) => t.replace(re, to), text);
  const persons = data.persons || {},
    endings = persons.endings ? new RegExp(persons.endings) : null,
    told = data.reply || {};
  // Phrases ("tea/coffee or tea/coffee"): every word in this order, a star for any ending, "/" between words that will do.
  // Around them only words that change nothing may stand, so "his favourite colour" is no question about Clippy's.
  const plainWords = (s: any) => split(s.replace(/[*_]/g, " ")).map((w: any) => w.word),
    phrasesOf: any = {},
    SELF = ["i", "im", "ive", "id"];
  const oneOf = (s: any) =>
    s
      .split("/")
      .filter(Boolean)
      .map((x: any) => ({ w: plainWords(x)[0] || normalise(x), star: x.endsWith("*") }));
  const listOf = (s: any) =>
    (s || "")
      .split(" | ")
      .filter((x: any) => x.trim())
      .map((x: any) => x.trim().split(/\s+/).map(oneOf));
  function learnPhrases(lang: any, p: any) {
    const set = (s: any) =>
      new Set(
        (s || "")
          .split(/\s+/)
          .filter(Boolean)
          .map((x: any) => plainWords(x)[0]),
      );
    const table = Object.entries<any>(p.say).flatMap(([key, s]: any) =>
      listOf(s).map((tokens: any) => ({ key, tokens })),
    );
    phrasesOf[lang] = {
      fill: set(p.fill),
      table,
      asks: new Set(
        listOf(p.say.why)
          .filter((t: any) => t.length === 1)
          .flat(2)
          .map((x: any) => x.w)
          .filter((w: any) => w.length > 2 && !set(p.fill).has(w)),
      ),
      verbs: set(p.verbs),
      around: set(p.around),
      never: set(p.never),
      targets: Object.entries<any>(p.targets).map(([id, s]: any) => [
        id,
        s.split(" ").map((n: any) => plainWords(n).join(" ")),
      ]),
      either: set(p.either),
      nth: Object.entries<any>(p.nth).map(([n, s]: any) => [
        n,
        new Set(s.split(" ").map((x: any) => plainWords(x).join(" "))),
      ]),
      nthFill: set(p.nthFill),
    };
    if (p.speech) hearOf[lang] = learnHearing(p);
    const q = phrasesOf[lang],
      words = [
        ...q.table.flatMap((x: any) => x.tokens.flat()).map((x: any) => x.w),
        ...q.fill,
        ...q.verbs,
        ...[...q.targets, ...q.nth]
          .flatMap(([, all]: any) => [...all])
          .filter((w: any) => !w.includes(" ")),
        ...(hearOf[lang] ? hearOf[lang].words : []),
      ];
    for (const w of words)
      if (w && !known.has(w)) {
        known.set(w, 1);
        stems.add(stem(w));
        if (w.length >= 4 && !/\d|@/.test(w)) (byLength[w.length] ||= []).push(w);
      }
    fixes.clear();
  }
  // Speech: which words start a question, an order or a wish. Cues: words that belong together, wherever they stand.
  const hearOf: any = {};
  const manyOf = (s: any) => s.split("_").map((x: any) => plainWords(x)[0] || normalise(x));
  const bag = (s: any) => {
    const all = s.split(/\s+/).filter(Boolean).map(manyOf);
    return {
      one: new Set(all.filter((x: any) => x.length === 1).flat()),
      many: all.filter((x: any) => x.length > 1).sort((a: any, b: any) => b.length - a.length),
    };
  };
  function learnHearing(p: any) {
    const words = new Set(
        (p.speech.plain || "")
          .split(" ")
          .filter(Boolean)
          .map((x: any) => plainWords(x)[0]),
      ),
      termOf = (s: any) => {
        const not = s[0] === "!",
          first = s[0] === "^",
          alts = s
            .replace(/^[!^]/, "")
            .split("/")
            .flatMap((x: any) => {
              if (x[0] !== "$") return [x];
              if (!p.sets[x.slice(1)]) throw new Error("No list " + x);
              return p.sets[x.slice(1)].split("/");
            })
            .map((x: any) => ({ star: x.endsWith("*"), words: manyOf(x.replace("*", "")) }));
        if (!not)
          for (const a of alts)
            if (!a.star) for (const w of a.words) if (w.length > 4) words.add(w); // "main" is no misspelt "mail"
        return { not, first, alts };
      };
    const cues = Object.entries<any>(p.cues).map(([key, s]: any) => ({
      key: key.replace(">", ""),
      ways: s.split(" | ").map((x: any) => x.trim().split(/\s+/).map(termOf)),
    }));
    const light = new Set(
      [
        p.fill,
        p.speech.ask,
        p.speech.inside,
        (p.sets.he || "").replaceAll("/", " "),
        "a an the or of that so der die das ein eine einen oder bir mi mu ya yoksa",
      ]
        .join(" ")
        .split(/\s+/)
        .filter(Boolean)
        .map((x: any) => plainWords(x)[0]),
    );
    return {
      light,
      ...Object.fromEntries(Object.entries<any>(p.speech).map(([k, s]: any) => [k, bag(s)])),
      cues,
      words,
    };
  }
  const side = data.side || [],
    loose = data.loose || {},
    bare = data.bare || []; // kinds of names that can come several at a time and are not remembered

  // Word groups: "resume": "cv lebenslauf* stack_overflow". The star stands for any ending.
  const exact = new Map(),
    starts: any[] = [],
    phrases: any[] = [],
    groupWords = new Set();
  const add = (map: any, k: any, v: any) => {
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(v);
  };
  for (const [group, list] of Object.entries<any>(data.groups || {}))
    for (const entry of list.split(/\s+/)) {
      if (entry.includes("_")) {
        const words = entry.split("_").map(normalise);
        phrases.push([words, group]);
        for (const w of words) if (!w.endsWith("*")) groupWords.add(w);
      } else if (entry.endsWith("*")) {
        const s = normalise(entry.slice(0, -1));
        starts.push([s, group]);
        groupWords.add(s);
      } else {
        const s = normalise(entry);
        add(exact, s, group);
        groupWords.add(s);
      }
    }
  const groupsOf = new Map();
  function groupsFor(word: any) {
    let g = groupsOf.get(word);
    if (!g) {
      g = [
        ...new Set([
          ...(exact.get(word) || []),
          ...starts.filter(([s]: any) => word.startsWith(s)).map(([, x]: any) => x),
        ]),
      ];
      groupsOf.set(word, g);
    }
    return g;
  }

  // The words of all examples, and which of them were written with an umlaut ("fuer" is "für").
  const known = new Map(),
    umlauts = new Set();
  const bend = (w: any) => {
    const f = w.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
    return f !== w && umlauts.has(f) ? f : w;
  };
  const examples = data.examples.map((e: any) => ({ ...e, words: split(spell(e.text)) }));
  for (const e of examples) for (const w of e.words) if (w.umlaut) umlauts.add(w.word);
  for (const e of examples)
    for (const w of e.words) {
      w.word = bend(w.word);
      known.set(w.word, (known.get(w.word) || 0) + 1);
    }
  for (const w of groupWords) if (!known.has(w)) known.set(w, 1);
  const byLength: any = {};
  for (const w of known.keys())
    if (w.length >= 4 && !/\d|@/.test(w)) (byLength[w.length] ||= []).push(w);
  const stems = new Set([...known.keys()].map(stem));
  // Words he says himself are known words: they are never mistaken for a typo.
  const textKnown = new Set();
  const addTextWords = (x: any) => {
    if (typeof x === "string") {
      for (const w of split(x)) {
        const word = bend(w.word);
        if (word.length > 1 && !known.has(word)) {
          known.set(word, 1);
          textKnown.add(word);
        }
      }
    } else if (x && typeof x === "object") for (const v of Object.values(x)) addTextWords(v);
  };
  for (const t of Object.values(data.texts || {})) addTextWords(t);
  const fixes = new Map();
  for (const [lang, p] of Object.entries<any>(data.phrases || {})) learnPhrases(lang, p);
  function correct(word: any) {
    if (
      known.has(word) ||
      word.length < 4 ||
      /\d|@/.test(word) ||
      groupsFor(word).length ||
      (word.length >= 6 && stems.has(stem(word))) ||
      gibberish(word)
    )
      return word;
    if (fixes.has(word)) return fixes.get(word);
    const max = allowed(word);
    let best = word,
      least = max + 1;
    for (let l = word.length - max; l <= word.length + max; l++)
      for (const k of byLength[l] || []) {
        const wrong = distance(word, k, max);
        if (wrong > max) continue;
        const d = wrong + (k[0] !== word[0] ? 0.6 : 0) - Math.min(0.3, known.get(k) / 100);
        if (d < least) {
          least = d;
          best = k;
        }
      }
    // The first letter is hardly ever wrong. Short words must keep it, and two mistakes need the first two right.
    if (word.length < 6 && best[0] !== word[0]) best = word;
    if (distance(word, best, max) === 2 && best.slice(0, 2) !== word.slice(0, 2)) best = word;
    fixes.set(word, best);
    return best;
  }

  // "nooo" is "no", "neeein" is "nein".
  function squeeze(word: any) {
    if (
      (known.has(word) && !textKnown.has(word)) ||
      groupsFor(word).length ||
      !/(.)\1/.test(word) ||
      /^(.)\1+$/.test(word)
    )
      return word;
    return (
      [
        word.replace(/(.)\1{2,}/g, "$1"),
        word.replace(/(.)\1{2,}/g, "$1$1"),
        word.length < 6 || /(.)\1\1/.test(word) ? word.replace(/(.)\1+/g, "$1") : word,
      ].find((w: any) => w !== word && (known.has(w) || groupsFor(w).length)) || word
    );
  }

  // Names: every spelling as a list of words.
  const names: any[] = [];
  for (const [id, thing] of Object.entries<any>(data.things))
    for (const n of [...thing.names, ...(thing.loose || [])])
      names.push({
        id,
        kind: thing.kind,
        loose: !thing.names.includes(n),
        words: split(spell(n)).map((w: any) => w.word),
      });
  names.sort((a: any, b: any) => b.words.length - a.words.length);
  // "go", "c" and "swift" are names only beside a word such as "know" or "written in", or beside another name of the kind.
  const inGroup = (w: any, g: any) => !!w && groupsFor(w.word).includes(g);
  function likely(words: any, t: any, things: any, asked: any) {
    const { before, after, never, skip } = loose,
      prev = words[t.from - 1],
      next = words[t.to];
    if (inGroup(prev, never) || inGroup(next, never)) return false;
    if (things.some((x: any) => x.kind === t.kind && !x.loose) || inGroup(next, after)) return true;
    if (asked && words.length <= 3) return true;
    for (let i = t.from - 1, steps = 0; i >= 0 && steps < 2; i--) {
      if (inGroup(words[i], before)) return true;
      if (!inGroup(words[i], skip)) steps++;
    }
    return false;
  }
  function findThings(words: any, tolerant: any, asked?: any) {
    const things: any[] = [],
      used = new Set();
    for (const name of names)
      for (let i = 0; i + name.words.length <= words.length; i++) {
        if (name.words.some((_: any, k: any) => used.has(i + k))) continue;
        let off = 0;
        const fits = name.words.every((n: any, k: any) => {
          const w = words[i + k].word;
          if (w === n) return true;
          if (name.loose) return false;
          if (n.length >= 4 && w.startsWith(n) && ALL_ENDINGS.includes(w.slice(n.length)))
            return true;
          if (!tolerant || n.length < 5 || known.has(w) || groupsFor(w).length) return false;
          const d = distance(w, n, allowed(n));
          off += d;
          return d <= allowed(n) && w[0] === n[0];
        });
        if (!fits) continue;
        name.words.forEach((_: any, k: any) => used.add(i + k));
        things.push({
          id: name.id,
          kind: name.kind,
          loose: name.loose,
          from: i,
          to: i + name.words.length,
          typed: words
            .slice(i, i + name.words.length)
            .map((w: any) => w.raw)
            .join(" "),
          off,
        });
      }
    return things
      .filter((t: any) => !t.loose || likely(words, t, things, asked))
      .sort((a: any, b: any) => a.from - b.from);
  }
  // For the kinds in data.about the name itself says nothing about the topic: "code of @project".
  const nameWords = (words: any, things: any) => {
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const t = things.find((x: any) => x.from === i && data.about[x.kind]);
      if (t) {
        out.push({ ...words[i], raw: t.typed, word: "@" + t.kind });
        i = t.to - 1;
      } else out.push(words[i]);
    }
    return out;
  };

  // What a message consists of, each with the word it came from.
  function features(words: any, extra?: any) {
    const out = new Map(),
      put = (f: any, i: any, weight: any) => {
        if (!out.has(f)) out.set(f, { from: i, weight });
      };
    words.forEach((w: any, i: any) => {
      put("w:" + w.word, i, 1);
      if (w.word[0] === "@") return;
      const s = stem(w.word);
      put("s:" + s, i, 1);
      for (const g of groupsFor(w.word)) put("g:" + g, i, S.group);
      if (w.word.length > 3) {
        const p = "^" + w.word + "$";
        for (let k = 0; k + 4 <= p.length; k++) put("c:" + p.slice(k, k + 4), i, S.grams);
      }
      const next = words[i + 1];
      if (next) put("2:" + s + " " + stem(next.word), i, S.pair);
    });
    for (const [list, g] of phrases)
      for (let i = 0; i + list.length <= words.length; i++)
        if (
          list.every((x: any, k: any) =>
            x.endsWith("*")
              ? words[i + k].word.startsWith(x.slice(0, -1))
              : words[i + k].word === x,
          )
        )
          put("g:" + g, i, S.group);
    const n = words.length;
    put("n:" + (n <= 1 ? 1 : n <= 3 ? 3 : n <= 7 ? 7 : 8), -1, 0.5);
    const keys = words.findIndex((w: any) => gibberish(w.word));
    if (keys >= 0) put("x:keys", keys, 2);
    for (const f of extra || []) put(f, -1, 1.5);
    return out;
  }

  // Always in the same order, so that the page learns the same as the measurement.
  const orderOf = (e: any) =>
    e.lang + " " + e.words.map((w: any) => w.word).join(" ") + " " + e.topics + (e.kind || "");
  for (const e of examples) e.at = orderOf(e);
  examples.sort((a: any, b: any) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

  // Learning: every feature gets a weight per topic (softmax regression). Rare ones count more.
  const count = new Map(),
    rows: any[] = [];
  for (const e of examples) {
    const f = features(
      nameWords(e.words, findThings(e.words, false)),
      /^[\d\s]+$/.test(e.text) ? ["x:numbers"] : [],
    );
    rows.push({
      f,
      topics: e.topics,
      own: e.from === "own",
      kind: e.kind || null,
      extra: !e.topics.every((t: any) => t in at),
    });
    for (const k of f.keys()) count.set(k, (count.get(k) || 0) + 1);
  }
  const index = new Map(),
    rare: any[] = [];
  // A run of letters or a pair that occurs once says nothing about other messages.
  // Groups that start with "~" are only for the scenes.
  for (const [k, n] of count)
    if (!k.startsWith("g:~") && (n > 1 || !/^[c2]/.test(k))) {
      index.set(k, index.size);
      rare.push(Math.log(1 + rows.length / n));
    }
  const C = classes.length,
    W = new Float32Array(index.size * C),
    B = new Float32Array(C),
    G = new Float32Array(index.size * C).fill(1e-4),
    GB = new Float32Array(C).fill(1e-4);
  const unseen = Math.log(1 + rows.length);
  function vector(f: any) {
    const ids = [],
      values = [];
    let sum = 0;
    for (const [k, { weight }] of f) {
      const i = index.get(k);
      // A word he never met makes everything else he recognised count less.
      if (i === undefined) {
        if (/^[ws]:/.test(k)) sum += (weight * unseen * S.unknown) ** 2;
        continue;
      }
      const v = weight * rare[i];
      ids.push(i);
      values.push(v);
      sum += v * v;
    }
    const len = Math.sqrt(sum) || 1;
    return { ids, values: values.map((v: any) => v / len) };
  }
  const p = new Float64Array(C);
  function spread(v: any, bias?: any) {
    let max = -Infinity,
      sum = 0;
    for (let c = 0; c < C; c++) p[c] = B[c] + (bias ? bias[c] : 0);
    for (let k = 0; k < v.ids.length; k++) {
      const base = v.ids[k] * C,
        value = v.values[k];
      for (let c = 0; c < C; c++) p[c] += W[base + c] * value;
    }
    for (let c = 0; c < C; c++) if (p[c] > max) max = p[c];
    for (let c = 0; c < C; c++) sum += p[c] = Math.exp(p[c] - max);
    for (let c = 0; c < C; c++) p[c] /= sum;
    return p;
  }
  // Complaints ("that's wrong") are only compared, they are no topic.
  for (const r of rows) {
    r.v = vector(r.f);
    if (r.extra) continue;
    r.y = new Float32Array(C);
    const t = r.topics.length ? r.topics : [NONE];
    t.forEach((x: any, i: any) => {
      r.y[at[x]] = t.length === 1 ? 1 : i ? 0.4 / (t.length - 1) : 0.6;
    });
  }
  // What the word groups mean was learned from all languages when the files were built: { group: "topic:weight ..." }.
  if (data.prior)
    for (const [k, s] of Object.entries<any>(data.prior)) {
      const i = index.get(k);
      if (i === undefined && k !== "") continue;
      // "a5c-3": 5 for the first topic, -3 for the third, in halves.
      for (const [, c, v] of s.matchAll(/([a-zA-Z])(-?\d+)/g)) {
        const at = LETTERS.indexOf(c);
        if (k === "") B[at] = v / 2;
        else W[i * C + at] = (v / 2) * S.prior;
      }
    }
  const order = rows.map((_: any, i: any) => i).filter((i: any) => !rows[i].extra),
    off = new Float64Array(C),
    which = new Int32Array(C);
  let seed = S.seed;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < S.rounds; round++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(chance() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const row of order) {
      const { v, y, own, kind } = rows[row];
      spread(v);
      let n = 0;
      for (let c = 0; c < C; c++) {
        const e = (p[c] - y[c]) * (kind ? S.kindWeight : own ? S.ownWeight : 1);
        if (Math.abs(e) < S.skip) continue;
        GB[c] += e * e;
        B[c] -= (0.1 * e) / Math.sqrt(GB[c]);
        off[n] = e;
        which[n++] = c;
      }
      for (let k = 0; k < v.ids.length; k++) {
        const base = v.ids[k] * C,
          value = v.values[k];
        for (let j = 0; j < n; j++) {
          const i = base + which[j],
            g = off[j] * value + S.decay * W[i];
          G[i] += g * g;
          W[i] -= (0.5 * g) / Math.sqrt(G[i]);
        }
      }
    }
  }

  // Kinds of question inside a topic ("use_site.close"): the example that is most alike says which one.
  const kinds: any = rows
    .filter((r: any) => r.kind)
    .map((r: any) => ({
      kind: r.kind,
      v: new Map(r.v.ids.map((id: any, k: any) => [id, r.v.values[k]])),
    }));
  function nearest(f: any) {
    const v = vector(f),
      best = new Map();
    for (const r of kinds) {
      let sum = 0;
      for (let k = 0; k < v.ids.length; k++) {
        const o = r.v.get(v.ids[k]);
        if (o) sum += o * v.values[k];
      }
      if (sum > (best.get(r.kind) || 0)) best.set(r.kind, sum);
    }
    return [...best]
      .sort((a: any, b: any) => b[1] - a[1])
      .map(([kind, score]: any) => ({ kind, score }));
  }
  const complaint = (x: any) => !(x.kind.split(".")[0] in data.topics);

  // ---- Reading one message
  const has = (m: any, group: any) => m.groups.has(group);
  const every = (words: any, ...groups: any) =>
    words.every((w: any) => groups.some((g: any) => inGroup(w, g)));
  // "not the resume, his projects", "projeler değil": the words that say what is not meant, as places in the list.
  function notMeant(words: any) {
    const cut = new Set();
    for (let s = 0, e; s < words.length; s = e) {
      for (e = s + 1; e < words.length && !words[e].gap; ) e++;
      const i = words.findIndex((w: any, k: any) => k >= s && k < e && inGroup(w, "~not"));
      if (i < 0) continue;
      let from = s;
      while (from < i && inGroup(words[from], "~lead")) from++;
      const after = words[i].word === data.notAfter,
        mean = words.slice(s, e).some((w: any) => inGroup(w, "~mean"));
      let part = null;
      if (after) {
        if (i > from && !/^m[iu]/.test((words[i + 1] || {}).word || "")) part = [from, i + 1];
      } else if (mean) part = [from, e];
      else if (i + 1 < e && (from === i || inGroup(words[i + 1], "~not_next"))) part = [i, e];
      if (!part) continue;
      const said = words.slice(...part).filter((w: any) => !inGroup(w, "~not")),
        first = said[after ? said.length - 1 : 0];
      if (!said.length || inGroup(first, "~soft")) continue;
      const best = pick(features(nameWords(said, findThings(said, false))));
      if (
        every(said, "it", "~mean") ||
        findThings(said, false).length ||
        said.some((w: any) => inGroup(w, persons.you) || inGroup(w, persons.he)) ||
        (best.score >= 0.5 && !data.light.includes(best.topic))
      )
        for (let k = part[0]; k < part[1]; k++) cut.add(k);
    }
    return cut;
  }
  function pick(f: any) {
    spread(vector(f));
    let c = 0;
    for (let i = 1; i < C; i++) if (p[i] > p[c]) c = i;
    return { topic: classes[c], score: p[c] };
  }
  // What "not X" names: its likely topics. "Not what Alper can do" is no question about Clippy.
  function declined(words: any) {
    const bias = new Float64Array(C);
    if (words.some(isHe) && persons.self in at) bias[at[persons.self]] = -S.not;
    spread(vector(features(nameWords(words, findThings(words, true)))), bias);
    const best = Math.max(...topics.map((t: any) => p[at[t]]));
    return topics.filter((t: any) => p[at[t]] >= S.notAt || p[at[t]] === best);
  }
  function read(text: any, asked?: any) {
    // His own address is no secret of the visitor's.
    if (data.address) text = text.replaceAll(data.address, " email ");
    text = spell(String(text).slice(0, 500));
    const form = readForms(text, numbers, data.sums),
      typos = [];
    let words = split(form.clean)
        .slice(0, 60)
        .map((w: any) => ({ ...w, word: bend(w.word) })),
      stretched = false;
    const inName = (things: any, i: any) => things.some((t: any) => i >= t.from && i < t.to);
    let things = findThings(words, true, asked);
    typos.push(
      ...things
        .filter((t: any) => t.off)
        .map((t: any) => ({ from: t.typed, to: Object.values(data.things[t.id].title)[0] })),
    );
    words.forEach((w: any, i: any) => {
      if (inName(things, i)) return;
      const s = squeeze(w.word),
        c = correct(s);
      if (s !== w.word) stretched = true;
      if (c !== w.word) {
        typos.push({ from: w.raw, to: c });
        w.word = c;
      }
    });
    const extra = form.forms.numbers ? ["x:numbers"] : [],
      all = nameWords(words, things),
      whole = features(all, extra);
    const cut = notMeant(words),
      not = words.filter((_: any, i: any) => cut.has(i));
    if (cut.size) {
      words = words.filter((_: any, i: any) => !cut.has(i));
      things = findThings(words, true, asked);
    }
    const named = nameWords(words, things),
      f = cut.size ? features(named, extra) : whole;
    // "cool, but what are you": the first words only lead up to the question.
    let from = 0;
    while (
      named.length - from > 2 &&
      inGroup(named[from], "~lead") &&
      (named.length - from > 3 || named[from + 1].gap)
    )
      from++;
    const view = named.slice(from),
      sentences: any[] = [];
    for (const w of view) {
      if (!sentences.length || w.ends) sentences.push([]);
      sentences[sentences.length - 1].push(w);
    }
    const groups = new Set(
      [...f.keys()].filter((k: any) => k.startsWith("g:")).map((k: any) => k.slice(2)),
    );
    return {
      ...form,
      words: named,
      all,
      whole,
      view: { words: view, f: from ? features(view, extra) : f },
      parts:
        sentences.length > 1
          ? sentences
              .filter((s: any) => s.length > 1)
              .map((s: any) => ({ words: s, f: features(s) }))
          : [],
      things,
      typos,
      f,
      groups,
      not: not.length ? features(nameWords(not, findThings(not, true))) : null,
      notWords: not,
      declined: not.length ? declined(not) : [],
      loud:
        stretched ||
        /!/.test(text) ||
        (words.length > 0 && words.length < 3 && words.every((w: any) => w.loud)),
    };
  }

  // ---- Which topic
  // past: what was answered, chosen or declined (done) and what was offered (shown) in the last three exchanges.
  // heard: what the last real question may have been about, for a pressed suggestion or after "no". asks: questions back in a row.
  const EMPTY = {
    topic: null,
    thing: null,
    things: [],
    scene: null,
    fork: null,
    line: null,
    asked: [],
    offer: null,
    inRow: {},
    said: {},
    amounts: [],
    misses: 0,
    waiting: null,
    told: [],
    tech: false,
    kind: null,
    heard: null,
    past: [],
    asks: 0,
    // typed: the last message. last: the last line. followed: the line he has explained. list: what he offered, in its order. act: what he opened or offered. had: whether his last answer had buttons.
    typed: null,
    last: null,
    followed: null,
    list: [],
    age: 0,
    act: null,
    had: false,
    switched: false,
    // n: how often he has answered. bad: his last answer was no answer. joke: where a joke he is being told stands. ask: he asked something himself.
    n: 0,
    bad: false,
    joke: null,
    ask: false,
  };
  const talks = (t: any) => ({ ...EMPTY, ...(t || {}) });
  const pointsBack = (m: any) => has(m, "it") || has(m, "and");
  const isYou = (w: any) => inGroup(w, persons.you) || (!!endings && endings.test(w.word)),
    isHe = (w: any) => inGroup(w, persons.he);
  function judge(m: any, talk: any, { words, f }: any = m.view) {
    const bias = new Float64Array(C),
      self = at[persons.self];
    let context = null;
    if (
      talk.topic &&
      !m.things.length &&
      m.words.length &&
      m.words.length <= 5 &&
      (pointsBack(m) || m.words.length <= 3)
    ) {
      bias[at[talk.topic]] += S.context * (pointsBack(m) ? 1 : 0.6);
      context = talk.topic;
    }
    // "you" speaks for a question about himself, "he" against it. The topic's own words weigh more.
    const you = words.filter(isYou),
      he = words.some(isHe);
    if (self !== undefined) {
      if (you.length && !he) bias[self] += S.you;
      if (you.some((w: any) => w.loud)) bias[self] += S.loud;
      if (he && !you.length) bias[self] -= S.he;
    }
    if (m.not) {
      spread(vector(m.not));
      for (let c = 0; c < C; c++) bias[c] -= S.not * p[c];
      if (self !== undefined && m.notWords.some(isHe) && !he) bias[self] += S.loud;
      if (self !== undefined && m.notWords.some(isYou) && !you.length) bias[self] -= S.not;
    }
    const v = vector(f),
      scores = Array.from(spread(v, bias));
    const list = topics
      .map((t: any) => ({ topic: t, score: scores[at[t]] }))
      .sort((a: any, b: any) => b.score - a.score);
    // What each word said for the best topic.
    const best = at[list[0].topic],
      speaks = words.map((w: any) => ({
        word: w.raw,
        known: false,
        weight: 0,
        groups: groupsFor(w.word),
      }));
    for (const [k, { from }] of f) {
      const i = index.get(k);
      if (i === undefined || from < 0) continue;
      if (/^[wsgx]:/.test(k)) speaks[from].known = true;
      speaks[from].weight += W[i * C + best] * v.values[v.ids.indexOf(i)];
    }
    // How much of the message he knows, and how much of the decision hangs on one word.
    const rarity = (w: any) => {
      const i = index.get("w:" + w.word);
      return i === undefined ? unseen : rare[i];
    };
    let all = 0,
      met = 0,
      plus = 0,
      most = 0;
    words.forEach((w: any, i: any) => {
      const r = rarity(w);
      all += r;
      if (speaks[i].known) met += r;
      const x = Math.max(0, speaks[i].weight);
      plus += x;
      if (x > most) most = x;
    });
    // "what can he do" is much like "what can you do", but no question about himself.
    const near: any = nearest(f).filter(
      (x: any) =>
        !complaint(x) &&
        !(he && !you.length && x.score < 0.95 && x.kind.startsWith(persons.self + ".")),
    );
    return {
      list,
      none: scores[at[NONE]],
      speaks,
      context,
      met: all ? met / all : 0,
      hangs: plus ? most / plus : 0,
      near,
      wrong: nearest(m.whole).find(complaint) || null,
      n: words.length,
    };
  }

  // ---- Scenes
  const scenes = data.scenes;
  // The page gets the versions of a scene from the second part later. Whoever asks for them too early waits.
  for (const s of Object.values<any>(scenes))
    if (!s.forks)
      Object.defineProperty(s, "forks", {
        configurable: true,
        get() {
          throw LATER;
        },
      });
  const T = (lang: any, key: any) =>
    key.split(".").reduce((o: any, k: any) => (o == null ? o : o[k]), data.texts[lang]);
  const inLang = (x: any, lang: any) =>
    x == null ? null : typeof x === "object" ? (x[lang] ?? null) : String(x);
  const title = (id: any, lang: any) => inLang(data.things[id].title, lang);
  const byTopic: any = {},
    special: any[] = [];
  for (const [id, s] of Object.entries<any>(scenes)) {
    if (s.when.topic) byTopic[s.when.topic] ??= id;
    if (s.when.form || s.when.groups || s.when.thing) special.push(id);
  }
  special.sort((a: any, b: any) => (scenes[b].rank || 0) - (scenes[a].rank || 0));
  const list = (x: any) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);
  const between = (n: any, range: any) =>
    n >= list(range)[0] && n <= (Array.isArray(range) ? range[1] : range);
  function findSpecial(m: any) {
    return special.find((id: any) => {
      const { form, thing, groups, any, not, words } = scenes[id].when;
      if (not && not.some((g: any) => has(m, g))) return false;
      if (thing && !m.things.some((t: any) => t.kind === thing)) return false;
      if (form && !list(form).some((x: any) => m.forms[x])) return false;
      if (groups && !groups.every((g: any) => has(m, g))) return false;
      if (any && !any.some((g: any) => m.forms[g] || has(m, g))) return false;
      return !words || m.words.length <= words;
    });
  }
  const CONDITIONS: Record<string, any> = {
    group: (v: any, c: any) => list(v).some((g: any) => has(c.m, g)),
    thing: (v: any, c: any) =>
      !!c.thing &&
      list(v).some(
        (x: any) =>
          x === c.thing ||
          x === data.things[c.thing].kind ||
          (x === "repo" && !!data.things[c.thing].repo),
      ),
    times: (v: any, c: any) => between(c.times, v),
    misses: (v: any, c: any) => between(c.misses, v),
    alone: (v: any, c: any) => c.m.alone === v,
    window: (v: any, c: any) => list(v).includes(c.window || "none"),
    form: (v: any, c: any) => list(v).some((x: any) => c.m.forms[x]),
    kind: (v: any, c: any, slot: any) => v === (c.kind === slot),
    once: (v: any, c: any, slot: any) => v === !c.talk.said[slot],
    had: (v: any, c: any) => v === c.talk.had,
    asked: (v: any, c: any) => (c.asked || []).length >= v,
    // One name of the kind that can come several at a time: by id or by its level. Several: which levels.
    tech: (v: any, c: any) =>
      c.techs.length === 1 &&
      list(v).some((x: any) => x === c.techs[0].id || x === levelOf(c.techs[0].id)),
    levels: (v: any, c: any) =>
      c.techs.length > 1 &&
      v ===
        ["known", "ai", "unseen"]
          .filter((x: any) => c.techs.some((t: any) => broad(t.id) === x))
          .join(" "),
    waiting: (v: any, c: any) => !!c.talk.waiting && c.talk.waiting.key === v,
    told: (v: any, c: any) => c.talk.told.includes(v),
    earlier: (v: any, c: any) => v === (c.talk.amounts.length > 0 && !!c.m.amount),
    about: (v: any, c: any) => (v === "order" ? !!c.order : c.about === v && !c.order),
    opens: (v: any, c: any) => v === !!c.opens,
    only: () => false, // reached through "next"
  };
  const levelOf = (id: any) => data.things[id].level,
    broad = (id: any) => (data.levels || {})[levelOf(id)];
  const forkFits = (cond: any, c: any, slot: any): any => {
    const { or, ...all } = cond || {};
    return (
      Object.entries<any>(all).every(([k, v]: any) => CONDITIONS[k](v, c, slot)) ||
      (!!or && forkFits(or, c, slot))
    );
  };

  // Values a line may use. One that does not exist or makes no sense is null, and the line does not qualify.
  const cents = (n: any) => Math.round(n * 100) / 100;
  const CHANGED: Record<string, any> = {
    "": (n: any) => n,
    double_: (n: any) => (n > 50000 ? null : n * 2),
    triple_: (n: any) => (n > 10000 ? null : n * 3),
    half_: (n: any) => (n < 2 ? null : cents(n / 2)),
    interest_: (n: any) => (n < 1 || n > 100000 ? null : cents(n * 1.07)),
    earlier_: (n: any, before: any) => (before && before !== n ? before : null),
    difference_: (n: any, before: any) =>
      before && before !== n ? cents(Math.abs(before - n)) : null,
  };
  const amountOf = (c: any) => c.m.amount || c.talk.amounts[c.talk.amounts.length - 1];
  function value(name: any, c: any) {
    const m = name.match(/^(double_|triple_|half_|interest_|earlier_|difference_|)(amount|money)$/);
    if (m) {
      const a = amountOf(c);
      if (!a) return null;
      const before = c.talk.amounts[c.talk.amounts.length - (c.m.amount ? 1 : 2)];
      const n = CHANGED[m[1]](
        a.value,
        before && before.currency === a.currency ? before.value : null,
      );
      if (n === null) return null;
      const digits = Number.isInteger(n) ? 0 : 2;
      if (m[2] === "amount")
        return a.currency === "EUR"
          ? numberFormatter(c.lang, {
              minimumFractionDigits: digits,
              maximumFractionDigits: digits,
            }).format(n)
          : null;
      return numberFormatter(c.lang, {
        style: "currency",
        currency: a.currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(n);
    }
    if (name === "result" || name === "problem") {
      const sum = c.m.sum;
      if (!sum || sum.zero) return null;
      const number = (n: any) => {
        const s = numberFormatter(c.lang, { maximumFractionDigits: 4 }).format(n);
        return (Math.abs(n - Number(n.toFixed(4))) > 1e-9 ? "≈ " : "") + s;
      };
      return name === "result"
        ? number(sum.value)
        : sum.parts
            .map(
              (x: any) =>
                (({ "+": "+", "-": "−", "*": "×", "/": "÷" }) as Record<string, string>)[x] ||
                number(x),
            )
            .join(" ");
    }
    if (name === "typed") return c.talk.typed || null;
    if (name === "pick") return c.pick || null;
    if (name === "span" || name === "name" || name === "said")
      return (c.taken && c.taken[name]) || null;
    if (name === "hello") return c.tongue && c.tongue.hello ? data.hello[c.tongue.id].say : null;
    if (name === "tongue")
      return c.tongue
        ? new Intl.DisplayNames([c.lang], { type: "language" }).of(c.tongue.id)
        : null;
    if (name === "thing") return c.thing ? title(c.thing, c.lang) : null;
    if (name.startsWith("thing_"))
      return c.thing ? inLang(data.things[c.thing][name.slice(6)], c.lang) : null;
    if (name === "times") return String(c.times);
    if (name === "language") return c.techs && c.techs.length ? title(c.techs[0].id, c.lang) : null;
    if (/^(known|ai|unseen)$/.test(name)) {
      const all = (c.techs || [])
        .filter((t: any) => broad(t.id) === name)
        .map((t: any) => title(t.id, c.lang));
      return all.length ? new Intl.ListFormat(c.lang).format(all) : null;
    }
    return inLang(data.facts[name], c.lang);
  }
  function fill(text: any, c: any) {
    if (text === undefined) return null;
    let ok = true;
    const out = text.replace(/\{(\w+)\}/g, (_: any, name: any) => {
      const v = value(name, c);
      if (v === null) ok = false;
      return v;
    });
    return ok ? out : null;
  }
  // "line" of this fork, "fork.line" of this scene, or "scene.fork.line" of another one.
  const lineKey = (scene: any, fork: any, id: any) => {
    const n = id.split(".").length;
    return n === 3 ? id : n === 2 ? scene + "." + id : scene + "." + fork + "." + id;
  };
  // The second part of a language is loaded after the first. Whoever asks for a line from it too early waits.
  const here = (sceneId: any, lang: any) => {
    if (scenes[sceneId].part === 2 && !data.texts[lang].follow) throw LATER;
  };
  function say(sceneId: any, forkId: any, c: any) {
    here(sceneId, c.lang);
    const a = amountOf(c),
      fits = [],
      f = scenes[sceneId].forks[forkId];
    let there = false;
    for (const x of list(f.say)) {
      const l = typeof x === "string" ? { id: x } : x,
        key = lineKey(sceneId, forkId, l.id);
      if (l.min !== undefined && !(a && a.value >= l.min)) continue;
      if (l.max !== undefined && !(a && a.value <= l.max)) continue;
      if (l.if && !forkFits(l.if, c, sceneId + "." + forkId)) continue;
      const text = fill(T(c.lang, "scenes." + key), c);
      if (text === null) continue;
      there = true;
      if (comesNow(l.comes || f.comes || scenes[sceneId].comes, c.talk))
        fits.push({
          ...l,
          key,
          text,
          id: T(c.lang, "scenes." + key).includes("{") ? key + "#" + mark(text) : key,
        });
    }
    if (!there) return null;
    // No line twice in a talk. When all are used he answers plainly, without a joke.
    const slot = sceneId + "." + forkId,
      said = c.talk.said[slot] || [],
      used = new Set(Object.values(c.talk.said).flat()),
      fresh = fits.filter((l: any) => !used.has(l.id));
    if (!fresh.length) {
      const plain = data.texts[c.lang].plain;
      if (!plain) throw LATER;
      for (const k of [slot, sceneId, "*"]) {
        const texts = list(plain[k])
            .map((t: any) => fill(t, c))
            .filter((t: any) => t !== null),
          n = said.filter((x: any) => x.startsWith("plain.")).length;
        if (texts.length)
          return {
            line: { key: "plain." + k, text: texts[n % texts.length], plain: true },
            said: { ...c.talk.said, [slot]: [...said, "plain." + k] },
          };
      }
    }
    let at = c.random() * fresh.reduce((n: any, l: any) => n + (l.weight || 1), 0);
    const line = fresh.find((l: any) => (at -= l.weight || 1) < 0) || fresh[fresh.length - 1];
    return { line, said: { ...c.talk.said, [slot]: [...said, line.id] } };
  }
  const mark = (text: any) => {
    let n = 0;
    for (const c of text) n = (n * 31 + c.codePointAt(0)) | 0;
    return (n >>> 0).toString(36);
  };
  // When a line may come: "first" (his first answer of a talk), "middle", "miss" (right after he had no answer), "always".
  const stagesOf = (talk: any) => (talk.n ? ["middle", ...(talk.bad ? ["miss"] : [])] : ["first"]);
  const comesNow = (comes: any = "always", talk: any) =>
    comes === "always" || stagesOf(talk).some((s: any) => comes.split(" ").includes(s));

  // ---- Phrases
  const forms2 = (w: any) => [w.word, normalise(w.raw)];
  const inSet = (set: any, w: any) => forms2(w).some((x: any) => set.has(x));
  const fitsToken = (alts: any, w: any) =>
    forms2(w).some((x: any) =>
      alts.some(
        (a: any) => x === a.w || (a.star && x.startsWith(a.w)) || (a.w === "i" && SELF.includes(x)),
      ),
    );
  // How well a message is this phrase: the number of its words, or 0.
  function phrase(p: any, tokens: any, words: any) {
    let k = 0,
      rest = 0,
      plain = 0;
    for (let i = 0; i < words.length; i++) {
      if (k < tokens.length && fitsToken(tokens[k], words[i])) {
        if (inSet(p.fill, words[i])) plain++;
        k++;
        continue;
      }
      if (
        !inSet(p.fill, words[i]) &&
        !(k === 0 && (inGroup(words[i], "~lead") || inGroup(words[i], "~mean")))
      )
        return 0;
      if (k || !inGroup(words[i], "~lead")) rest++;
    }
    // Made of filling words only, it has to be the whole message.
    return k < tokens.length ||
      (plain === tokens.length && rest) ||
      (tokens.length === 1 && rest > 7)
      ? 0
      : tokens.length;
  }
  function bestPhrase(p: any, words: any, wanted: any) {
    let best = null,
      most = 0;
    for (const { key, tokens } of p.table)
      if (wanted(key) && tokens.length > most) {
        const n = phrase(p, tokens, words);
        if (n) {
          most = n;
          best = key;
        }
      }
    return best && { key: best, n: most };
  }
  const lastSentence = (words: any) => {
    let from = 0;
    words.forEach((w: any, i: any) => {
      if (w.ends) from = i;
    });
    return words.slice(from);
  };
  // "why bent?" after "a bit bent": the words come from his own last line.
  function echoes(p: any, words: any, line: any) {
    if (!line || words.length > 6 || !words.some((w: any) => inSet(p.asks, w))) return false;
    const his = split(line)
        .map((w: any) => w.word)
        .filter((w: any) => w.length > 3),
      rest = words.filter((w: any) => !inSet(p.asks, w) && !inSet(p.fill, w));
    return (
      rest.length > 0 &&
      rest.every((w: any) =>
        forms2(w).some(
          (x: any) =>
            x.length > 3 &&
            his.some((h: any) => {
              const n = Math.max(4, Math.min(x.length, h.length) - 1);
              return x.slice(0, n) === h.slice(0, n);
            }),
        ),
      )
    );
  }
  // "open the terminal then", "terminali aç": a command with a known thing in it and nothing else.
  function command(p: any, m: any) {
    const words = m.all;
    if (!words.length || words.length > 10 || words.some((w: any) => inSet(p.never, w)))
      return null;
    const verb = words.findIndex((w: any) => inSet(p.verbs, w)),
      bare =
        verb < 0 &&
        /^(auf|in)$/.test(words[0].word) &&
        (words.length === 2 || (words.length === 3 && /^(please|bitte)$/.test(words[2].word)));
    if (verb < 0 && !bare) return null;
    const named = m.things.filter((t: any) => ["window", "project", "post"].includes(t.kind)),
      inName = new Set(named.flatMap((t: any) => split(spell(t.typed)).map((w: any) => w.word)));
    const rest = words.filter(
      (w: any) =>
        w.word[0] !== "@" &&
        !inSet(p.verbs, w) &&
        !inSet(p.fill, w) &&
        !(inName.size && forms2(w).some((x: any) => inName.has(x))) &&
        !inGroup(w, "~lead"),
    );
    const over = rest.filter((w: any) => !inSet(p.around, w));
    if (named.length === 1 && !over.length && !bare && m.things.length === 1)
      return { thing: named[0].id };
    if (m.things.length) return null;
    const id = (list: any) =>
        list.length
          ? (p.targets.find(([, names]: any) =>
              forms2Of(list).some((x: any) => names.includes(x)),
            ) || [])[0]
          : null,
      hit = id(over) || id(rest);
    if (!hit || (bare && !data.targets[hit].language)) return null;
    return { target: hit };
  }
  const forms2Of = (list: any) => [
    list.map((w: any) => w.word).join(" "),
    list.map((w: any) => normalise(w.raw)).join(" "),
  ];
  // "cats or dogs?" with things he knows nothing about: always the shorter word.
  function either(p: any, m: any, j: any) {
    const words = lastSentence(m.all),
      seps = words.flatMap((w: any, i: any) => (i && inSet(p.either, w) ? [i] : [])),
      at = seps[0] ?? -1,
      soft = data.plainGroups;
    // "çay mı kahve mi" needs both, "var mı" is an ordinary question.
    if (seps.length < 2 && /^m[iu]$/.test((words[at] || {}).word)) return null;
    if (
      words.some(
        (w: any) =>
          inGroup(w, "~has") ||
          inGroup(w, "clippy") ||
          groupsFor(w.word).some(
            (g: any) =>
              g[0] !== "~" &&
              !["yes", "no", "it", "and", "you", "other"].includes(g) &&
              !soft.includes(g),
          ),
      )
    )
      return null;
    if (
      at < 0 ||
      words.length > 9 ||
      m.things.length ||
      words.some((w: any) => inGroup(w, persons.he))
    )
      return null;
    if (!data.light.includes(j.list[0].topic) && j.list[0].score >= S.either && j.met >= S.met)
      return null;
    const keep = (list: any) => list.filter((w: any) => !inSet(p.fill, w) && !inSet(p.either, w)),
      a = keep(words.slice(0, at)),
      b = keep(words.slice(at + 1));
    if (
      !a.length ||
      !b.length ||
      a.length > 2 ||
      b.length > 2 ||
      [...a, ...b].some((w: any) => /^\d/.test(w.word) || gibberish(w.word))
    )
      return null;
    const [x, y] = [a, b].map((l: any) => l.map((w: any) => w.raw).join(" ")),
      pick = y.length < x.length ? y : x;
    return pick.length > 24 || pick.includes("*") ? null : pick[0].toUpperCase() + pick.slice(1);
  }
  // "the second one", "ikincisi", "2": from the list he showed last.
  function nth(p: any, m: any, list: any) {
    if (!list.length || !m.all.length || m.all.length > 6) return null;
    const rest = m.all.filter(
      (w: any) => !inSet(p.fill, w) && !inSet(p.nthFill, w) && !inGroup(w, "~lead"),
    );
    if (rest.length !== 1) return null;
    const w = forms2(rest[0]),
      hit =
        /^[1-9]$/.test(w[0]) && m.all.length <= 3
          ? w[0]
          : (p.nth.find(([, set]: any) => w.some((x: any) => set.has(x))) || [])[0];
    return !hit ? null : hit === "last" ? list[list.length - 1] : list[hit - 1] || null;
  }
  // What he says when somebody asks back about a line: the text for that line, for its version or for its scene.
  function explained(talk: any, lang: any) {
    const all = data.texts[lang].follow,
      parts = talk.last.key.split(".");
    return (
      [
        parts.join("."),
        parts.slice(0, 2).join("."),
        talk.last.scene + "." + talk.last.fork,
        parts[0],
        talk.last.scene,
      ]
        .map((k: any) => [k, all[k]])
        .find(([, t]: any) => t) || null
    );
  }
  function followUp(how: any, c: any, why: any, now: any) {
    const { talk, lang } = c,
      { scene, fork, thing } = talk.last,
      lines = list(scenes[scene].forks[fork].say).length,
      told = (talk.said[scene + "." + fork] || []).length;
    why.because = "follow";
    why.context = "reply";
    here("follow", lang);
    const again = talk.followed === talk.last.key;
    // "tell me more" about a subject: his next line about it. About himself: what is behind the line.
    if (
      how === "more" &&
      told < lines &&
      (scenes[scene].forks[fork].list || !data.own.includes(scene)) &&
      !data.stuck.includes(scene)
    ) {
      c.thing = thing;
      return settle(
        { kind: "sure", topic: talk.last.topic, scene, fork, asked: [], act: null },
        c,
        why,
        now,
      );
    }
    const at: any = explained(talk, lang),
      text = at && fill(at[1], { ...c, thing }),
      extra =
        how === "really"
          ? say("follow", "really", c)
          : again || !text
            ? say("follow", "again", c)
            : null;
    const said = extra ? extra.said : talk.said,
      key = extra && (again || !text) ? extra.line.key : "follow." + at[0];
    const reply = {
      text: !extra
        ? text
        : how === "really" && !again && text
          ? extra.line.text + " " + text
          : extra.line.text,
      key,
      tail: null,
      first: null,
      then: null,
      action: null,
      effect: null,
      scene: "follow",
      fork: at ? at[0] : "again",
      suggestions: [],
      buttons: [],
      note: null,
      gesture: "Explain",
    };
    const topic = talk.last.topic || data.light[0];
    return {
      reply,
      result: {
        kind: "sure",
        topic,
        thing: thing || null,
        suggestions: [],
        scene: "follow",
        fork: reply.fork,
        why,
      },
      talk: {
        ...talk,
        said,
        followed: talk.last.key,
        n: talk.n + 1,
        bad: false,
        joke: null,
        ask: false,
        offer: null,
        waiting: null,
        misses: 0,
        asks: 0,
        had: false,
        kind: "sure",
      },
    };
  }

  // ---- What kind of message
  const bagAt = (bag: any, ws: any, i: any) => {
    const many = bag.many.find((l: any) =>
      l.every((x: any, k: any) => ws[i + k] && forms2(ws[i + k]).includes(x)),
    );
    return many ? many.length : ws[i] && inSet(bag.one, ws[i]) ? 1 : 0;
  };
  const inBag = (bag: any, ws: any) => ws.some((_: any, i: any) => bagAt(bag, ws, i));
  const TR_ASKS = /..(?:m[iu]s[iu]n|m[iu]y[iu][mz]|m[iu]y?d[iu]r?|m[iu])$/,
    TR_SAYS =
      /..(?:yorum|yorsun|yoruz|yordum?|[dt][iu]m|[dt][iu]k|(?<!ken|k[oe]|sim|ha[iy]?|a|s[ae])[dt][iu]|r[iu]m|c[ae]g[iu]m|(?<!gec)m[iu]s(?:[iu]m)?|iyor|uyor|iyo)$/;
  // ask, order, want: he answers. name: a word or two without a verb ("cv please"). say: somebody tells him something. react: "ok", "haha", "thanks".
  function kindOfPart(h: any, lang: any, ws: any) {
    const q = ws[ws.length - 1].mark === "?",
      part = { kind: "say", words: ws, core: ws, q, asked: false };
    let s = 0;
    for (let n; s < ws.length && (n = bagAt(h.small, ws, s)); ) s += n;
    const core = ws.slice(s);
    if (!core.length) return { ...part, kind: "react" };
    part.core = core;
    const told = core.findIndex((w: any) => inSet(h.asked.one, w)),
      inner =
        told < 0 ? -1 : core.findIndex((w: any, i: any) => i > told && inSet(h.inside.one, w));
    // "cold today, isn't it?" tells him something, if he has an ear for it.
    const tag =
      q && core.findIndex((_: any, i: any) => i > 1 && i + bagAt(h.tag, core, i) === core.length);
    if (tag > 0 && cueOf(h, core.slice(0, tag), true))
      return { ...part, core: core.slice(0, tag), q: false };
    if (told >= 0 && (inner > 0 || q))
      return { ...part, kind: "ask", asked: true, core: inner > 0 ? core.slice(inner) : core };
    if (q) return { ...part, kind: "ask" };
    if (inBag(h.how, core)) return part;
    // "schläfst du auch mal": the verb first.
    if (
      lang === "de" &&
      core.length > 1 &&
      !inSet(h.say.one, core[0]) &&
      /^(?:du|er|sie|es|das|ihr|man|ich|wir)$/.test(core[1].word) &&
      /(?:t|st)$/.test(core[0].word)
    )
      return { ...part, kind: "ask" };
    // "ist grad so ruhig hier" leaves out its "es", it asks nothing.
    if (core.length > 2 && inSet(h.bare.one, core[0]) && inSet(h.soft.one, core[1])) return part;
    if (inBag(h.owed, ws)) return { ...part, kind: "ask", asked: true };
    if (lang !== "tr" && core.length > 2 && bagAt(h.prep, core, 0) && bagAt(h.inside, core, 1))
      return { ...part, kind: "ask" };
    if (
      lang === "tr"
        ? inBag(h.ask, core) || core.some((w: any) => w.word.length > 5 && TR_ASKS.test(w.word))
        : bagAt(h.ask, core, 0)
    )
      return { ...part, kind: "ask" };
    if (
      lang === "tr"
        ? inBag(h.orders, core) || core.some((w: any) => /..s[ae]n[ae]$/.test(w.word))
        : bagAt(h.orders, core, 0)
    )
      return { ...part, kind: "order" };
    if (inBag(h.want, core)) return { ...part, kind: "want" };
    if (
      core.length <= 6 &&
      !inBag(h.say, core) &&
      !(lang === "tr" && core.some((w: any) => TR_SAYS.test(w.word)))
    )
      return { ...part, kind: "name" };
    return part;
  }
  // Sentences, and what stands behind "but" or after a comma if it asks something of its own.
  function partsOf(h: any, lang: any, words: any) {
    const cuts = [0];
    words.forEach((w: any, i: any) => {
      if (!i) return;
      const small = words
        .slice(cuts[cuts.length - 1], i)
        .every((x: any, k: any, all: any) => bagAt(h.small, all, k) || LAUGH_WORD.test(x.raw));
      if (
        w.ends ||
        (inSet(h.but.one, w) && i < words.length - 1) ||
        (w.gap &&
          !small &&
          lang !== "tr" &&
          (bagAt(h.ask, words, i) || bagAt(h.orders, words, i))) ||
        (small && LAUGH_WORD.test(words[i - 1].raw))
      )
        cuts.push(i);
    });
    return cuts
      .map((from: any, i: any) => kindOfPart(h, lang, words.slice(from, cuts[i + 1])))
      .filter((p: any) => p.words.length);
  }
  // The cue that fits best: every one of its words is there, in any order. talks: cues for what is told, not asked.
  const TALKS = ["listen", "joke"];
  function cueOf(h: any, words: any, talks: any, jokes: any = true): any {
    let best = null;
    const small = words.filter((w: any) => !inSet(h.small.one, w) && !h.light.has(w.word)).length;
    const at = (alt: any, i: any) =>
      alt.words.every(
        (x: any, k: any) =>
          words[i + k] &&
          forms2(words[i + k]).some(
            (y: any) => y === x || (alt.star && k === alt.words.length - 1 && y.startsWith(x)),
          ),
      );
    for (const { key, ways } of h.cues) {
      if (TALKS.includes(key.split(".")[0]) !== talks || (!jokes && key.startsWith("joke.")))
        continue;
      for (const terms of ways) {
        let n = 0;
        const used = new Set(),
          ok = terms.every((t: any) => {
            if (t.not) return !t.alts.some((a: any) => words.some((_: any, i: any) => at(a, i)));
            for (const a of t.alts)
              for (let i = 0; i < (t.first ? 1 : words.length); i++)
                if (!used.has(i) && at(a, i)) {
                  a.words.forEach((_: any, k: any) => used.add(i + k));
                  n += 1 + 0.5 * (a.words.length - 1);
                  return true;
                }
            return false;
          });
        if (ok && (used.size > 1 || small <= 5) && (!best || n > best.n))
          best = { key, n: key === "listen.sad" ? n + 1 : n, way: ways.indexOf(terms) };
      }
    }
    return best;
  }
  const toneOf = (h: any, ws: any) => {
    const laugh = ws.some((w: any) => LAUGH_WORD.test(w.raw) && !/^h[aeiu]$/i.test(w.raw));
    if (laugh) return "laugh";
    for (const t of ["sorry", "thanks", "sad", "praise", "hello", "no"])
      if (inBag(h["lead_" + t], ws)) return t;
    return null;
  };
  // Words of the visitor's that he may take up. Only forms that stay grammatical: "thirty years", "my name is Ada".
  function takenFrom(h: any, words: any) {
    const raw = words.map((w: any) => w.raw),
      out: any = {},
      big = (s: any) => s[0].toUpperCase() + s.slice(1);
    const i = words.findIndex(
      (w: any, k: any) =>
        words[k + 1] &&
        (/^\d{1,3}$/.test(w.word) ||
          (w.word in numbers && !["one", "ein", "bir", "on"].includes(w.word))) &&
        inSet(h.spans.one, words[k + 1]),
    );
    if (i >= 0) out.span = big(raw[i] + " " + raw[i + 1].toLowerCase());
    const n = words.findIndex((_: any, k: any) => bagAt(h.named, words, k)),
      after = n >= 0 && words[n + bagAt(h.named, words, n)];
    if (after && after.raw.length > 1 && after.raw.length < 16 && !groupsFor(after.word).length)
      out.name = big(after.raw);
    return out;
  }
  // A joke somebody tells him: go (he said "go on"), who ("knock knock"), wait (he asked "why?" and waits for the end).
  function joking(h: any, talk: any, parts: any, words: any) {
    const knock = inBag(h.knock, words),
      riddle = parts.some((p: any) => p.kind === "ask") || inBag(h.riddle, words),
      told = parts.some((p: any) => p.kind !== "ask" && p.core.length > 1);
    if (knock) return "who";
    if (talk.joke === "who") return words.length > 6 ? "react" : "who2";
    if (talk.joke === "wait") return "react";
    if (parts.every((p: any) => p.kind === "react")) return "go";
    if (riddle && !told) return inBag(h.whys, words) ? "why" : "what";
    return "react";
  }

  // ---- The answer
  const wait = (run: any) => {
    try {
      return run();
    } catch (e) {
      if (e === LATER) return { needs: 2 };
      throw e;
    }
  };
  function answer(text: any, options: any = {}) {
    return wait(() => {
      const r = reading(text, options);
      if (r.talk)
        r.talk = {
          ...r.talk,
          typed:
            redact(text).replace(/[*"]/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || null,
        };
      return r;
    });
  }
  function reading(text: any, options: any): any {
    const { lang = "en", window = null, now = 0, random = Math.random, tongue = null } = options;
    const talk = talks(options.talk),
      m = read(text, talk.tech),
      seen = seenIn(talk);
    let j = judge(m, talk);
    // Several sentences: if all of it together is unclear, the last clear one counts.
    const unclear = (x: any) => x.list[0].score < S.sure || x.met < S.met;
    if (unclear(j))
      for (const part of [...m.parts].reverse()) {
        const x = judge(m, talk, part);
        if (!unclear(x)) {
          j = x;
          break;
        }
      }
    if (unclear(j))
      for (const part of [...m.parts].reverse()) {
        const x = judge(m, talk, part);
        if (x.list[0].score >= S.lean && x.list[0].score > j.list[0].score && x.met >= S.met) {
          j = x;
          break;
        }
      }
    const why: any = {
      words: j.speaks,
      typos: m.typos,
      forms: Object.keys(m.forms),
      things: m.things.map((t: any) => t.id),
      top: j.list.slice(0, 5),
      none: j.none,
      met: j.met,
      hangs: j.hangs,
      near: j.near.slice(0, 3),
      not: m.notWords.map((w: any) => w.raw),
      context: null,
      because: null,
    };
    const few = m.words.length <= 5,
      it = has(m, "it");
    const own = m.things.filter((t: any) => !side.includes(t.kind)),
      techs = m.things.filter(
        (t: any, i: any) =>
          side.includes(t.kind) && m.things.findIndex((x: any) => x.id === t.id) === i,
      );
    const main =
      own.find((t: any) => t.kind === "project") ||
      own.find((t: any) => data.about[t.kind]) ||
      own[0];
    const c: any = {
      m,
      talk,
      techs,
      kind: null,
      lang,
      window,
      random,
      thing: main ? main.id : null,
      times: 1,
      misses: talk.misses + 1,
    };
    const out: any = { kind: null, topic: null, scene: null, fork: null, asked: [], act: null };
    const decide = (kind: any, because: any, more?: any, context?: any) => {
      Object.assign(out, { kind }, more);
      why.because = because;
      if (context) why.context = context;
    };
    const isProject = (t: any) => data.things[t].kind === "project";

    // 1. Recognised by its form or by a fixed combination of words.
    const s = findSpecial(m);
    if (s)
      decide("sure", scenes[s].when.form ? "form" : "combination", {
        scene: s,
        topic: scenes[s].topic || null,
      });

    // 2. A reply to what he said last.
    const last = talk.scene && scenes[talk.scene] && scenes[talk.scene].forks[talk.fork];
    const next = { ...(last && last.next), ...(talk.line && talk.line.next) };
    // A fork that "listens" hears longer replies too ("because you are annoying me"), unless they clearly ask for something else.
    const listens = (last && last.listens) || 5,
      n = m.words.length,
      home = talk.scene && scenes[talk.scene] && scenes[talk.scene].when.topic;
    const elsewhere =
      n > 3 &&
      listens > 5 &&
      j.list[0].score > 0.6 &&
      j.list[0].topic !== home &&
      !data.light.includes(j.list[0].topic);
    const short = (k: any) => k === "yes" || k === "no",
      opens = (k: any) => listens > 5 && n && groupsFor(m.words[0].word).includes(k);
    const key =
      n <= listens &&
      !elsewhere &&
      !m.things.length &&
      Object.keys(next).find(
        (k: any) => m.forms[k] || (has(m, k) && (!short(k) || n <= 3 || opens(k))),
      );
    if (key) {
      const [a, b] = next[key].split("."),
        scene = b ? a : talk.scene;
      decide(
        "sure",
        "reply",
        { scene, fork: b || a, topic: scenes[scene].topic || scenes[scene].when.topic || null },
        "reply",
      );
    }

    // 2a. What kind of message it is. Of several parts the last question or order decides, and what stands before it gets a word at most.
    const p = phrasesOf[lang],
      h = hearOf[lang],
      full = !!data.texts[lang].follow;
    const alone = m.all.filter((w: any) => w.word[0] !== "@");
    let parts: any = h && m.all.length ? partsOf(h, lang, m.all) : [],
      part: any = parts[parts.length - 1] || null,
      inner: any = null;
    const asking = (x: any) => x.kind === "ask" || x.kind === "order",
      nono = !!h && inBag(h.nono, m.all);
    c.about = m.words.some(isHe) ? "him" : m.words.some(isYou) ? "you" : null;
    c.opens = !!h && !nono && inBag(h.opens, m.all) && !inBag(h.whys, m.all);
    c.nono = nono;
    c.lead = options.lead || null;
    c.taken = h ? takenFrom(h, m.all) : {};
    if (!full && !out.kind && data.phrases && m.all.length) {
      // Only the plainest questions are answered before the rest of him is there.
      const near = j.near[0],
        top = j.list[0];
      if (has(m, "hello") && m.all.length <= 2 && !talk.n)
        decide("sure", "clear", { topic: "smalltalk" });
      else if (
        !talk.n &&
        m.all.length <= 6 &&
        top.score >= S.sure &&
        near &&
        near.score >= S.near &&
        near.kind.startsWith(top.topic + ".") &&
        scenes[top.topic].part !== 2
      ) {
        c.kind = near.kind;
        decide("sure", "near", { topic: top.topic });
      } else throw LATER;
    }
    if (!out.kind && h && !tongue) {
      const cue = (x: any, talks: any) => cueOf(h, x.words, talks),
        facts =
          part &&
          [...parts]
            .reverse()
            .find((x: any) => x.kind !== "say" && x.kind !== "react" && cue(x, false));
      // He is being told a joke. A clear question about something else ends that.
      const tells = cueOf(h, m.all, true);
      // "why did the paperclip go to therapy? because ...": question and answer in one, so it is a joke, unless it is about Alper.
      const whole =
        parts.length > 1 &&
        c.about !== "him" &&
        parts.slice(0, -1).some((x: any) => x.kind === "ask" && inBag(h.whys, x.words)) &&
        inBag(h.because, parts[parts.length - 1].words);
      if (
        talk.joke &&
        !(facts && cue(facts, false).n >= 2 && talk.joke !== "who") &&
        !command(p, m)
      ) {
        const step = joking(h, talk, parts, m.all);
        if (step === "who2")
          c.taken.said = alone
            .map((w: any) => w.raw)
            .join(" ")
            .slice(0, 40);
        decide("sure", "joke", { scene: "joke", fork: step, topic: data.light[0] });
      } else if (whole)
        decide("sure", "joke", { scene: "joke", fork: "react", topic: data.light[0] });
      else if (tells && tells.key.startsWith("joke.")) {
        let step = tells.key.slice(5);
        if (
          step === "offer" &&
          parts.slice(0, -1).some((x: any) => x.q) &&
          !asking(parts[parts.length - 1])
        )
          step = "react";
        if (step === "riddle")
          step =
            inBag(h.knock, m.all) && m.all.length <= 5
              ? "who"
              : parts.slice(0, -1).some((x: any) => x.kind === "ask") &&
                  !asking(parts[parts.length - 1])
                ? "react"
                : inBag(h.whys, m.all)
                  ? "why"
                  : "what";
        if (step === "offer" && parts.length > 1 && m.all.length > 12 && inBag(h.riddle, m.all))
          step = "react";
        // His own joke is meant, not one of theirs.
        if (!["pleased", "flat"].includes(step) || talk.scene === "jokes" || talk.scene === "joke")
          decide("sure", "joke", { scene: "joke", fork: step, topic: data.light[0] });
      }
      const greets =
        parts.length &&
        parts.every((x: any) => x.kind === "react") &&
        has(m, "hello") &&
        !["bye", "thanks", "how_are"].some((g: any) => has(m, g));
      if (!out.kind && greets && talk.n && (talk.bad || part.q))
        decide("sure", "still", { scene: "smalltalk", fork: "still", topic: "smalltalk" });
      if (!out.kind && parts.length > 1 && !options.inner) {
        let main: any =
          [...parts].reverse().find(asking) ||
          [...parts].reverse().find((x: any) => x.kind === "want") ||
          facts;
        // "what's on drive d then? the custom components?": the first one asks, the second only guesses.
        const i = parts.indexOf(main);
        if (
          main &&
          main.kind === "ask" &&
          i > 0 &&
          main.core.length <= 4 &&
          !bagAt(h.ask, main.core, 0) &&
          lang !== "tr" &&
          parts[i - 1].kind === "ask" &&
          bagAt(h.ask, parts[i - 1].core, 0)
        )
          main = parts[i - 1];
        // "we need a website, can he do that?": only all of it makes sense.
        if (
          main &&
          parts[0] !== main &&
          main.core.length <= 5 &&
          (inBag(h.that, main.core) || main.core.length <= 2) &&
          cueOf(h, m.all, false)
        ) {
          part = main;
          parts = [main];
          main = null;
        }
        if (main) {
          const before = parts.slice(0, parts.indexOf(main)).flatMap((x: any) => x.words),
            lead = main.asked ? "sorry" : before.length ? toneOf(h, before) : null;
          const r: any = reading(
            (main.asked ? main.core : main.words).map((w: any) => w.raw).join(" ") +
              (main.q ? "?" : ""),
            { ...options, inner: true, lead },
          );
          if (r.change || (r.result.kind === "sure" && r.reply.scene !== "listen")) return r;
          inner = r;
          c.lead = lead;
          part = main;
        }
      }
      // His own question ("Did you like it?") was answered.
      if (!out.kind && !inner && talk.ask && part && !asking(part) && !facts && !tells) {
        const w = m.all.slice(0, 3);
        const fork = w.some((x: any) => inGroup(x, "yes"))
          ? "yes"
          : w.some((x: any) => inGroup(x, "no"))
            ? "no"
            : m.all.length <= 3
              ? "word"
              : "story";
        if (!["thanks", "bye", "rude"].some((g: any) => has(m, g)))
          decide("sure", "his-question", { scene: "listen", fork, topic: data.light[0] });
      }
    }

    // 2b. Words that belong together, wherever they stand: the fifteen things visitors want most, and some more.
    const thingNamed = m.things.some((t: any) => ["project", "post", "window"].includes(t.kind)),
      heardAs: any =
        !out.kind && h && part && !thingNamed && part.kind !== "react"
          ? cueOf(h, m.notWords.length && m.words.length ? m.words : m.all, false)
          : null;
    const cued: any = (() => {
      if (!heardAs) return null;
      const [scene, fork] = heardAs.key.split("."),
        topic = scenes[scene].when.topic || scenes[scene].topic || scenes[scene].forks[fork].topic,
        near = j.near[0],
        top = j.list[0],
        its = (j.list.find((x: any) => x.topic === topic) || { score: 0 }).score;
      if (
        part.kind === "say" &&
        !(["hiring", "client_website", "contact"].includes(scene) && heardAs.n >= 2)
      )
        return null;
      if (techs.length && scene === "skills") return null;
      // "and the code?" after a project is about that project.
      if (talk.thing && few && m.words.length <= 3 && keeps(topic, talk.thing)) return null;
      // A question he knows nearly word for word is taken as that. And what he learned may outvote two words.
      if (
        near &&
        near.score >= S.cueNear &&
        top.score >= S.sure &&
        near.kind.startsWith(top.topic + ".") &&
        near.kind !== heardAs.key
      )
        return null;
      if (
        top.topic !== topic &&
        !(data.akin[topic] || []).includes(top.topic) &&
        j.met >= S.met &&
        (heardAs.n < 3 || top.score >= S.cueNever) &&
        top.score >= S.cueBelow &&
        its < S.cueLeast
      )
        return null;
      return { scene, fork, topic };
    })();
    if (cued && heardAs.n >= 3 && cued.scene !== "self" && !out.kind) {
      decide("sure", "cue", cued);
      why.cue = heardAs.key;
    }
    // 2c. Asking back, pointing at something, commands, small talk: short messages that are a phrase he knows.
    if (!out.kind && p && S.phrases) {
      const last = lastSentence(m.all),
        clearTopic =
          !data.light.includes(j.list[0].topic) && j.list[0].score >= S.sure && j.met >= S.met;
      const clause = m.all.slice(
        Math.max(
          0,
          m.all.findLastIndex((w: any) => w.gap),
        ),
      ); // "no, I mean, for example, can you make it rain?"
      const ways = [
          m.all,
          ...(last.length < m.all.length ? [last] : []),
          ...(clause.length > 2 && clause.length < last.length ? [clause] : []),
        ],
        asks = ["why", "more", "really"];
      const end = m.parts.length && m.parts[m.parts.length - 1],
        asksMore =
          end &&
          end.words.length === last.length &&
          !bestPhrase(p, last, () => true) &&
          judge(m, talk, end).list[0].score >= S.lean; // "too bad. what can you do then?"
      const find = (wanted: any) => {
        for (const [i, w] of ways.entries()) {
          const hit = bestPhrase(p, w, wanted);
          if (hit && (i ? hit.n > 1 || !clearTopic : hit.n > 1 || !asksMore)) return hit;
        }
        return null;
      };
      const back =
        talk.last &&
        (bestPhrase(p, m.all, (k: any) => asks.includes(k)) ||
          (echoes(p, m.all, T(lang, "scenes." + talk.last.key)) && { key: "why", n: 9 }));
      const hit = find(
          (k: any) =>
            !asks.includes(k) && !k.startsWith("ref.") && (k !== "small.no_say" || talk.last),
        ),
        refers =
          talk.last &&
          bestPhrase(p, m.all, (k: any) => ["ref.download", "ref.about", "ref.show"].includes(k));
      const typed = bestPhrase(p, last, (k: any) => k === "ref.typed"),
        item = nth(p, m, talk.list),
        go = command(p, m);
      const again = talk.act && { ...talk.act },
        spoken = talk.last && talk.last.topic;
      let pick = null;
      if (typed)
        decide("sure", "typed", {
          scene: "ref",
          fork: talk.typed ? "typed" : "untyped",
          topic: scenes.ref.forks.typed.topic,
        });
      else if (back && !(hit && hit.n > back.n)) return followUp(back.key, c, why, now);
      else if (item) {
        if (item[0] === ">") {
          const [a, b] = item.slice(1).split(".");
          decide(
            "sure",
            "nth",
            {
              act: wished(talk, item.slice(1)),
              scene: a,
              fork: b,
              topic: scenes[a].topic || scenes[a].when.topic || null,
            },
            "asked",
          );
        } else {
          const [t, thing] = item.split(":");
          c.m = { ...m, groups: new Set() };
          c.thing = thing || (keeps(t, talk.thing) ? talk.thing : null);
          decide("sure", "nth", { topic: t, act: wished(talk, item) }, "asked");
        }
      } else if (refers && refers.key === "ref.download" && spoken === "resume")
        decide("sure", "it", { scene: "resume", fork: "pdf", topic: "resume" }, "topic");
      else if (refers && refers.key === "ref.download" && talk.thing)
        decide(
          "sure",
          "it",
          { scene: "ref", fork: "download", topic: scenes.ref.forks.download.topic },
          "thing",
        );
      else if (
        refers &&
        refers.key === "ref.about" &&
        talk.last.thing &&
        data.things[talk.last.thing].kind === "window"
      ) {
        c.thing = talk.last.thing;
        decide("sure", "it", { scene: "what_program", topic: scenes.what_program.topic }, "thing");
      } else if (refers && refers.key === "ref.about" && spoken === "use_site")
        return followUp("why", c, why, now);
      else if (
        refers &&
        refers.key === "ref.about" &&
        spoken &&
        !data.light.includes(spoken) &&
        !["small", "fact"].includes(talk.last.scene)
      ) {
        c.thing = talk.last.thing;
        decide("sure", "it", { topic: spoken }, "thing");
      } else if (refers && refers.key === "ref.show" && again) {
        c.thing = talk.last.thing;
        decide("sure", "it", { scene: "do_it", topic: spoken, act: again }, "offer");
      } else if (go && go.thing) {
        const kind = data.things[go.thing].kind;
        c.thing = go.thing;
        decide(
          "sure",
          "order",
          kind === "window"
            ? { scene: "use_site", fork: "window", topic: "use_site" }
            : { topic: data.about[kind], act: { do: "open", what: go.thing } },
        );
      } else if (go) {
        const t = data.targets[go.target];
        if (t.language) return { change: t.language };
        if (t.thing) c.thing = t.thing;
        decide("sure", "order", {
          scene: t.scene,
          fork: t.fork,
          topic: t.topic,
          act: t.what ? { do: "open", what: t.what } : null,
        });
      } else if (hit && hit.key[0] === ">") {
        const to = hit.key.slice(1);
        if (to.includes(".")) c.kind = to;
        if (!keeps(to, c.thing)) c.thing = null;
        decide("sure", "phrase", { topic: to.split(".")[0] });
      } else if (hit) {
        let [scene, fork] = hit.key.split(".");
        // "after": the version for the next time.
        for (
          let f = scenes[scene].forks[fork];
          f.after && talk.said[scene + "." + fork];
          f = scenes[scene].forks[fork]
        )
          fork = f.after;
        decide("sure", "phrase", { scene, fork, topic: scenes[scene].forks[fork].topic });
      } else if (tongue)
        decide("sure", "tongue", {
          scene: "tongue",
          fork: tongue.id === "other" ? "other" : tongue.hello ? "hello" : "named",
          topic: data.light[0],
        });
      else if (!cued && (pick = either(p, m, j))) {
        c.pick = pick;
        decide("sure", "either", {
          scene: "small",
          fork: "either",
          topic: scenes.small.forks.either.topic,
        });
      }
      c.tongue = tongue;
    }

    if (cued && !out.kind) {
      decide("sure", "cue", cued);
      why.cue = heardAs.key + " " + heardAs.way;
    }

    // Just asked back, so a weaker sign is enough ("then disappear already").
    if (
      !out.kind &&
      last &&
      last.leans &&
      j.list[0].topic === home &&
      j.list[0].score >= last.leans
    )
      decide("sure", "reply", { topic: home }, "reply");

    // 3. "the other one", "yes", "no", "open it" mean something only after something.
    const small = m.words.length <= 3 && !m.things.length;
    if (!out.kind && has(m, "other") && few && !m.things.length) {
      const others = talk.kind === "lean" ? talk.asked : talk.asked.slice(1),
        back = [...talk.things].reverse().find((t: any) => t !== talk.thing && isProject(t));
      if (others.length === 1 && talk.kind !== "lean")
        decide("sure", "other-suggestion", { topic: others[0] }, "asked");
      else if (others.length) decide("unsure", "other-suggestion", { asked: others }, "asked");
      else if (back) {
        c.thing = back;
        decide("sure", "other-thing", { topic: data.about.project }, "thing");
      } else if (talk.thing && isProject(talk.thing))
        decide(
          "unsure",
          "other-thing",
          {
            asked: Object.keys(data.things)
              .filter((t: any) => isProject(t) && t !== talk.thing)
              .slice(0, 3)
              .map((t: any) => data.about.project + ":" + t),
          },
          "thing",
        );
    }
    if (!out.kind && small && has(m, "yes") && every(m.all, "yes", "~lead", "it")) {
      if (talk.offer)
        decide(
          "sure",
          "yes-offer",
          { scene: "do_it", topic: talk.topic, act: talk.offer },
          "offer",
        );
      else if (talk.asked.length && talk.kind !== "lean")
        decide("sure", "yes-first", { topic: talk.asked[0] }, "asked");
    }
    // "I meant YOU", "Alper değil sen": the question before, but about himself.
    if (
      !out.kind &&
      talk.heard &&
      m.words.some(isYou) &&
      every(m.words, persons.you, "no", "~lead", "~mean")
    ) {
      decide("sure", "you", { topic: persons.self }, "reply");
      c.kind = kindOf(talk.heard, persons.self);
    }
    // "no", "that's wrong", "??" after an answer: he owns the mistake and changes what he does.
    if (!out.kind && talk.scene && told.wrong) {
      const top = j.list[0],
        w = j.wrong,
        light = !talk.topic || data.light.includes(talk.topic),
        guessed = !!talk.kind && talk.kind !== "sure";
      const no =
        m.all.length > 0 &&
        m.all.length <= 5 &&
        m.all.some((x: any) => inGroup(x, "no")) &&
        every(m.all, "no", "~lead", "it", "~not", "~mean");
      const clear =
        (!data.light.includes(top.topic) &&
          top.score >= 0.85 &&
          w &&
          w.score < 0.85 &&
          !(j.near[0] && w.score > j.near[0].score)) ||
        (j.near[0] && w && j.near[0].score >= w.score + 0.1);
      let fork = null;
      if (m.forms.marks) fork = "marks";
      else if (no && talk.offer && !m.loud) fork = null;
      else if (w && w.score >= S.wrong && !clear && !m.things.length && m.all.length <= 12)
        fork = w.kind.split(".")[1];
      else if (no && (m.loud || (!talk.offer && (guessed || !light)))) fork = "wrong";
      else if (
        has(m, "rude") &&
        m.all.length <= 6 &&
        (guessed || !light) &&
        (data.light.includes(top.topic) || top.score < S.sure)
      )
        fork = "angry";
      if (fork) decide("mistake", "complaint", { scene: told.wrong, fork }, "reply");
      else if (no && talk.offer)
        decide("sure", "no-offer", { scene: "not_it", topic: data.light[0] }, "offer");
    }
    if (!out.kind && has(m, "open") && it && few && !main && j.list[0].topic !== "code") {
      if (talk.offer)
        decide("sure", "open-it", { scene: "do_it", topic: talk.topic, act: talk.offer }, "offer");
      else if (talk.thing) {
        c.thing = talk.thing;
        decide(
          "sure",
          "open-it",
          { scene: "do_it", topic: talk.topic, act: { do: "open", what: talk.thing } },
          "thing",
        );
      }
    }

    // 3b. Somebody tells him something: he listens. Only a statement he knows well as a request is one ("the text is too small").
    const polite = ["thanks", "bye", "how_are", "hello"].find((g: any) => has(m, g));
    if (
      !out.kind &&
      h &&
      part &&
      ((!inner &&
        (part.kind === "say" || part.kind === "react" || (part.kind === "name" && polite))) ||
        (part.kind === "ask" && polite && m.all[m.all.length - 1].mark !== "?"))
    ) {
      const near = j.near[0],
        top = j.list[0];
      // What it is about says how he listens, if no words do.
      const about = (data.tones || {})[top.topic],
        tone =
          cueOf(h, part.words, true, false) ||
          (about && top.score >= S.helps && j.met >= S.met ? { key: about, n: 1 } : null);
      const light = data.light.includes(top.topic) || top.topic === persons.self,
        clear =
          !light &&
          top.score >= S.sure &&
          j.met >= S.met &&
          ((near && near.score >= S.stated && near.kind.startsWith(top.topic + ".")) ||
            (data.tasks || []).includes(top.topic) ||
            thingNamed);
      // "I'm lost", "the x is gone": likely about this desktop, so it is a call for help and no chat.
      const help =
        !tone && (data.helps || []).includes(top.topic) && top.score >= S.helps && j.met >= S.met;
      if (polite && m.all.length <= 22 && !clear && !(tone && tone.n >= 2))
        decide("sure", "polite", { topic: "smalltalk" });
      else if (tone && (!clear || tone.n >= 3))
        decide("sure", "tone", {
          scene: tone.key.split(".")[0],
          fork: tone.key.split(".")[1],
          topic: scenes[tone.key.split(".")[0]].forks[tone.key.split(".")[1]].topic,
        });
      else if (
        (has(m, "rude") ||
          (top.topic === "rude_nonsense" && top.score >= S.cueNear && j.met >= S.met)) &&
        !clear
      )
        decide("sure", "tone", { topic: "rude_nonsense" });
      else if (help) c.told = true;
      else if (!clear && !m.all.every((w: any) => gibberish(w.word)))
        decide("sure", "told", {
          scene: part.kind === "react" ? "smalltalk" : "listen",
          fork:
            part.kind === "react"
              ? "all"
              : c.taken.name
                ? "name"
                : c.taken.span
                  ? "span"
                  : c.about === "him"
                    ? "about_him"
                    : m.words.some((w: any) => inSet(h.me.one, w))
                      ? "about_me"
                      : c.about === "you"
                        ? "about_you"
                        : "other",
          topic: data.light[0],
        });
    }

    // 4. The topic, with the last thing if the message names none.
    if (!out.kind) {
      let top = j.list[0],
        lead = top.score - j.list[1].score,
        fixed = false;
      const goes = keeps,
        limitOf = (topic: any) =>
          topic === "clippy_away" && talk.said["clippy_away.hesitate"]
            ? S.sureAgain
            : (data.topics[topic].sure ?? S.sure);
      const force = (topic: any) => {
        top = { topic, score: 1 };
        lead = 1;
        fixed = true;
      };
      if (
        !main &&
        talk.thing &&
        few &&
        (pointsBack(m) || (m.words.length <= 3 && goes(top.topic, talk.thing)))
      ) {
        const home = data.about[data.things[talk.thing].kind];
        if (goes(top.topic, talk.thing)) {
          c.thing = talk.thing;
          why.context = "thing";
          if (it || top.topic === home) {
            top = { ...top, score: Math.max(top.score, limitOf(top.topic)) };
            lead = Math.max(lead, S.lead);
          }
        }
        // "how old is it" after a project asks about that project.
        else if (home && it && top.score < 0.8 && !m.words.some(isYou)) {
          c.thing = talk.thing;
          force(home);
          why.context = "thing";
        }
      }
      if (!why.context && j.context && j.context === top.topic) why.context = "topic";
      // Naming a project asks about that project, unless the words clearly ask for something else.
      const about = main && data.about[main.kind];
      if (
        about &&
        !(goes(top.topic, main.id) && top.topic !== about && top.score > 0.4) &&
        (top.topic === about ||
          top.score < 0.6 ||
          m.words.filter((w: any) => !inGroup(w, "~lead")).length <= 2)
      )
        force(about);
      // A name of the side kind alone ("rust or go?") asks whether he knows it.
      const rest = m.words.filter((w: any) => w.word[0] !== "@" && !inGroup(w, loose.skip)).length,
        asks = few && has(m, "person") && has(m, loose.before) && top.score < 0.6;
      if (
        techs.length &&
        !main &&
        (((rest <= 1 || asks) && techs.every((t: any) => bare.includes(t.kind))) ||
          (talk.tech && few) ||
          (m.words.length <= 7 &&
            m.words.some((w: any) => inGroup(w, loose.before)) &&
            m.words.every(
              (w: any) =>
                w.word[0] === "@" ||
                [loose.before, loose.skip, persons.he].some((g: any) => inGroup(w, g)),
            )) ||
          (top.topic === data.about[techs[0].kind] && top.score > 0.4))
      )
        force(data.about[techs[0].kind]);
      // Nearly the same as an example of one kind of question.
      const nearScoreOf = (t: any): any => j.list.find((x: any) => x.topic === t)!.score;
      const near = j.near[0],
        nearTopic = near && near.kind.split(".")[0];
      if (
        !fixed &&
        !why.context &&
        near &&
        near.score >= S.near &&
        nearScoreOf(nearTopic) >= S.nearTop &&
        near.score -
          (j.near.find((x: any) => x.kind.split(".")[0] !== nearTopic) || { score: 0 }).score >=
          S.nearLead &&
        j.met >= S.met
      ) {
        force(nearTopic);
        why.context = "near";
      }
      // Much like one kind of question and nearly the best topic: that one, but not for sure.
      const nearScore = near ? nearScoreOf(nearTopic) : 0;
      if (
        !fixed &&
        !why.context &&
        near &&
        near.score >= S.nearly &&
        nearTopic !== top.topic &&
        nearScore >= S.show * 5 &&
        top.score - nearScore <= S.nearlyLead
      ) {
        top = { topic: nearTopic, score: S.lean };
        lead = S.leanLead;
        why.context = "near";
      } else if (
        !fixed &&
        near &&
        near.score >= S.nearSame &&
        nearTopic === top.topic &&
        top.score >= (near.score >= S.nearly ? S.nearWeak : S.leanNear)
      ) {
        top = { ...top, score: Math.max(top.score, S.lean) };
        lead = Math.max(lead, S.leanLead);
      }
      const known = j.speaks.filter((w: any) => w.known).length;
      // A visitor may say "you" and mean Alper. Leaning to himself takes a question he knows.
      const mine =
        top.topic !== persons.self ||
        fixed ||
        (near && nearTopic === top.topic && near.score >= S.selfNear);
      const limit = limitOf(top.topic);
      const good = j.list.filter((x: any) => fitting(x, m)),
        shown = good
          .filter(
            (x: any) => x.score >= S.close * top.score && (!seen.has(x.topic) || x.score >= 0.5),
          )
          .slice(0, 3)
          .map((x: any) => x.topic);
      // He knows too little of the message to be sure of it.
      // A topic with a number for kinds needs that much likeness, whatever its score.
      const gate = data.topics[top.topic].kinds,
        vague =
          gate &&
          !j.near.some(
            (x: any) =>
              x.score >= (gate === true ? S.kind : gate) && x.kind.split(".")[0] === top.topic,
          );
      const n = j.n,
        thin =
          fixed || why.context === "thing"
            ? null
            : vague && (gate !== true || top.score < S.vague)
              ? "no-kind"
              : near && nearTopic !== top.topic && near.score >= S.kind && top.score < S.clear
                ? "other-kind"
                : n >= 2 && j.met < S.met
                  ? "little-known"
                  : n >= 3 && j.hangs > S.hangs && top.score < S.clear
                    ? "one-word"
                    : n >= S.long && j.met < S.metLong
                      ? "little-known"
                      : null;
      if (!m.words.length && m.notWords.length)
        decide("sure", "no-offer", { scene: "not_it", topic: data.light[0] });
      else if (!m.words.length) decide("none", "empty");
      else if (top.score >= limit && lead >= S.lead && !thin)
        decide("sure", why.context === "near" ? "near" : fixed ? "named" : why.context || "clear", {
          topic: top.topic,
        });
      else if (
        top.score >= S.lean &&
        mine &&
        !(
          vague &&
          (gate === true ||
            (top.score < S.leanVague &&
              !(near && nearTopic === top.topic && near.score >= S.nearSame)))
        ) &&
        lead >= S.leanLead &&
        j.none < S.none &&
        known &&
        j.met >= S.leanMet &&
        (n < 3 || j.hangs <= S.leanWord) &&
        good.some((x: any) => x.topic === top.topic) &&
        !(top.topic === "clippy_away" && talk.said["clippy_away.hesitate"])
      )
        decide("lean", thin && top.score >= limit ? thin : "ahead", {
          topic: top.topic,
          asked: j.list
            .filter(
              (x: any) =>
                fitting(x, m, S.showLean) &&
                x.score >= S.closeLean * top.score &&
                x.topic !== top.topic &&
                !seen.has(x.topic),
            )
            .slice(0, 2)
            .map((x: any) => x.topic),
        });
      // Two questions back are enough.
      else if (
        top.score >= S.ask &&
        known &&
        good.length &&
        j.none < S.none &&
        told.help &&
        (talk.asks >= 2 || !shown.length) &&
        j.met >= S.askMet
      )
        decide("none", "enough", { scene: told.help });
      else if (
        top.score >= Math.max(S.ask, shown.length > 1 ? S.askTop : S.askOne) &&
        known &&
        shown.length &&
        j.none < S.none &&
        j.met >= S.askMet
      )
        decide(
          "unsure",
          thin && top.score >= limit ? thin : top.score >= limit ? "close" : "weak",
          { asked: shown },
        );
      else decide("none", !known ? "unknown-words" : j.none >= S.none ? "off-topic" : "too-weak");
    }
    const mood =
      h &&
      !options.inner &&
      !inner &&
      (out.kind === "unsure" || out.kind === "none") &&
      (m.all.length > 5 || (part && !asking(part)))
        ? cueOf(h, m.all, true, false)
        : null;
    if (mood && mood.n >= 2)
      decide("sure", "tone", {
        scene: "listen",
        fork: mood.key.split(".")[1],
        topic: data.light[0],
        asked: [],
      });
    // Much was said and no topic is near: buttons would be a guess at random. Said to him, he listens; otherwise he does not know.
    if (
      h &&
      out.kind === "unsure" &&
      m.all.length > S.longAsk + (part && part.q ? 2 : 0) &&
      j.list[0].score < (part && part.q ? S.askLong / 2 : S.askLong)
    )
      (decide as any)(
        ...(c.about === "you"
          ? [
              "sure",
              "told",
              { scene: "listen", fork: "about_you", topic: data.light[0], asked: [] },
            ]
          : ["none", "off-topic", { asked: [] }]),
      );
    if (c.told && (out.kind === "unsure" || out.kind === "none"))
      decide("lean", "ahead", { topic: j.list[0].topic, asked: [] });
    // The whole message helped no more than its last question.
    if (inner && out.kind !== "sure") return inner;
    // A word or a wish he can't place, in the middle of a chat, is no question.
    if (
      h &&
      out.kind === "none" &&
      part &&
      (part.kind === "want" ||
        (part.kind === "name" && talk.last && TALKS.includes(talk.last.scene))) &&
      !m.all.every((w: any) => gibberish(w.word))
    ) {
      const tone = cueOf(h, m.all, true);
      decide("sure", "told", {
        scene: tone ? tone.key.split(".")[0] : "listen",
        fork: tone ? tone.key.split(".")[1] : part.kind === "want" ? "about_me" : "word",
        topic: data.light[0],
      });
    }
    if (h && part) c.order = part.kind === "order";
    // Which kind of question it is, inside the topic.
    const kind =
      (out.kind === "sure" || out.kind === "lean") &&
      !out.scene &&
      !c.kind &&
      j.near.find(
        (x: any) =>
          x.score >= (out.kind === "lean" ? S.kindLean : S.kind) &&
          x.kind.split(".")[0] === out.topic,
      );
    if (kind) c.kind = kind.kind;
    const replies = [
      "complaint",
      "reply",
      "no-offer",
      "you",
      "yes-offer",
      "yes-first",
      "open-it",
      "other-suggestion",
    ].includes(why.because);
    c.heard =
      replies && talk.heard
        ? talk.heard
        : {
            list: j.list
              .filter((x: any) => fitting(x, m, S.next))
              .slice(0, 8)
              .map((x: any) => x.topic),
            kinds: j.near
              .filter((x: any) => x.score >= S.heard)
              .slice(0, 8)
              .map((x: any) => x.kind),
            groups: [...m.groups],
            techs: techs.map(({ id, kind }: any) => ({ id, kind })),
            thing: c.thing,
          };
    return settle(out, c, why, now);
  }

  // Good enough to be offered. A topic from offerOnly needs one of its own words.
  const fitting = (x: any, m: any, least: any = S.show) =>
    x.score >= least &&
    (!(data.offerOnly || {})[x.topic] ||
      x.score >= S.offer ||
      data.offerOnly[x.topic].some((g: any) => has(m, g)));
  const seenIn = (talk: any) => new Set(talk.past.flatMap((x: any) => [...x.done, ...x.shown])),
    doneIn = (talk: any) => new Set(talk.past.flatMap((x: any) => x.done));
  const kindOf = (heard: any, topic: any) =>
    (heard && heard.kinds.find((k: any) => k.split(".")[0] === topic)) || null;

  const keeps = (topic: any, id: any) =>
    !!id && (data.withThing[data.things[id].kind] || []).includes(topic);

  // He asked which one to open, and the visitor took one of them: then it is opened. to: "blog", "one_project:zinn", "use_site.drive_c".
  function wished(talk: any, to: any) {
    if (!talk.last || talk.last.scene !== "order") return null;
    const [topic, thing] = to.split(":"),
      t = Object.values<any>(data.targets).find(
        (x: any) =>
          x.what &&
          (x.scene + "." + x.fork === to || (!thing && x.topic === topic && x.topic === x.scene)),
      );
    return thing || t ? { do: "open", what: thing || t.what } : null;
  }
  // The visitor pressed a suggestion.
  function choose(id: any, options: any = {}) {
    const { lang = "en", window = null, now = 0, random = Math.random } = options,
      talk = talks(options.talk),
      [topic, thing] = id.split(":");
    // It answers the message it was offered for.
    const heard = talk.heard,
      own = heard && heard.thing && keeps(topic, heard.thing) ? heard.thing : null;
    return wait(() => {
      const c = {
        m: { ...read(""), groups: new Set(heard ? heard.groups : []) },
        talk,
        heard,
        techs: heard ? heard.techs : [],
        kind: kindOf(heard, topic),
        lang,
        window,
        random,
        thing: thing || own || (keeps(topic, talk.thing) && talk.thing) || null,
        times: 1,
        misses: 1,
        opens: true,
      };
      return settle(
        { kind: "sure", topic, scene: null, fork: null, asked: [], act: wished(talk, id) },
        c,
        {
          words: [],
          typos: [],
          forms: [],
          things: thing ? [thing] : [],
          top: [],
          none: 0,
          context: "asked",
          because: "chosen",
        },
        now,
      );
    });
  }

  // The visitor pressed a button of his line: "clippy_away.leave".
  function press(to: any, options: any = {}) {
    const { lang = "en", window = null, now = 0, random = Math.random } = options;
    // "do:open:resume": the button for what he offered.
    if (to.startsWith("do:")) {
      const [, act, what] = to.split(":");
      return press("do_it.all", { ...options, act: { do: act, what: what || null } });
    }
    const [scene, fork] = to.split(".");
    return wait(() => {
      const c = {
        m: read(""),
        talk: talks(options.talk),
        heard: talks(options.talk).heard,
        techs: [],
        kind: null,
        lang,
        window,
        random,
        thing: null,
        times: 1,
        misses: 1,
        opens: true,
      };
      return settle(
        {
          kind: "sure",
          topic:
            scenes[scene].topic ||
            scenes[scene].forks[fork].topic ||
            scenes[scene].when.topic ||
            null,
          scene,
          fork,
          asked: [],
          act: options.act || wished(talks(options.talk), to),
        },
        c,
        {
          words: [],
          typos: [],
          forms: [],
          things: [],
          top: [],
          none: 0,
          context: "reply",
          because: "pressed",
        },
        now,
      );
    });
  }

  function settle(
    { kind, topic, scene, fork: forkId, asked, act }: any,
    c: any,
    why: any,
    now: any,
  ) {
    const { talk, lang, m } = c;
    // A suggestion that names a thing: "one_project:zinn"
    if (topic && topic.includes(":")) [topic, c.thing] = topic.split(":");
    const answers = kind === "sure" || kind === "lean",
      leaning = kind === "lean";
    if (!scene) scene = answers ? byTopic[topic] : kind === "unsure" ? "did_you_mean" : "no_idea";
    c.asked = asked;
    c.times = (talk.inRow.scene === scene ? talk.inRow.times : 0) + 1;
    const forks = scenes[scene].forks;
    let picked = null;
    // The kind of question first, then the versions in their order.
    const mine = c.kind && c.kind.startsWith(scene + ".") ? c.kind.slice(scene.length + 1) : null;
    for (const f of forkId
      ? [forkId]
      : [mine, ...Object.keys(forks)].filter(
          (f: any) => f && forks[f] && forkFits(forks[f].if, c, scene + "." + f),
        ))
      if ((picked = say(scene, f, c))) {
        forkId = f;
        break;
      }
    if (!picked) throw new Error("Nothing to say in " + scene + (forkId ? "." + forkId : ""));
    const { line } = picked,
      fork = forks[forkId];
    let { said } = picked;
    const spec = act ? { ...act, how: "now" } : line.action || fork.action || null;
    // Nothing opens by itself: only what was asked for or pressed. Everything else is a button.
    const could = !c.nono && spec ? resolve(spec, c) : null,
      does =
        could &&
        could.how === "now" &&
        !leaning &&
        (!!act || c.opens || !["open", "link"].includes(could.do));
    const action = does ? could : null,
      offer = does ? null : could;
    const lead: any =
        c.lead && kind === "sure" && !["listen", "joke", "smalltalk", "order"].includes(scene)
          ? say("lead", c.lead, { ...c, talk: { ...talk, said } })
          : null,
      before = lead && !lead.line.plain ? lead.line.text + " " : "";
    if (before) said = lead.said;

    // What becomes of a second message that still waits: said first, or dropped.
    const w = talk.waiting,
      first =
        w && w.interrupted === "first" && w.key !== line.key ? { text: w.text, key: w.key } : null;
    const t = line.then || fork.then;
    let then = null;
    if (t) {
      const ids = list(t.say),
        k = lineKey(
          scene,
          forkId,
          ids[Math.min(ids.length - 1, Math.floor(c.random() * ids.length))],
        ),
        text = fill(T(lang, "scenes." + k), c);
      if (text !== null)
        then = { key: k, text, due: now + t.after, interrupted: t.interrupted || "drop" };
    }
    const seen = seenIn(talk),
      done = doneIn(talk);
    for (const t of c.m.declined)
      if (t !== topic) {
        seen.add(t);
        done.add(t);
      }
    if (answers && topic)
      for (const s of [seen, done]) {
        s.add(topic);
        if (c.thing) s.add(topic + ":" + c.thing);
      }
    const next = () => (c.heard ? c.heard.list.filter((t: any) => !seen.has(t)).slice(0, 3) : []);
    let suggest =
      c.told || (leaning && data.light.includes(topic))
        ? []
        : kind === "unsure" || leaning
          ? asked
          : fork.suggest === "window" || fork.suggest === "others"
            ? scene === "smalltalk" && talk.n
              ? []
              : offers(c, seen)
            : fork.suggest === "next"
              ? next().length
                ? next()
                : offers(c, seen)
              : list(fork.suggest).filter((t: any) => !done.has(t));
    // The three standard buttons only when the answer before had none.
    if (kind === "none" && scene !== told.help && talk.had) suggest = [];
    // What he adds to the answer: other topics while he leans, and after a mistake what he does differently.
    let tail = leaning && suggest.length ? "lean" : null;
    if (fork.tail) {
      suggest = talk.asks >= 2 ? [] : next();
      tail = talk.asks >= 2 ? "help" : suggest.length ? "offer" : "words";
    }
    let added = null;
    if (tail && told.tail) {
      const t: any = say(told.tail, tail, { ...c, talk: { ...talk, said } });
      said = t.said;
      added = { key: t.line.key, text: t.line.text };
    }
    const questions =
      fork.questions || tail === "help"
        ? Object.entries<any>(data.questions)
            .sort((a: any, b: any) => Number(done.has(a[1])) - Number(done.has(b[1])))
            .slice(0, 3)
            .map(([id]: any) => ({ id, ask: true, label: T(lang, "questions." + id) }))
        : [];
    const drops =
      answers && topic && !c.thing && !keeps(topic, talk.thing) && !data.light.includes(topic);
    const reply = {
      text: before + line.text,
      key: line.key,
      tail: added,
      first,
      then,
      action,
      scene,
      fork: forkId,
      suggestions: suggest.map((id: any) => ({ id, label: label(id, lang) })),
      buttons: [
        ...(offer
          ? [
              {
                id: "offer",
                to: "do:" + offer.do + (offer.what ? ":" + offer.what : ""),
                label:
                  offer.do === "email"
                    ? T(lang, "ui.email")
                    : offer.do === "link"
                      ? T(lang, "ui.link")
                      : offer.label,
              },
            ]
          : []),
        ...list(fork.buttons)
          .filter((b: any) => b.to !== scene + "." + forkId)
          .map((b: any) => ({ id: b.id, to: b.to, label: T(lang, "buttons." + b.id) })),
        ...questions,
      ],
      note:
        fork.note && !leaning
          ? note(fork.note === true ? scene + "." + forkId : fork.note, c)
          : null,
      gesture: line.gesture || fork.gesture || null,
      effect: fork.effect || null,
    };
    const items = [
        ...reply.buttons.filter((b: any) => b.to && b.id !== "offer").map((b: any) => ">" + b.to),
        ...suggest,
        ...reply.buttons.filter((b: any) => b.ask).map((b: any) => data.questions[b.id]),
      ],
      aside = data.aside.includes(scene),
      shows = items.length > 1;
    const after = {
      kind,
      heard: c.heard || talk.heard,
      asks:
        kind === "unsure" || tail === "offer"
          ? talk.asks + 1
          : answers || tail === "help" || scene === told.help
            ? 0
            : talk.asks,
      // Whatever he offered before "no" was declined.
      past: [
        ...talk.past,
        {
          done: [
            ...c.m.declined.filter((t: any) => t !== topic),
            ...(answers && topic && !aside
              ? [topic, ...(c.thing ? [topic + ":" + c.thing] : [])]
              : []),
            ...(fork.tail || fork.suggest === "next" ? talk.asked : []),
          ],
          shown: suggest,
        },
      ].slice(-3),
      last: { key: line.key, scene, fork: forkId, topic, thing: c.thing },
      followed: null,
      list: shows ? items : talk.age < 4 ? talk.list : [],
      age: shows ? 0 : talk.age + 1,
      had: items.length > 0,
      switched: talk.switched,
      act:
        could && could.do !== "language"
          ? { do: could.do, what: could.what }
          : aside
            ? talk.act
            : null,
      typed: talk.typed,
      topic: aside ? null : kind === "mistake" ? null : (answers && topic) || talk.topic,
      thing: c.thing || (drops && !aside ? null : talk.thing),
      things:
        c.thing && c.thing !== talk.things[talk.things.length - 1]
          ? [...talk.things, c.thing].slice(-6)
          : talk.things,
      scene,
      fork: forkId,
      line: line.next ? { next: line.next } : null,
      asked: kind === "unsure" || leaning || fork.tail ? suggest : [],
      offer: offer ? { do: offer.do, what: offer.what } : null,
      n: talk.n + 1,
      bad: ["none", "unsure", "mistake"].includes(kind),
      joke: fork.state || null,
      ask: scene === "listen" && /\?$/.test(line.text),
      inRow: { scene, times: c.times },
      said,
      misses: kind === "none" ? c.misses : 0,
      amounts: m.amount ? [...talk.amounts, m.amount].slice(-5) : talk.amounts,
      tech: c.techs.length > 0,
      waiting: then,
      told: [...talk.told, ...(first ? [first.key] : []), line.key].slice(-12),
    };
    return {
      reply,
      result: {
        kind,
        heard: TALKS.includes(scene),
        topic: answers ? topic : null,
        thing: c.thing,
        suggestions:
          kind === "unsure" || leaning || fork.tail ? suggest.map((x: any) => x.split(":")[0]) : [],
        scene,
        fork: forkId,
        why,
      },
      talk: after,
    };
  }
  // Things he can offer: what suits the open window first, then the rest.
  function offers(c: any, seen: any) {
    return [...new Set([...(data.offers[c.window] || []), ...data.offers.none])]
      .filter((t: any) => !seen.has(t))
      .slice(0, 3);
  }
  function label(id: any, lang: any) {
    const [topic, thing] = id.split(":");
    return thing ? title(thing, lang) : T(lang, "topics." + topic);
  }
  const note = (key: any, c: any) => {
    const template = T(c.lang, "notes." + key),
      facts: Record<string, any> = {},
      amount = amountOf(c);
    if (typeof template === "string" && amount)
      for (const [, name] of template.matchAll(/\{(\w+)\}/g))
        if (name === "money" || name === "amount")
          facts[name] = { value: amount.value, currency: amount.currency };
    return { key, text: fill(template, c), facts };
  };
  function resolve(spec: any, c: any) {
    const what =
      spec.what === "{thing}"
        ? c.thing
        : spec.what === "{latest}"
          ? data.latest
          : spec.what || null;
    if (spec.do !== "email" && !what) return null;
    return {
      do: spec.do,
      what,
      how: spec.how || "now",
      label: spec.do === "open" ? openLabel(what, c.lang) : null,
      link: spec.do === "link" ? data.things[what].repo || null : null,
    };
  }
  const openLabel = (what: any, lang: any) =>
    T(lang, "open." + what) ||
    T(lang, "open." + (data.things[what] || {}).kind) ||
    title(what, lang);
  // The second message, if its time has come.
  function tick(given: any, { now }: any) {
    const talk = talks(given),
      w = talk.waiting;
    if (!w || now < w.due) return { reply: null, talk };
    return {
      reply: { text: w.text, key: w.key },
      talk: { ...talk, waiting: null, told: [...talk.told, w.key].slice(-12) },
    };
  }
  // The second part of a language, as the packing stores it.
  const more = (lang: any, packed: any) => {
    const [lines, notes, follow, forks, spoken, plain] = packed;
    for (const [id, f] of Object.entries<any>(forks))
      Object.defineProperty(scenes[id], "forks", {
        value: f,
        enumerable: true,
        configurable: true,
      });
    unpackTexts([lines, notes, {}], scenes, 2, data.texts[lang]);
    Object.assign(data.texts[lang], { follow, plain });
    addTextWords([lines, notes, follow, plain]);
    learnPhrases(lang, spoken);
  };
  // The weights of the word groups, for the engine of a single language.
  const learned = (among: any) =>
    Object.fromEntries(
      [
        ["", B],
        ...[...index]
          .filter(([k]: any) => k.startsWith("g:") || (among && among.has(k)))
          .map(([k, i]: any) => [k, W.subarray(i * C, i * C + C)]),
      ]
        .map(([k, w]: any) => [
          k,
          Array.from(w, (x: any, c: any) =>
            Math.abs(x) < (k[0] === "g" ? S.priorGroup : S.priorWord)
              ? ""
              : LETTERS[c] + Math.round(x * 2),
          ).join(""),
        ])
        .filter(([, s]: any) => s),
    );
  return {
    index,
    learned,
    more,
    answer,
    choose,
    press,
    tick,
    read,
    label,
    title,
    value,
    data,
    topics,
    settings: S,
    size: index.size,
  };
}

// The examples as the packing stores them: { en: { own: { "topic.kind": "a|b" }, pool: { "topic,also": "c" } } }
// Every key of a line and of a note, in the order of the scenes. The page's files hold the texts in this order.
// part: 1 for what the first answer needs, 2 for the rest.
export function keysOf(scenes: Record<string, any>, part: number): [string[], string[]] {
  const many = (x: any) => (Array.isArray(x) ? x : x ? [x] : []),
    lines = new Set<string>(),
    notes: string[] = [];
  for (const s of Object.keys(scenes))
    if (!part || (scenes[s].part || 1) === part)
      for (const [f, fork] of Object.entries<any>(scenes[s].forks)) {
        const add = (id: any) => {
          const n = id.split(".").length;
          lines.add(n === 3 ? id : n === 2 ? s + "." + id : s + "." + f + "." + id);
        };
        for (const l of many(fork.say)) {
          add(l.id || l);
          for (const t of [l.then, fork.then]) if (t) many(t.say).forEach(add);
        }
        if (fork.note) notes.push(s + "." + f);
      }
  if (part === 2) for (const k of keysOf(scenes, 1)[0]) lines.delete(k);
  return [[...lines], notes];
}
function unpackTexts([lines, notes, rest]: any, scenes: any, part: any, base: any = {}) {
  const fill = (keys: any, texts: any, out: any = {}) => {
      keys.forEach((k: any, i: any) => {
        const path = k.split("."),
          end = path.pop();
        path.reduce((o: any, p: any) => (o[p] ??= {}), out)[end] = texts[i];
      });
      return out;
    },
    keys = keysOf(scenes, part);
  return {
    ...rest,
    scenes: fill(keys[0], lines, base.scenes),
    notes: fill(keys[1], notes, base.notes),
  };
}
// { en, de, tr } anywhere in the data: only one of them travels with a language, in the order they stand in.
const perLanguage = (x: any, left: any, lang: any): any =>
  x && typeof x === "object"
    ? x.l === 1
      ? { [lang]: left.pop() }
      : Array.isArray(x)
        ? x
        : Object.fromEntries(
            Object.entries<any>(x).map(([k, v]: any) => [k, perLanguage(v, left, lang)]),
          )
    : x;
// Puts together what the packing took apart: texts, groups and examples of the languages that are there.
// lang: only this one.
export function assemble(data: any, lang?: string): any {
  const { packed, words, priors, named, ...core } = data,
    groups = { ...core.groups },
    one = (o: any) => (lang ? (o[lang] ? { [lang]: o[lang] } : {}) : o);
  for (const more of Object.values<any>(one(words)))
    for (const [g, w] of Object.entries<any>(more))
      groups[g] = (groups[g] ? groups[g] + " " : "") + w;
  if (named && lang)
    for (const k of ["things", "facts"])
      core[k] = perLanguage(core[k], [...named[lang][k]].reverse(), lang);
  return {
    ...core,
    groups,
    texts: Object.fromEntries(
      Object.entries<any>(one(core.texts)).map(([l, t]: any) => [
        l,
        unpackTexts(t, core.scenes, 1),
      ]),
    ),
    examples: unpack(one(packed)),
    phrases: one(core.phrases),
    prior: lang && priors[lang],
  };
}
export const unpack = (packed: any): any[] =>
  Object.entries<any>(packed).flatMap(([lang, parts]: any) =>
    Object.entries<any>(parts).flatMap(([from, by]: any) =>
      Object.entries<any>(by).flatMap(([key, texts]: any) => {
        const [plain, kind] = key.split("#");
        return texts.split("|").map((text: any) => ({
          text,
          lang,
          from,
          topics: plain === "none" ? [] : plain.split(","),
          ...(kind ? { kind } : {}),
        }));
      }),
    ),
  );

// ---- Which language
// One engine per language. get(lang) gives it, or null while it is not loaded: then the answer is { needs, lang }.
export function team(
  get: (lang: string) => ClippyEngine | null | undefined,
  words: any,
): ClippyTeam {
  const lists = Object.fromEntries(
      Object.entries<any>(words.tongues).map(([l, s]: any) => [
        l,
        new Set(s.split(" ").map(normalise)),
      ]),
    ),
    main = words.main;
  const greetings = Object.entries<any>(words.hello).map(([l, x]: any) => [
    l,
    x.words.split(" | ").map(normalise),
  ]);
  const scripts = Object.entries<any>(words.scripts).map(([l, s]: any) => [l, new RegExp(s, "u")]);
  // Null: the language of the page, or too short or doubtful to tell.
  function tongueOf(text: any, page: any) {
    const clean = redact(text).replaceAll("[private]", " "),
      found = split(clean),
      all = found.map((w: any) => w.word),
      n = all.length;
    const greets = (l: any) => {
      const t = " " + all.join(" ") + " ";
      return (greetings.find(([x]: any) => x === l) || [0, []])[1].some(
        (g: any) => " " + normalise(g) + " " === t || (t.startsWith(" " + g + " ") && n <= 6),
      );
    };
    if (!n) return null;
    for (const [l, re] of scripts)
      if (found.filter((w: any) => re.test(w.raw)).length > n / 2)
        return { id: l, hello: greets(l) };
    const hits = (l: any) =>
      all.filter((w: any) => lists[l].has(w)).length +
      (l !== page && l === "tr"
        ? found.filter((w: any) => /[ğşı]/i.test(w.raw.replace(/I/g, "")) && !lists.tr.has(w.word))
            .length
        : l === "de" && page !== "de"
          ? found.filter((w: any) => /ß|ä/.test(w.raw) && !lists.de.has(w.word)).length
          : 0);
    const own = hits(page),
      others = main
        .filter((l: any) => l !== page)
        .map((l: any) => [l, hits(l)])
        .sort((a: any, b: any) => b[1] - a[1]),
      [best, score] = others[0];
    const clear = (h: any) =>
      (h >= 2 && h > 2 * own && h >= n * 0.3) ||
      (h === 1 && n <= 2 && !own && all.every((w: any) => w.length > 3));
    const far = Object.keys(lists)
      .filter((l: any) => !main.includes(l))
      .map((l: any) => [l, hits(l) + (greets(l) ? 2 : 0)])
      .sort((a: any, b: any) => b[1] - a[1])[0];
    if (clear(score) && score >= far[1]) return { id: best };
    const hello = greetings.find(([l]: any) => greets(l));
    if (hello && !own && !score) return { id: hello[0], hello: true };
    return far[1] >= 2 && far[1] > 2 * own && far[1] > score && far[1] >= n * 0.5
      ? { id: far[0], hello: greets(far[0]) }
      : null;
  }
  function answer(text: any, options: any = {}) {
    const page = options.lang || "en",
      heard = tongueOf(text, page),
      lang = heard && main.includes(heard.id) ? heard.id : page,
      engine = get(lang);
    if (!engine) return { needs: 1, lang };
    let r: any = engine.answer(text, {
        ...options,
        lang,
        tongue: heard && lang === page ? heard : null,
      }),
      spoken = lang;
    if (r.change) {
      spoken = r.change;
      const other = get(spoken);
      r = other
        ? other.press("order.language", {
            ...options,
            lang: spoken,
            act: { do: "language", what: spoken },
          })
        : { needs: 1 };
    }
    if (r.needs) return { needs: r.needs, lang: spoken };
    // Once per talk he offers to change the language of the site.
    const offers =
      lang !== page && !r.talk.switched && !(r.reply.action && r.reply.action.do === "language");
    return {
      ...r,
      lang: spoken,
      reply: { ...r.reply, change: offers ? { lang, label: words.switchTo[lang] } : null },
      talk: offers ? { ...r.talk, switched: true } : r.talk,
    };
  }
  const pass =
    (name: any) =>
    (x: any, options: any = {}) => {
      const lang = options.lang || "en",
        engine = get(lang);
      if (!engine) return { needs: 1, lang };
      const r = engine[name](x, options);
      return r.needs ? { ...r, lang } : { ...r, lang };
    };
  return {
    answer,
    choose: pass("choose"),
    press: pass("press"),
    tongueOf,
    tick: (talk: any, o: any) => {
      const engine = main.map(get).find(Boolean);
      return engine ? engine.tick(talk, o) : { reply: null, talk };
    },
  };
}
