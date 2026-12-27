// Loads the answer data on demand and runs engine calls through the language team.
// The generated data and the engine are reached only through dynamic imports here.

import type { ClippyAnswer, ClippyEngine, ClippyLang, ClippyTalk, ClippyTeam } from "./engine";

type EngineModule = typeof import("./engine");
type CoreData = { address: string; latest: string; tongues: any; [key: string]: any };
type LanguageModule = {
  language: { words: any; packed: any; named: any; priors: any; texts: any };
};
type MoreModule = { more: any };

export interface ClippyLoaderSources {
  engine: () => Promise<EngineModule>;
  core: () => Promise<{ core: CoreData }>;
  language: Record<ClippyLang, () => Promise<LanguageModule>>;
  more: Record<ClippyLang, () => Promise<MoreModule>>;
}

export interface ClippyLoaderOptions {
  lang?: string;
  talk?: ClippyTalk | null;
  window?: string | null;
  now?: number;
  random?: number | (() => number);
}

export interface ClippyLoaderParts {
  first: Promise<void>;
  second: Promise<void>;
}

export interface ClippyLoader {
  load(lang: string): ClippyLoaderParts;
  loadParts(lang: string): ClippyLoaderParts;
  answer(text: string, options?: ClippyLoaderOptions): Promise<ClippyAnswer>;
  choose(id: string, options?: ClippyLoaderOptions): Promise<ClippyAnswer>;
  press(to: string, options?: ClippyLoaderOptions): Promise<ClippyAnswer>;
  tick(
    talk: ClippyTalk | null,
    options?: { now?: number; lang?: string },
  ): Promise<{ reply: any; talk: ClippyTalk }>;
  redact(text: string, lang?: string): Promise<string>;
  address(lang?: string): Promise<string>;
  loadNotes(lang: string): Promise<void>;
  subscribeNotes(listener: () => void): () => void;
  answerNoteText(
    key: string,
    facts?: Record<string, unknown>,
    lang?: string,
  ): string | null;
}

export const CLIPPY_LANGS: readonly ClippyLang[] = ["en", "de", "tr"];

/** Any language string falls back to English, the default page language. */
export function asClippyLang(lang: unknown): ClippyLang {
  return lang === "de" || lang === "tr" ? lang : "en";
}

interface Request {
  lang: ClippyLang;
  talk: ClippyTalk | null;
  window: string | null;
  now: number;
  random: () => number;
}

function request(options: ClippyLoaderOptions = {}): Request {
  const r = options.random;
  return {
    lang: asClippyLang(options.lang),
    talk: options.talk ?? null,
    window: options.window ?? null,
    now: options.now ?? 0,
    random: typeof r === "function" ? r : r === undefined ? Math.random : () => r,
  };
}

