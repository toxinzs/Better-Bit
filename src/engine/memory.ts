import { Character, Memory, MemoryCat } from "../types";

import { random } from "./rng";
// What you did stays done. Turning points are written down as memories, and consequence events
// (data/events/ripples.ts) look for them years later: the diploma you skipped, the money you
// never paid back, the partner you cheated on. Memories come from two places: log lines the
// engine already writes (matched below, like the headline notices) and a few yearly checks of
// the character's state.

let counter = 0;
const mid = (c: Character) => `m${c.age}-${counter++}-${random().toString(36).slice(2, 6)}`;

export function remember(c: Character, kind: string, text: string, cat: MemoryCat, opts: { who?: string; cause?: string; echo?: boolean; unique?: boolean } = {}): Memory {
  const list = (c.memories ??= []);
  const unique = opts.unique ?? true;
  const dup = list.find((m) => m.kind === kind && (unique || (m.age === c.age && m.who === opts.who)));
  if (dup) return dup;
  const m: Memory = { id: mid(c), kind, cat, age: c.age, text, who: opts.who, cause: opts.cause, echo: opts.echo };
  list.push(m);
  if (list.length > 160) list.shift();
  return m;
}

export const recall = (c: Character, kind: string): Memory | undefined => [...(c.memories ?? [])].reverse().find((m) => m.kind === kind);
export const has = (c: Character, kind: string): boolean => !!recall(c, kind);
export const ago = (c: Character, kind: string): number => {
  const m = recall(c, kind);
  return m ? c.age - m.age : Infinity;
};
// the latest unused memory of a kind that happened between minYears and maxYears ago
export function fresh(c: Character, kind: string, minYears: number, maxYears = 80): Memory | undefined {
  return [...(c.memories ?? [])].reverse().find((m) => m.kind === kind && !m.used && c.age - m.age >= minYears && c.age - m.age <= maxYears);
}

// ---------------------------------------------------------------- from the log

type Rule = { re: RegExp; kind: string; cat: MemoryCat; text: (m: RegExpExecArray, line: string) => string; who?: (m: RegExpExecArray) => string | undefined; unique?: boolean };

