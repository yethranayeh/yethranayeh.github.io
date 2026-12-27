import { countVisitor } from "./visitors";
import type { Database } from "./visitors";

type Env = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: Database;
};

/**
 * Counts visitors, and answers byte-range requests for media. Workers static assets always send
 * the whole file, and Safari does not play a video whose server ignores ranges. wrangler.jsonc
 * sends only the counter and the media folders here first; every other file is served without this
 * code.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === "/api/visitors") {
      return countVisitor(request, env.DB);
    }

    const response = await env.ASSETS.fetch(request);
    if (response.status !== 200) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set("Accept-Ranges", "bytes");

    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
    const ifRange = request.headers.get("If-Range");
    if (
      request.method !== "GET" ||
      !range ||
      (!range[1] && !range[2]) ||
      (ifRange && ifRange !== headers.get("ETag"))
    ) {
      return new Response(response.body, { status: 200, headers });
    }

    const file = await response.arrayBuffer();
    const size = file.byteLength;
    // "bytes=-500" asks for the last 500 bytes.
    const start = range[1] ? Number(range[1]) : Math.max(size - Number(range[2]), 0);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;

    headers.delete("Content-Length");
    if (start >= size || start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }

    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    return new Response(file.slice(start, end + 1), { status: 206, headers });
  },
};
