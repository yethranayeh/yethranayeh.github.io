// The Cloudflare Worker: the visitor counter against a real SQLite table, and range requests.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  entryPoints: [path.join(root, "worker/index.ts")],
  bundle: true,
  format: "esm",
  write: false,
});
const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString(
  "base64",
)}`;
const { default: worker } = await import(url);
const schema = await readFile(
  path.join(root, "worker/migrations/0001_create_counters.sql"),
  "utf8",
);

const SITE = "https://www.aktasalper.com";

function createEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(schema);
  return {
    DB: {
      prepare: (sql) => ({ first: async (column) => sqlite.prepare(sql).get()[column] }),
    },
    ASSETS: { fetch: async () => new Response("0123456789", { headers: { ETag: '"a"' } }) },
  };
}

function visit(env, { method = "POST", headers = { "Sec-Fetch-Site": "same-origin" } } = {}) {
  return worker.fetch(new Request(`${SITE}/api/visitors`, { method, headers }), env);
}

test("the first visitor is number 1, and each one after gets the next number", async () => {
  const env = createEnv();
  const responses = await Promise.all([visit(env), visit(env), visit(env)]);
  const counts = await Promise.all(
    responses.map(async (response) => (await response.json()).count),
  );
  assert.deepEqual(counts, [1, 2, 3]);
  assert.equal(responses[0].headers.get("Cache-Control"), "no-store");
});

test("a browser without Sec-Fetch-Site counts by its Origin", async () => {
  const env = createEnv();
  assert.equal((await visit(env, { headers: { Origin: SITE } })).status, 200);
  assert.equal((await visit(env, { headers: { Origin: "https://example.com" } })).status, 403);
});

test("other methods and other sites are refused and not counted", async () => {
  const env = createEnv();
  const get = await visit(env, { method: "GET" });
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("Allow"), "POST");
  for (const headers of [
    { "Sec-Fetch-Site": "cross-site" },
    { "Sec-Fetch-Site": "same-site" },
    {},
  ]) {
    assert.equal((await visit(env, { headers })).status, 403);
  }
  assert.deepEqual(await (await visit(env)).json(), { count: 1 });
});

test("a database that fails gives an error and no number", async (context) => {
  context.mock.method(console, "error", () => {});
  const env = createEnv();
  env.DB.prepare = () => ({ first: () => Promise.reject(new Error("daily limit")) });
  const response = await visit(env);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), "");
});

test("media still answers range requests", async () => {
  const request = new Request(`${SITE}/video/a.mp4`, { headers: { Range: "bytes=2-4" } });
  const response = await worker.fetch(request, createEnv());
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 2-4/10");
  assert.equal(await response.text(), "234");
});
