// The resume iframe's cross-origin "resume-copy" message: only the resume origin, only that
// iframe's window, and only a passage name the brain knows.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { test } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      export { RESUME_ORIGIN, resumeCopyPart, resumeScrollMessage } from "./src/features/Clippy/resumeCopy.ts";
      export { PARTS } from "./src/features/Clippy/lines.ts";
    `,
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  alias: { "@": path.join(root, "src") },
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { RESUME_ORIGIN, resumeCopyPart, resumeScrollMessage, PARTS } = await import(url);

const parts = Object.keys(PARTS);

test("resumeCopyPart: the right origin, the matching window and a known passage give its name", () => {
  assert.equal(RESUME_ORIGIN, "https://resume.aktasalper.com");
  assert.ok(parts.length > 0, "there are resume passages");
  for (const part of parts) {
    assert.equal(
      resumeCopyPart({
        origin: RESUME_ORIGIN,
        sourceMatches: true,
        data: { type: "resume-copy", part },
        parts,
      }),
      part,
    );
  }
  // Extra fields on the message do not matter.
  const part = parts[0];
  assert.equal(
    resumeCopyPart({
      origin: RESUME_ORIGIN,
      sourceMatches: true,
      data: { type: "resume-copy", part, extra: 1 },
      parts,
    }),
    part,
  );
});

test("resumeCopyPart: another origin is ignored", () => {
  const part = parts[0];
  const bad = [
    "http://resume.aktasalper.com",
    "https://resume.aktasalper.com/",
    "https://resume.aktasalper.com:443",
    "https://resume.aktasalper.com.evil.example",
    "https://evil.example",
    "https://www.aktasalper.com",
    "null",
    "",
  ];
  for (const origin of bad)
    assert.equal(
      resumeCopyPart({
        origin,
        sourceMatches: true,
        data: { type: "resume-copy", part },
        parts,
      }),
      null,
      origin,
    );
});

test("resumeCopyPart: a message from another window is ignored", () => {
  const part = parts[0];
  assert.equal(
    resumeCopyPart({
      origin: RESUME_ORIGIN,
      sourceMatches: false,
      data: { type: "resume-copy", part },
      parts,
    }),
    null,
  );
});

test("resumeCopyPart: an unknown passage is ignored", () => {
  for (const part of ["unknown", "", "AGENTS", "agents ", "__proto__", "toString"])
    assert.equal(
      resumeCopyPart({
        origin: RESUME_ORIGIN,
        sourceMatches: true,
        data: { type: "resume-copy", part },
        parts,
      }),
      null,
      part,
    );
  const part = parts[0];
  assert.equal(
    resumeCopyPart({
      origin: RESUME_ORIGIN,
      sourceMatches: true,
      data: { type: "resume-copy", part },
      parts: [],
    }),
    null,
  );
});

test("resumeCopyPart: malformed message data is ignored", () => {
  const part = parts[0];
  const bad = [
    null,
    undefined,
    "resume-copy",
    42,
    true,
    [],
    [part],
    {},
    { type: "other", part },
    { part },
    { type: "resume-copy" },
    { type: "resume-copy", part: null },
    { type: "resume-copy", part: 7 },
    { type: "resume-copy", part: ["agents"] },
    { type: "resume-copy", part: { name: part } },
  ];
  for (const data of bad)
    assert.equal(
      resumeCopyPart({ origin: RESUME_ORIGIN, sourceMatches: true, data, parts }),
      null,
      String(JSON.stringify(data)),
    );
});

test("resumeScrollMessage: only the resume origin, the matching window and the resume-scroll type", () => {
  const ok = { origin: RESUME_ORIGIN, sourceMatches: true, data: { type: "resume-scroll" } };
  assert.equal(resumeScrollMessage(ok), true);
  // Extra fields on the message do not matter.
  assert.equal(
    resumeScrollMessage({ ...ok, data: { type: "resume-scroll", extra: 1 } }),
    true,
  );
  // Another origin or window is ignored.
  assert.equal(resumeScrollMessage({ ...ok, origin: "https://evil.example" }), false);
  assert.equal(resumeScrollMessage({ ...ok, origin: `${RESUME_ORIGIN}/` }), false);
  assert.equal(resumeScrollMessage({ ...ok, origin: "" }), false);
  assert.equal(resumeScrollMessage({ ...ok, sourceMatches: false }), false);
  // Another message type or malformed data is ignored.
  for (const data of [
    null,
    undefined,
    "resume-scroll",
    42,
    [],
    {},
    { type: "resume-copy", part: parts[0] },
    { type: "other" },
    { type: ["resume-scroll"] },
  ])
    assert.equal(
      resumeScrollMessage({ ...ok, data }),
      false,
      String(JSON.stringify(data)),
    );
});
