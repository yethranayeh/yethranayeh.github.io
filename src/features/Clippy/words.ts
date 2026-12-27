// Turns a key and facts into a sentence, a note or the whole log, in the language chosen now.
// On the site i18next does the filling in; the formats below stay.
//   const words = createWords({ texts, names, lang: () => "de" });
//   words.line("noticed.backFromOtherTab", { away: 240000 })  ->  "Du warst 4 Minuten weg. ..."
//   A missing fact gives null, or with keep = true the fact's name in {braces}.

export type Facts = Record<string, unknown>;
export type ClippyTextGroup = "lines" | "notes" | "actions";
export type TextTree = { readonly [key: string]: string | TextTree };
export type ClippyTexts = Record<string, Partial<Record<ClippyTextGroup, TextTree>> | undefined>;
export type ClippyNames = Record<string, Record<string, string>>;
export type NoteEntry = [number, string, Facts];

const LOCALES: Record<string, string> = { en: "en-GB", de: "de-DE", tr: "tr-TR" };
const numberFormats = new Map<string, Intl.NumberFormat>();
export function numberFormatter(
  locale: string,
  options?: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = locale + JSON.stringify(options ?? {});
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberFormats.set(key, format);
  }
  return format;
}
const SECOND = 1000,
  MINUTE = 60 * SECOND,
  HOUR = 60 * MINUTE;

// Texts are nested by subject: a key is a path such as "resume.copied.agents".
function textAt(tree: TextTree | undefined, key: string): string | undefined {
  let found: string | TextTree | undefined = tree;
  for (const part of key.split(".")) {
    if (typeof found !== "object") return undefined;
    found = found[part];
  }
  return typeof found === "string" ? found : undefined;
}

export interface CreateWordsOptions {
  texts: ClippyTexts;
  names: ClippyNames;
  lang: () => string;
  noteText?: (key: string, facts: Facts) => string | null;
}

export function createWords({ texts, names, lang, noteText }: CreateWordsOptions) {
  const madeNumbers = new Map<string, Intl.NumberFormat>();
  const madeDates = new Map<string, Intl.DateTimeFormat>();
  const lcid = () => LOCALES[lang()];
  const numberFormat = (options: Intl.NumberFormatOptions = {}) => {
    const id = lang() + "NumberFormat" + JSON.stringify(options);
    let format = madeNumbers.get(id);
    if (!format) {
      format = numberFormatter(lcid(), options);
      madeNumbers.set(id, format);
    }
    return format;
  };
  const dateFormat = (options: Intl.DateTimeFormatOptions = {}) => {
    const id = lang() + "DateTimeFormat" + JSON.stringify(options);
    let format = madeDates.get(id);
    if (!format) {
      format = new Intl.DateTimeFormat(lcid(), options);
      madeDates.set(id, format);
    }
    return format;
  };
  const number = (n: number) => numberFormat().format(n);
  const percent = (n: number) =>
    numberFormat({ style: "percent", maximumFractionDigits: 0 }).format(n);
  // Never days: German would need another case after "nach" ("3 Tagen").
  function duration(ms: number) {
    const seconds = Math.max(1, Math.round(ms / SECOND)),
      minutes = Math.round(ms / MINUTE);
    const [n, unit]: [number, Intl.NumberFormatOptions["unit"]] =
      seconds < 60
        ? [seconds, "second"]
        : minutes < 60
          ? [minutes, "minute"]
          : [Math.round(ms / HOUR), "hour"];
    return numberFormat({ style: "unit", unit, unitDisplay: "long" }).format(n);
  }
  const clock = (t: number) =>
    dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t);
  const date = (t: number) => dateFormat({ dateStyle: "long" }).format(t);
  const now = (t: number) =>
    dateFormat({
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(t);
  const name = (id: string) => names[lang()]?.[id] ?? id;

  const FORMAT: Record<string, (value: unknown) => string> = {
    duration: (value) => duration(value as number),
    away: (value) => duration(value as number),
    time: (value) => clock(value as number),
    lastTime: (value) => clock(value as number),
    window: (value) => name(value as string),
    lastWindow: (value) => name(value as string),
    first: (value) => name(value as string),
    second: (value) => name(value as string),
    icon: (value) => name(value as string),
    where: (value) => name(value as string),
    fileMenu: (value) => name(value as string),
    copyDisk: (value) => name(value as string),
  };
  function fill(
    group: ClippyTextGroup,
    key: string,
    facts: Facts,
    keep?: boolean,
  ): string | null {
    if (group === "notes" && noteText) {
      const resolved = noteText(key, facts);
      if (typeof resolved === "string") return resolved;
    }
    const l = lang();
    const text = textAt(texts[l]?.[group], key);
    if (text === undefined) throw new Error("No text " + l + "." + group + "." + key);
    let missing = false;
    const out = text.replace(/\{\{(\w+)\}\}/g, (_, fact: string) => {
      const v = facts[fact];
      if (v === undefined || v === null || v === "") {
        missing = true;
        return "{" + fact + "}";
      }
      if (fact === "what") return fill(group, v as string, facts, keep) as string;
      return FORMAT[fact] ? FORMAT[fact](v) : typeof v === "number" ? number(v) : String(v);
    });
    return missing && !keep ? null : out;
  }
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  // notes: [time, key, facts]
  function log(notes: NoteEntry[]) {
    let day: number | null = null;
    return notes
      .map(([t, key, facts]) => {
        const head = day !== null && midnight(t) !== day ? "\n" + date(t) + "\n" : "";
        day = midnight(t);
        return head + clock(t) + "  " + (fill("notes", key, facts, true) as string);
      })
      .join("\n");
  }
  return {
    line: (key: string, facts: Facts = {}, keep = false) => fill("lines", key, facts, keep),
    note: (key: string, facts: Facts = {}) =>
      fill("notes", key, facts, true) as string,
    log,
    name,
    number,
    percent,
    duration,
    clock,
    date,
    now,
  };
}

// Splits a sentence at its stressed words: *word* is said with stress (italics), **WORD** is shouted
// (bold). The segments together are the sentence without asterisks; an unmatched asterisk stays in a
// plain segment. Never returns HTML.
export type Segment = { text: string; stress: "none" | "em" | "strong" };
export function splitEmphasis(text: string): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const match of text.matchAll(/\*\*([^*]+)\*\*|\*([^*]+)\*/g)) {
    if (match.index > at) out.push({ text: text.slice(at, match.index), stress: "none" });
    out.push(
      match[1] === undefined
        ? { text: match[2], stress: "em" }
        : { text: match[1], stress: "strong" },
    );
    at = match.index + match[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), stress: "none" });
  return out;
}
