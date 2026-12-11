import type { ArcRecord, Character, EventChoice, LifeEvent, PendingDecision, Relationship } from "../types";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { noteHistory, tell } from "./personMemory";
import { remember } from "./memory";
import type { MemoryCat } from "../types";
import { personaOf, type Persona } from "./persona";
import { random } from "./rng";
import { randomInt } from "./util";
import { fillTokens } from "./conversations";

// Arcs (depth phase 2): a story between you and one person, told over years.
//
// An event is one popup and then it's gone. An arc is a thread: it starts (a friend lets you down),
// goes quiet, comes back two years later with a different question, and is settled one way or the
// other. Every beat is written into BOTH people's memory as a Moment ("the time you didn't come"),
// so the person page reads like a relationship and not a list of job changes.
//
// Two kinds, by design:
//  - ANCHORS are required every life. Each has a window of ages; if nothing else has started it by
//    the end of the window, the Director starts it. They are the spine: the best friend, the talk
//    with a parent, leaving home, the real conversation with a partner, the parent who tells you
//    something, the reckoning at the end.
//  - PURSUITS are things that happen if the people and the persona make it likely: a falling-out,
//    a favour. Nobody has to have them, but a deep life tends to.
// Content lives in data/arcs/*.ts and is plain data plus a few small functions.

export type ArcCtx = { c: Character; r: Relationship; a: ArcRecord; p: Persona; n: string };
export type ArcOutcome = {
  text: string; // what happened, shown after the choice
  moment?: { text: string; w: number; kind?: string; cat?: MemoryCat }; // written to both histories; w<0 is a grudge
  next?: string; // stage to move to; omit to end the arc here
  wait?: [number, number]; // years until that stage comes up
  level?: number; // change to the bond
  data?: Record<string, string | number | boolean>;
  outcome?: string; // a word for how it ended (kept on the record)
  apply?: (c: Character, r: Relationship) => void;
  chain?: (c: Character, r: Relationship) => LifeEvent | null; // a follow-up popup straight away (a wedding is several scenes in a day)
};
export type ArcChoice = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (x: ArcCtx) => ArcOutcome };
export type ArcStage = { text: (x: ArcCtx) => string; choices: (x: ArcCtx) => ArcChoice[] };
export type ArcDef = {
  key: string;
  name: string; // shown on the person page and in the Moments
  // an ANCHOR if present: the ages it must have started by
  anchor?: { from: number; by: number };
  // starts by itself the year after it becomes possible (a wedding after an engagement), without waiting for a pursuit slot
  eager?: boolean;
  who: (c: Character) => Relationship[]; // who it could be about
  weight?: (c: Character, r: Relationship, p: Persona) => number; // pursuits: how likely, per year, per candidate
  first: string;
  stages: Record<string, ArcStage>;
};

const REGISTRY: ArcDef[] = [];
export function registerArc(def: ArcDef): void {
  const at = REGISTRY.findIndex((d) => d.key === def.key);
  if (at >= 0) REGISTRY[at] = def;
  else REGISTRY.push(def);
}
export const arcDefs = (): ArcDef[] => REGISTRY;
export const arcDef = (key: string): ArcDef | undefined => REGISTRY.find((d) => d.key === key);

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id?: string) => c.relationships.find((x) => x.id === id);
const clamp100 = (n: number) => Math.max(0, Math.min(100, n));

// ---------------------------------------------------------------- state helpers

export const arcsOf = (c: Character): ArcRecord[] => (c.arcs ??= []);
export const arcStarted = (c: Character, key: string): ArcRecord | undefined => arcsOf(c).find((a) => a.key === key);
export const arcDoneWith = (c: Character, key: string, relId?: string): ArcRecord | undefined => arcsOf(c).find((a) => a.key === key && a.done && (!relId || a.relId === relId));
export const activeArcWith = (c: Character, relId: string): ArcRecord | undefined => arcsOf(c).find((a) => a.relId === relId && !a.done);
export const arcOutcome = (c: Character, key: string): string | undefined => arcStarted(c, key)?.outcome;

