// node talks-check.mjs [--all]: plays the talks of talks-test.json message by message and says where he goes wrong.
import fs from "node:fs";
import { HERE, teamOf } from "./load.mjs";

// Right: he answers, with an expected topic, scene ("mistake") or version ("clippy_self.can"). "?" allows a question back.
export function fits(want, { kind, topic, scene, fork }) {
  // "news_more" and "wazzup3" are the next step of "news" and "wazzup".
  if (scene === "small" && want.includes("small." + fork.replace(/(_more|\d)$/, ""))) return true;
  if (want.includes(scene) || want.includes(scene + "." + fork)) return true;
  if (kind === "unsure" || kind === "none") return want.includes("?");
  return !!topic && kind !== "mistake" && want.includes(topic);
}
export function play(engine, t, random = () => 0) {
  let talk = null;
  return t.steps.map((s, i) => {
    const o = { lang: t.lang, talk, random, now: i * 1000 }, r = s.press ? engine.choose(s.press, o) : engine.answer(s.say, o);
    talk = r.talk;
    // "in": the language he should answer in, otherwise that of the page.
    return { ...s, ...r, ok: fits(s.want, r.result) && (r.lang || t.lang) === (s.in || (s.want.includes("order.language") ? r.lang : t.lang)) };
  });
}
export const testTalks = () => JSON.parse(fs.readFileSync(HERE + "talks-test.json", "utf8"));
if (process.argv[1] && process.argv[1].endsWith("talks-check.mjs")) {
  const engine = teamOf(), count = {};
  const only = process.argv.includes("--new") ? (t) => t.round === 5 : () => true;
  for (const t of testTalks().filter(only)) {
    const steps = play(engine, t), good = steps.filter((s) => s.ok).length, c = (count[t.lang] ??= { talks: 0, whole: 0, n: 0, right: 0 });
    c.talks++; c.n += steps.length; c.right += good; if (good === steps.length) c.whole++;
    if (good < steps.length || process.argv.includes("--all")) console.log("\n" + t.lang + ", " + t.name + ": " + good + " of " + steps.length);
    for (const s of steps) if (!s.ok || process.argv.includes("--all")) console.log((s.ok ? "   " : " ! ") + (s.say || "[" + s.press + "]") + "\n      " + s.reply.text + (s.reply.tail ? " // " + s.reply.tail.text : "") + " " + [...s.reply.buttons, ...s.reply.suggestions].map((b) => "[" + b.label + "]").join(" ") + "\n      (" + s.result.kind + ", " + s.result.scene + "." + s.result.fork + ", " + s.result.why.because + "; " + s.result.why.top.slice(0, 3).map((x) => x.topic + " " + x.score.toFixed(2)).join(", ") + (s.result.why.near?.[0] ? "; " + s.result.why.near[0].kind + " " + s.result.why.near[0].score.toFixed(2) : "") + (s.ok ? "" : "; wanted " + s.want.join(" or ")) + ")");
  }
  console.log("\n" + Object.entries(count).map(([l, c]) => l + ": " + c.whole + " of " + c.talks + " talks right from start to end, " + c.right + " of " + c.n + " messages").join("\n"));
}
