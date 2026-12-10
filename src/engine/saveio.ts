import type { Character, WorldState } from "../types";
import { SAVE_VERSION, parseSaveObject } from "./saveSchema";

// Moving a life between devices or browsers: the save becomes a block of text you can copy
// and paste. Plain JSON wrapped in base64 so it survives chat apps and notes.

const PREFIX = "BB2:";
const OLD_PREFIX = "BB1:"; // codes made before the overhaul still load
export type SavePayload = { character: Character; worldState: WorldState; screen: "home" | "gameover" };

const b64 = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
};
const unb64 = (s: string): string => {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
};

export function encodeSave(p: SavePayload): string {
  return PREFIX + b64(JSON.stringify({ v: SAVE_VERSION, ...p }));
}

export function decodeSave(text: string): { ok: true; payload: SavePayload } | { ok: false; error: string } {
  const t = text.trim().replace(/\s+/g, "");
  if (!t) return { ok: false, error: "Paste a save first." };
  try {
    const json = t.startsWith(PREFIX) ? unb64(t.slice(PREFIX.length)) : t.startsWith(OLD_PREFIX) ? unb64(t.slice(OLD_PREFIX.length)) : text.trim();
    const r = parseSaveObject(JSON.parse(json));
    if (!r.ok || !r.file.character) return { ok: false, error: "That doesn't look like a Better Bit save." };
    const f = r.file;
    return { ok: true, payload: { character: f.character as Character, worldState: f.worldState, screen: f.screen === "gameover" ? "gameover" : "home" } };
  } catch {
    return { ok: false, error: "That save is damaged or incomplete. Copy it again in full." };
  }
}