// A line in the shared history, written both as a memory they hold and (when it matters) one you do.
export function moment(c: Character, r: Relationship, kind: string, text: string, w: number, cat: MemoryCat = "Love"): void {
  tell(r, c.age, kind, text, w);
  if (Math.abs(w) < 1) noteHistory(r, c.age, text, "book");
  if (Math.abs(w) >= 2) remember(c, kind, text, cat, { who: r.name, unique: false });
}

// the parent's last word to you, if they ever said one (read by the funeral)
export function lastWordsFor(c: Character, r: Relationship): string | null {
  const a = arcsOf(c).find((x) => x.key === "unsaid" && x.relId === r.id && x.done && typeof x.data?.told === "string");
  return a ? String(a.data!.told) : null;
}

// ---------------------------------------------------------------- the yearly tick

const MAX_ACTIVE = 3;
const ANCHOR_RAMP = 0.34; // chance per year inside the window, rising to certain at the last year

function candidatesFor(c: Character, def: ArcDef): Relationship[] {
  return def
    .who(c)
    .filter((r) => r.alive && !r.hidden && !r.blocked && !r.order && r.status !== "placed" && !activeArcWith(c, r.id) && !arcDoneWith(c, def.key, r.id));
}

function pickBy<T>(items: T[], w: (x: T) => number): T | undefined {
  const total = items.reduce((t, x) => t + Math.max(0, w(x)), 0);
  if (total <= 0) return undefined;
  let roll = random() * total;
  for (const x of items) {
    roll -= Math.max(0, w(x));
    if (roll <= 0) return x;
  }
  return items[items.length - 1];
}

function begin(c: Character, def: ArcDef, r: Relationship): void {
  // a story with a classmate outlives the school year: they're a friend now (school.ts drops the rest)
  if (r.type === "classmate") r.type = "friend";
  arcsOf(c).push({ key: def.key, relId: r.id, stage: def.first, startedAge: c.age, nextAge: c.age });
}

export function tickArcs(c: Character): void {
  if (c.age < 5) return;
  const arcs = arcsOf(c);

  // people leave: an arc with someone who's gone ends where it stands
  for (const a of arcs) {
    if (a.done) continue;
    const r = rel(c, a.relId);
    if (!r || !r.alive) {
      a.done = true;
      a.outcome = a.outcome ?? "lost";
    }
  }

  const queued = (c.decisions ?? []).some((d) => d.kind === "arc");
  if (queued || c.arcAge === c.age) return;

  // 1. a story that has come due
  const due = arcs.find((a) => !a.done && a.nextAge <= c.age);
  if (due) {
    queueDecision(c, { kind: "arc", relId: due.relId, data: { key: due.key } });
    c.arcAge = c.age;
    return;
  }

  // 2. an anchor whose window is closing. Required beats outrank everything else.
  const open = arcs.filter((a) => !a.done).length;
  const anchors = REGISTRY.filter((d) => d.anchor && c.age >= d.anchor.from && c.age <= d.anchor.by && !arcStarted(c, d.key));
  for (const def of anchors) {
    const span = Math.max(1, def.anchor!.by - def.anchor!.from);
    const into = c.age - def.anchor!.from;
    const chance = c.age >= def.anchor!.by ? 1 : Math.min(0.95, ANCHOR_RAMP * (1 + into / span));
    if (random() > chance) continue;
    const pool = candidatesFor(c, def);
    const r = pickBy(pool, (x) => 10 + x.level / 4);
    if (!r) continue;
    begin(c, def, r);
    queueDecision(c, { kind: "arc", relId: r.id, data: { key: def.key } });
    c.arcAge = c.age;
    return;
  }

  // 2b. a story that is simply next (the wedding after the yes)
  for (const def of REGISTRY.filter((d) => d.eager)) {
    const r = candidatesFor(c, def)[0];
    if (!r || random() > 0.75) continue;
    begin(c, def, r);
    queueDecision(c, { kind: "arc", relId: r.id, data: { key: def.key } });
    c.arcAge = c.age;
    return;
  }

  // 3. a pursuit: only if there's room, and only sometimes
  if (open >= MAX_ACTIVE || c.initiativeAge === c.age) return;
  if (random() > 0.5) return;
  // the same kind of story doesn't come round again for a while
  const pursuits = REGISTRY.filter((d) => !d.anchor && d.weight && !arcs.some((a) => a.key === d.key && c.age - a.startedAge < 9));
  const options: { def: ArcDef; r: Relationship; w: number }[] = [];
  for (const def of pursuits) {
    for (const r of candidatesFor(c, def)) {
      const w = def.weight!(c, r, personaOf(r));
      if (w > 0) options.push({ def, r, w });
    }
  }
  const chosen = pickBy(options, (o) => o.w);
  if (!chosen || random() > 0.55) return;
  begin(c, chosen.def, chosen.r);
  queueDecision(c, { kind: "arc", relId: chosen.r.id, data: { key: chosen.def.key } });
  c.arcAge = c.age;
}