const RULES: Rule[] = [
  { re: /You dropped out of school\./, kind: "dropped_out", cat: "School", text: () => "Dropped out of school." },
  { re: /^You dropped out\. No qualification/, kind: "dropped_out_college", cat: "School", text: () => "Dropped out of college with nothing to show for it." },
  { re: /You were expelled/, kind: "expelled", cat: "School", text: () => "Expelled from school." },
  { re: /dismissed you for poor grades/, kind: "flunked_out", cat: "School", text: () => "Thrown out of university for poor grades." },
  { re: /You didn't earn enough credits to graduate/, kind: "no_diploma", cat: "School", text: () => "Left school without a diploma." },
  { re: /You graduated with your diploma\./, kind: "graduated_hs", cat: "School", text: () => "Graduated high school." },
  { re: /You were dismissed/, kind: "fired", cat: "Work", text: () => "Fired from a job." },
  { re: /redundancies and your role/, kind: "laid_off", cat: "Work", text: () => "Laid off." },
  { re: /^You quit your /, kind: "quit_job", cat: "Work", text: () => "Quit a job.", unique: false },
  { re: /^You opened .*, a /, kind: "started_business", cat: "Work", text: () => "Opened a business." },
  { re: /^(?!You ).+ went bankrupt\./, kind: "business_failed", cat: "Work", text: () => "A business you ran went under." },
  { re: /^You declared bankruptcy/, kind: "bankruptcy", cat: "Money", text: () => "Declared bankruptcy." },
  { re: /won the lottery/, kind: "lottery", cat: "Money", text: () => "Won the lottery." },
  { re: /You cheated, and got caught/, kind: "cheated_caught", cat: "Love", text: () => "Cheated, and got caught." },
  { re: /You cheated and got away with it/, kind: "cheated_free", cat: "Love", text: () => "Cheated and got away with it." },
  { re: /^You and (.+?) divorced/, kind: "divorced", cat: "Love", text: (m) => `Divorced ${m[1]}.`, who: (m) => m[1] },
  { re: /^You lent (.+?) \$[\d,]+\./, kind: "lent_money", cat: "Money", text: (m) => `Lent ${m[1]} money.`, who: (m) => m[1], unique: false },
  { re: /^You were arrested for /, kind: "arrested", cat: "Trouble", text: (_m, l) => l.replace(/ Bail is set.*$/, "").replace(/^You were /, "Was ") },
  { re: /You were released from prison/, kind: "released", cat: "Trouble", text: () => "Released from prison." },
  { re: /Your record was expunged/, kind: "expunged", cat: "Trouble", text: () => "Got your record wiped clean." },
  { re: /^You were deported/, kind: "deported", cat: "World", text: (_m, l) => l.replace(/^You were deported/, "Deported").replace(/ and sent back.*$/, "") + "." },
  { re: /You passed the test and took the oath/, kind: "citizen", cat: "World", text: () => "Became a citizen of a new country." },
  { re: /You overdosed/, kind: "overdose", cat: "Health", text: () => "Overdosed and woke up in hospital." },
  { re: /You realise you can't stop/, kind: "addicted", cat: "Health", text: () => "Got hooked on something." },
  { re: /completed rehab and quit|Three years clear|A year clean/, kind: "recovered", cat: "Health", text: () => "Got clean." },
  { re: /Something you posted is going around|It's snowballing/, kind: "scandal", cat: "Fame", text: () => "Something you posted blew up for the wrong reasons." },
  { re: /went viral, bringing in/, kind: "went_viral", cat: "Fame", text: () => "Went viral for the first time." },
];

export function harvestMemories(c: Character, from = 0): void {
  for (const line of c.yearLog.slice(from)) {
    for (const r of RULES) {
      const m = r.re.exec(line);
      if (!m) continue;
      remember(c, r.kind, r.text(m, line), r.cat, { who: r.who?.(m), unique: r.unique ?? true });
      break;
    }
  }
}

// ---------------------------------------------------------------- from the state, once a year

export function tickMemory(c: Character, nw: number): void {
  const partner = c.relationships.find((r) => r.type === "partner" && r.alive);
  if (c.hasCollegeDegree) remember(c, "degree", "Graduated from university.", "School");
  if (partner?.married) remember(c, "married", `Married ${partner.name}.`, "Love", { who: partner.name });
  const kids = c.relationships.filter((r) => r.type === "child" && r.status !== "placed");
  if (kids.length > 0) {
    remember(c, "became_parent", c.age < 21 ? "Became a parent very young." : "Became a parent.", "Family");
    if (c.age < 22 && !has(c, "young_parent")) remember(c, "young_parent", "Became a parent very young.", "Family");
  }
  if (c.criminalRecord) remember(c, "criminal_record", "Got a criminal record.", "Trouble");
  if ((c.jailYearsTotal ?? 0) > 0) remember(c, "served_time", "Served time behind bars.", "Trouble");
  if (c.job) remember(c, "first_job", `Started working as a ${c.job.title}.`, "Work");
  if (nw >= 1_000_000) remember(c, "millionaire", "Became a millionaire.", "Money");
  if (nw <= -25_000) remember(c, "deep_debt", "Fell deep into debt.", "Money");
  if (c.retired) remember(c, "retired", "Retired.", "Work");
  if ((c.social?.fame ?? 0) >= 40) remember(c, "famous", "Became properly famous.", "Fame");
  // a quiet way to stop a record from following you forever
  if (c.criminalRecord === false && has(c, "criminal_record") && !has(c, "expunged")) remember(c, "expunged", "Your record is clean again.", "Trouble");
}

export function memoriesByAge(c: Character): Memory[] {
  return [...(c.memories ?? [])].sort((a, b) => a.age - b.age);
}
