// Packing a save for the cloud: gzip when the browser can, then base64, cut into pieces small
// enough for one document each (a document holds 256 KiB). Pure and async; no storage in here.

export type Packed = { enc: "gz" | "raw"; parts: string[] };

const PIECE = 90_000; // characters per document, comfortably under the cap even with escapes

const toB64 = (bytes: Uint8Array): string => {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
};
const fromB64 = (s: string): Uint8Array => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

async function pipe(bytes: Uint8Array, stream: unknown): Promise<Uint8Array> {
  const s = stream as { writable: WritableStream; readable: ReadableStream };
  const w = s.writable.getWriter();
  void w.write(bytes as unknown as BufferSource).then(() => w.close());
  const buf = await new Response(s.readable).arrayBuffer();
  return new Uint8Array(buf);
}

const hasGzip = (): boolean => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined" && typeof Response !== "undefined";

const cut = (s: string): string[] => {
  const parts: string[] = [];
  for (let i = 0; i < s.length; i += PIECE) parts.push(s.slice(i, i + PIECE));
  return parts.length ? parts : [""];
};

export async function packSave(text: string): Promise<Packed> {
  const bytes = new TextEncoder().encode(text);
  if (hasGzip()) {
    try {
      return { enc: "gz", parts: cut(toB64(await pipe(bytes, new CompressionStream("gzip")))) };
    } catch {
      // fall through to raw
    }
  }
  return { enc: "raw", parts: cut(toB64(bytes)) };
}

export async function unpackSave(p: Packed): Promise<string> {
  const bytes = fromB64(p.parts.join(""));
  if (p.enc === "gz") {
    if (!hasGzip()) throw new Error("this browser can't open a compressed save");
    return new TextDecoder().decode(await pipe(bytes, new DecompressionStream("gzip")));
  }
  return new TextDecoder().decode(bytes);
}
