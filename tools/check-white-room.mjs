// Checks public/white-room/ against its manifest.json (made by ../white-room/make-room.mjs): every listed file
// present with the listed size and SHA-256, and no file there that the manifest does not list.
// npm run white-room:check
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dirname, "..", "public", "white-room");
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const problems = [];
for (const [name, want] of Object.entries(manifest.files)) {
  let data;
  try {
    data = readFileSync(join(dir, name));
  } catch {
    problems.push(`${name}: missing`);
    continue;
  }
  const sha256 = createHash("sha256").update(data).digest("hex");
  if (data.length !== want.bytes || sha256 !== want.sha256) problems.push(`${name}: differs from the manifest`);
}
for (const name of readdirSync(dir)) {
  if (name !== "manifest.json" && !(name in manifest.files)) problems.push(`${name}: not in the manifest`);
}
const recipe = `recipe ${manifest.recipe.commit.slice(0, 7)}${manifest.recipe.uncommittedChanges ? " with uncommitted changes" : ""}`;
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`public/white-room matches its manifest (${Object.keys(manifest.files).length} files, ${recipe}).`);
