export type WebMcpTool = {
  name: string;
  description: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: unknown) => object | Promise<object>;
};

type ModelContext = {
  registerTool(tool: WebMcpTool, options: { signal: AbortSignal }): void | Promise<void>;
};

export function registerWebMcpTools(document: Document, tools: readonly WebMcpTool[]): () => void {
  const { modelContext } = document as Document & { modelContext?: ModelContext };
  if (typeof modelContext?.registerTool !== "function") {
    return () => {};
  }

  const controller = new AbortController();
  const cleanup = () => controller.abort();
  const registrationFailed = (error: unknown) => {
    if (!controller.signal.aborted) {
      cleanup();
      console.error("WebMCP tool registration failed.", error);
    }
  };

  try {
    for (const tool of tools) {
      const registration = modelContext.registerTool(tool, { signal: controller.signal });
      void Promise.resolve(registration).catch(registrationFailed);
    }
  } catch (error) {
    registrationFailed(error);
  }

  return cleanup;
}
