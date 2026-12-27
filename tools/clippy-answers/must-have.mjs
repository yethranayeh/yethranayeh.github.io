// Checks a row of text, lang and fact: a sure answer in the right scene whose every line holds the fact, or the resume action for cv.
const MAIL = /hire@aktasalper\.com/, FACTS = {
  email: MAIL, does: /TypeScript|website|Webseite|sites|sitesi|geliştirici|developer|entwickler/i, work: /Machholz/, years: /4|four|vier|dört/, city: /Würzburg/,
  remote: /Würzburg.*hire@|hire@.*Würzburg/s, open: MAIL, cv: /resume\.aktasalper\.com/, projects: /Zinn|PlayerType|Shades of Space|Sarmal/, shop: MAIL, languages: /English|Englisch|İngilizce|German|Deutsch|Almanca|Turkish|Türkisch|Türkçe|Fluent|Fließend|Akıcı/i,
  code: /GitHub/, blog: /Sanity/, site: /React|Alper/, clippy: /./,
};
const SCENES = { email: ["contact"], does: ["skills"], work: ["resume.now", "resume.before"], years: ["resume.years"], city: ["place_languages.city"], remote: ["hiring.remote"], open: ["hiring"], cv: ["resume.open", "resume.pdf"], projects: ["projects", "one_project"], shop: ["client_website"], languages: ["place_languages"], code: ["code"], blog: ["blog"], site: ["site_made", "tech"], clippy: ["clippy_self", "self"] };
export function check(engine, x) {
  // Every line of a version can come: each has to hold the fact. His "Here it is." opens the resume, that is the fact itself.
  const answers = [0, 0.35, 0.7, 0.99].map((r) => engine.answer(x.text, { lang: x.lang, random: () => r, now: 0 }));
  const { result, reply } = answers[0], place = result.scene + "." + result.fork;
  const right = result.kind === "sure" && SCENES[x.fact].some((s) => s === result.scene || s === place);
  const holds = answers.every((a) => FACTS[x.fact].test(a.reply.text) || (x.fact === "cv" && a.reply.action));
  return { ok: right && holds, right, holds, place, text: reply.text, because: result.why.because + (result.why.cue ? " " + result.why.cue : "") };
}