// ---------------------------------------------------------------- the popup

registerDecision("arc", (c, _w, d: PendingDecision) => {
  const key = String(d.data?.key ?? "");
  const def = arcDef(key);
  const r = rel(c, d.relId);
  const a = arcsOf(c).find((x) => x.key === key && x.relId === d.relId && !x.done);
  if (!def || !r || !a) return null;
  const stage = def.stages[a.stage];
  if (!stage) return null;
  const x: ArcCtx = { c, r, a, p: personaOf(r), n: first(r) };
  let result = "";
  const choices = stage.choices(x).map(
    (ch): EventChoice => ({
      label: fillTokens(ch.label, r),
      sublabel: ch.sublabel,
      tone: ch.tone,
      disabled: ch.disabled,
      effect: (cc) => {
        const rr = rel(cc, d.relId) ?? r;
        const aa = arcsOf(cc).find((y) => y.key === key && y.relId === d.relId && !y.done) ?? a;
        const out = ch.run({ c: cc, r: rr, a: aa, p: personaOf(rr), n: first(rr) });
        result = fillTokens(out.text, rr);
        if (out.level) rr.level = clamp100(rr.level + out.level);
        if (out.data) aa.data = { ...(aa.data ?? {}), ...out.data };
        if (out.apply) out.apply(cc, rr);
        if (out.moment) moment(cc, rr, out.moment.kind ?? `arc_${key}_${aa.stage}`, out.moment.text, out.moment.w, out.moment.cat ?? "Love");
        if (out.next && def.stages[out.next]) {
          aa.stage = out.next;
          const [lo, hi] = out.wait ?? [2, 4];
          aa.nextAge = cc.age + randomInt(lo, hi);
        } else {
          aa.done = true;
          aa.outcome = out.outcome ?? aa.outcome ?? "done";
        }
        if (out.outcome) aa.outcome = out.outcome;
        finishDecision(cc, d.id);
        return out.chain ? out.chain(cc, rr) ?? undefined : undefined;
      },
      resultText: () => result,
    }),
  );
  const ev: LifeEvent = {
    id: `arc-${key}-${a.stage}-${d.id}`,
    banner: { title: def.name, subtitle: `${first(r)} · ${r.type === "partner" ? "partner" : r.type}`, icon: "book" },
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => fillTokens(stage.text(x), r),
    choices,
  };
  return ev;
});

// the stories you've had with someone, for their page: [{name, state, line}]
export function storiesWith(c: Character, r: Relationship): { name: string; done: boolean; outcome?: string }[] {
  return arcsOf(c)
    .filter((a) => a.relId === r.id)
    .map((a) => ({ name: arcDef(a.key)?.name ?? a.key, done: !!a.done, outcome: a.outcome }));
}

// An anchor that never got to happen this life (no one it could have been about) is recorded rather
// than lost, so the sims can tell "skipped for want of anyone" from "never reached".
export function anchorsMissed(c: Character): string[] {
  return REGISTRY.filter((d) => d.anchor && c.age > d.anchor.by && !arcStarted(c, d.key)).map((d) => d.key);
}
