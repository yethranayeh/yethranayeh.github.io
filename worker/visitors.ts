export type Database = {
  prepare(sql: string): { first<T>(column: string): Promise<T | null> };
};

/** One statement adds and returns, so two visitors at the same moment get two numbers. */
const COUNT_VISITOR = `
  INSERT INTO counters (name, count) VALUES ('visitors', 1)
  ON CONFLICT (name) DO UPDATE SET count = count + 1
  RETURNING count
`;

/** Browsers send Sec-Fetch-Site; the older ones that do not still send Origin with a POST. */
function isFromThisSite(request: Request): boolean {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site) {
    return site === "same-origin";
  }
  return request.headers.get("Origin") === new URL(request.url).origin;
}

/** Adds one visitor and answers with the new number. Nothing about the visitor is stored. */
export async function countVisitor(request: Request, database: Database): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  }
  if (!isFromThisSite(request)) {
    return new Response(null, { status: 403, headers });
  }

  try {
    const count = await database.prepare(COUNT_VISITOR).first<number>("count");
    return Response.json({ count }, { headers });
  } catch (error) {
    console.error("Could not count the visitor", error);
    return new Response(null, { status: 503, headers });
  }
}