export function createLoader(sources: ClippyLoaderSources): ClippyLoader {
  const engines: Partial<Record<ClippyLang, ClippyEngine>> = {};
  const cache: Partial<Record<ClippyLang, ClippyLoaderParts>> = {};
  let teamInstance: ClippyTeam | null = null;
  let engineModule: EngineModule | null = null;
  let enginePromise: Promise<EngineModule> | null = null;
  let coreData: CoreData | null = null;
  let corePromise: Promise<CoreData> | null = null;
  const noteListeners = new Set<() => void>();

  function notifyNotes() {
    for (const listener of [...noteListeners]) {
      try {
        listener();
      } catch {
        /* a listener's failure must not stop loading */
      }
    }
  }

  function engine(): Promise<EngineModule> {
    if (!enginePromise) {
      enginePromise = sources.engine().then(
        (mod) => (engineModule = mod),
        (error) => {
          enginePromise = null;
          throw error;
        },
      );
    }
    return enginePromise;
  }

  function core(): Promise<CoreData> {
    if (!corePromise) {
      corePromise = sources.core().then(
        (mod) => (coreData = mod.core),
        (error) => {
          corePromise = null;
          throw error;
        },
      );
    }
    return corePromise;
  }

  function ensureTeam(mod: EngineModule, data: CoreData) {
    if (!teamInstance) {
      teamInstance = mod.team((lang: string) => engines[lang as ClippyLang] ?? null, data.tongues);
    }
  }

  function load(lang: string): ClippyLoaderParts {
    const l = asClippyLang(lang);
    const cached = cache[l];
    if (cached) return cached;
    const first = (async () => {
      const [mod, data, languageModule] = await Promise.all([
        engine(),
        core(),
        sources.language[l](),
      ]);
      const language = languageModule.language;
      const assembled = {
        ...data,
        words: { [l]: language.words },
        packed: { [l]: language.packed },
        named: { [l]: language.named },
        priors: { [l]: language.priors },
        texts: { [l]: language.texts },
      };
      engines[l] = mod.create(mod.assemble(assembled, l));
      ensureTeam(mod, data);
      notifyNotes();
    })();
    const second = first.then(async () => {
      const moreModule = await sources.more[l]();
      engines[l]!.more(l, moreModule.more);
      notifyNotes();
    });
    const entry: ClippyLoaderParts = { first, second };
    cache[l] = entry;
    const forget = () => {
      if (cache[l] === entry) delete cache[l];
    };
    first.catch(forget);
    second.catch(forget);
    return entry;
  }

  async function call(
    name: "answer" | "choose" | "press",
    x: string,
    options: ClippyLoaderOptions,
  ) {
    const opts = request(options);
    await load(opts.lang).first;
    const result = teamInstance![name](x, { ...opts });
    return result;
  }

  async function ask(
    name: "answer" | "choose" | "press",
    x: string,
    options: ClippyLoaderOptions = {},
  ): Promise<ClippyAnswer> {
    const opts = request(options);
    let result = await call(name, x, options);
    const tried = new Set<string>();
    while (result && result.needs) {
      const part = result.needs === 2 ? 2 : 1;
      const wanted = typeof result.lang === "string" ? result.lang : opts.lang;
      const key = part + ":" + wanted;
      if (tried.has(key)) throw new Error("Answer data is not available");
      tried.add(key);
      const parts = load(wanted);
      await (part === 2 ? parts.second : parts.first);
      result = await call(name, x, options);
    }
    return result;
  }

  async function tick(
    talk: ClippyTalk | null,
    options: { now?: number; lang?: string } = {},
  ): Promise<{ reply: any; talk: ClippyTalk }> {
    await load(asClippyLang(options.lang)).first;
    if (!teamInstance) return { reply: null, talk: talk as ClippyTalk };
    return teamInstance.tick(talk, { now: options.now ?? 0 });
  }

  async function redact(text: string, lang?: string): Promise<string> {
    await load(asClippyLang(lang)).first;
    const mod = engineModule ?? (await engine());
    return mod.redact(text);
  }

  async function address(lang?: string): Promise<string> {
    await load(asClippyLang(lang)).first;
    return coreData?.address ?? "";
  }

  async function loadNotes(lang: string): Promise<void> {
    await load(asClippyLang(lang)).second;
  }

  function subscribeNotes(listener: () => void): () => void {
    noteListeners.add(listener);
    return () => {
      noteListeners.delete(listener);
    };
  }

  function noteTemplate(root: unknown, key: string): string | null {
    let found: unknown = root;
    for (const part of key.split(".")) {
      if (!found || typeof found !== "object") return null;
      found = (found as Record<string, unknown>)[part];
    }
    return typeof found === "string" ? found : null;
  }

  function isAmount(value: unknown): value is { value: number; currency: string } {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const amount = value as { value?: unknown; currency?: unknown };
    return typeof amount.value === "number" && typeof amount.currency === "string";
  }

  function answerNoteText(
    key: string,
    facts: Record<string, unknown> = {},
    lang?: string,
  ): string | null {
    const l = asClippyLang(lang);
    const engine = engines[l];
    if (!engine) return null;
    const template = noteTemplate(engine.data.texts?.[l]?.notes, key);
    if (template === null) return null;
    return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const fact = facts[name];
      if (fact === undefined || fact === null || fact === "") return whole;
      const amount = isAmount(fact);
      const value = engine.value(name, {
        ...facts,
        lang: l,
        m: amount ? { amount: fact } : {},
        talk: { amounts: [] },
      });
      if (typeof value === "string") return value;
      return amount ? whole : String(fact);
    });
  }

  return {
    load,
    loadParts: load,
    answer: (text, options) => ask("answer", text, options),
    choose: (id, options) => ask("choose", id, options),
    press: (to, options) => ask("press", to, options),
    tick,
    redact,
    address,
    loadNotes,
    subscribeNotes,
    answerNoteText,
  };
}

const defaultLoader = createLoader({
  engine: () => import("./engine"),
  core: () => import("./data/core"),
  language: {
    en: () => import("./data/language.en"),
    de: () => import("./data/language.de"),
    tr: () => import("./data/language.tr"),
  },
  more: {
    en: () => import("./data/more.en"),
    de: () => import("./data/more.de"),
    tr: () => import("./data/more.tr"),
  },
});

export const load = defaultLoader.load;
export const loadParts = defaultLoader.loadParts;
export const answer = defaultLoader.answer;
export const choose = defaultLoader.choose;
export const press = defaultLoader.press;
export const tick = defaultLoader.tick;
export const redact = defaultLoader.redact;
export const address = defaultLoader.address;
export const loadNotes = defaultLoader.loadNotes;
export const subscribeNotes = defaultLoader.subscribeNotes;
export const answerNoteText = defaultLoader.answerNoteText;
