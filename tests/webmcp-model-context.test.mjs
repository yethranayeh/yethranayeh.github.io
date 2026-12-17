import assert from "node:assert/strict";
import { test } from "node:test";

import { registerWebMcpTools } from "../src/features/WebMcp/model-context.ts";

const tools = [
  {
    name: "list_windows",
    description: "List desktop windows.",
    inputSchema: { type: "object" },
    annotations: { readOnlyHint: true },
    execute: () => ({ windows: [] }),
  },
  {
    name: "open_window",
    description: "Open a desktop window.",
    inputSchema: { type: "object" },
    execute: () => ({ ok: true }),
  },
];

test("registration is a no-op without a callable model context", () => {
  registerWebMcpTools({}, tools)();
  registerWebMcpTools({ modelContext: { registerTool: true } }, tools)();
});

test("registration passes tools through and cleanup releases the group before a new setup", () => {
  const registrations = new Map();
  const modelContext = {
    registerTool(tool, { signal }) {
      assert.equal(this, modelContext);
      assert.equal(registrations.has(tool.name), false);
      registrations.set(tool.name, { tool, signal });
      signal.addEventListener("abort", () => registrations.delete(tool.name), { once: true });
    },
  };
  const document = { modelContext };

  const cleanup = registerWebMcpTools(document, tools);
  assert.deepEqual(
    [...registrations.values()].map(({ tool }) => tool),
    tools,
  );
  const signal = registrations.get("list_windows").signal;
  assert.equal(signal, registrations.get("open_window").signal);
  assert.equal(signal.aborted, false);
  cleanup();
  assert.equal(signal.aborted, true);
  assert.equal(registrations.size, 0);

  const cleanupAgain = registerWebMcpTools(document, tools);
  assert.notEqual(registrations.get("list_windows").signal, signal);
  assert.equal(registrations.size, tools.length);
  cleanupAgain();
});

test("a synchronous registration failure releases earlier registrations", (t) => {
  const errorLog = t.mock.method(console, "error", () => {});
  const failure = new Error("Duplicate tool");
  let firstSignal;
  const document = {
    modelContext: {
      registerTool(tool, { signal }) {
        if (tool.name === "open_window") {
          throw failure;
        }
        firstSignal = signal;
      },
    },
  };

  const cleanup = registerWebMcpTools(document, tools);
  assert.equal(firstSignal.aborted, true);
  assert.equal(errorLog.mock.callCount(), 1);
  assert.equal(errorLog.mock.calls[0].arguments[1], failure);
  cleanup();
});

test("an asynchronous registration failure releases the group", async (t) => {
  const errorLog = t.mock.method(console, "error", () => {});
  const failure = new Error("Invalid tool schema");
  const signals = [];
  const document = {
    modelContext: {
      registerTool(tool, { signal }) {
        signals.push(signal);
        if (tool.name === "open_window") {
          return Promise.reject(failure);
        }
      },
    },
  };

  const cleanup = registerWebMcpTools(document, tools);
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [false, false],
  );
  await Promise.resolve();
  assert.deepEqual(
    signals.map((signal) => signal.aborted),
    [true, true],
  );
  assert.equal(errorLog.mock.callCount(), 1);
  assert.equal(errorLog.mock.calls[0].arguments[1], failure);
  cleanup();
});
