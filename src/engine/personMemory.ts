import { Character, HistoryEntry, PersonMem, Relationship } from "../types";
import { clamp } from "./util";
import { remember as remember_ } from "./memory";
import { MemoryCat } from "../types";

// What each person in your life remembers about you (v2.14). It's separate from your own
// Memories (engine/memory.ts): those are the turning points of YOUR life; these are the specific
// things THEY hold on to - the loan, the missed wedding, the time you showed up. People bring them
// up (initiative.ts), and they colour what a person will do for you (standing()).

const first = (r: Relationship) => r.name.split(" ")[0];
export const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

const MAX_MEM = 8;
const MAX_HISTORY = 60;

// A line in the shared history between you and them (shown on their page).
export function noteHistory(r: Relationship, age: number, text: string, icon?: string): void {
  const list = (r.history ??= []);
  if (list.some((h) => h.age === age && h.text === text)) return;
  const entry: HistoryEntry = { age, text, icon };
  list.push(entry);
  if (list.length > MAX_HISTORY) list.shift();
}

// Note something about the player. The same kind in the same year is only written once.
export function tell(r: Relationship, age: number, kind: string, text: string, w: number): PersonMem {
  const list = (r.mem ??= []);
  const dup = list.find((m) => m.kind === kind && m.age === age);
  if (dup) return dup;
  const m: PersonMem = { kind, age, text, w };
  list.push(m);
  if (Math.abs(w) >= 1) noteHistory(r, age, text, w > 0 ? "heart" : "sad");
  if (list.length > MAX_MEM) {
    // forget the faintest one first (never a fresh one)
    let faint = 0;
    for (let i = 1; i < list.length - 1; i++) if (Math.abs(list[i].w) < Math.abs(list[faint].w)) faint = i;
    list.splice(faint, 1);
  }
  return m;
}

export const memOf = (r: Relationship, kind: string): PersonMem | undefined => (r.mem ?? []).find((m) => m.kind === kind && !m.used);
export const hasMem = (r: Relationship, kind: string): boolean => !!memOf(r, kind);

// Mark things as dealt with (kept for the record, but nobody brings them up any more).
export function settle(r: Relationship, ...kinds: string[]): void {
  for (const m of r.mem ?? []) if (kinds.includes(m.kind)) m.used = true;
}

// How they feel about you overall, from what they remember. Roughly -10..+10.
export function standing(r: Relationship): number {
  return clamp((r.mem ?? []).reduce((t, m) => t + (m.used ? m.w * 0.3 : m.w), 0), -10, 10);
}

// the worst thing they haven't let go of
export function grudgeOf(r: Relationship, age?: number): PersonMem | undefined {
  // not one they've only just raised (they'll leave it a few years before bringing it up again)
  return [...(r.mem ?? [])].filter((m) => !m.used && m.w <= -2 && (age === undefined || m.raised === undefined || age - m.raised >= 6)).sort((a, b) => a.w - b.w)[0];
}

// the best thing they still think of you for
export function warmthOf(r: Relationship): PersonMem | undefined {
  return [...(r.mem ?? [])].filter((m) => !m.used && m.w >= 2).sort((a, b) => b.w - a.w)[0];
}

export function recordToTimeline(c: Character, r: Relationship, kind: string, text: string, cat: MemoryCat, cause?: string): void {
  remember_(c, kind, text, cat, { who: r.name, cause, echo: !!cause, unique: false });
}

export { first };
