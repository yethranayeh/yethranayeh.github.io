// What kind of text was copied. Looks at the text and keeps nothing.
//   describeCopy(text) -> { kind, chars }, kind: email, link, code, single, long, plain

const LONG = 600;
const EMAIL = /[^\s@<>()"']+@[^\s@<>()"']+\.\p{L}{2,}/u;
const LINK =
  /(?:https?:\/\/|www\.)[^\s]+|^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|dev|app|de|at|ch|tr|eu|co)(?:\/\S*)?$/i;

export type CopyKind = "email" | "link" | "code" | "single" | "long" | "plain";
export interface CopyDescription {
  kind: CopyKind;
  chars: number;
}

function isCode(text: string): boolean {
  const signs = [
    /=>|===|!==|&&|\|\||::|->/,
    /;\s*(?:\n|$)/,
    /[{}]\s*(?:\n|$)/,
    /<\/?[a-z][\w-]*(?:\s[^<>]*)?\/?>/i,
    /\b(?:const|let|var)\s+[\w{[]/,
    /\b(?:function|def|class|import|export|return|async|await)\b.*[({;:'"]/,
    /\w+\([^)\n]*\)\s*[;{.]/,
    /[\w)\]]\s*[-+*]?=\s*[\w"'[{(]/,
  ].filter((sign) => sign.test(text)).length;
  return (
    signs >= 2 ||
    (/^\s*(?:npm|npx|git|curl|pnpm|yarn)\s+\S/.test(text) && text.length < 200)
  );
}

export function describeCopy(raw: unknown): CopyDescription | null {
  const text = String(raw).trim();
  if (!text) return null;
  const chars = [...text].length,
    is = (kind: CopyKind): CopyDescription => ({ kind, chars });
  if (chars <= 160 && EMAIL.test(text)) return is("email");
  if (chars <= 300 && LINK.test(text)) return is("link");
  if (isCode(text)) return is("code");
  if (/^[\p{L}\p{M}'’-]+[.,!?:;]?$/u.test(text)) return is("single");
  return is(chars > LONG ? "long" : "plain");
}
