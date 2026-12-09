import { Character, EventChoice, LifeEvent, Prison, PrisonKind, WorldState } from "../types";
import { CrimeDef } from "../data/crimes";
import { registerDecision, queueDecision, finishDecision } from "./decisionQueue";
import { changeStat } from "./stats";
import { clamp, randomInt } from "./util";
import { livingIndex } from "./where";
import { money } from "./personMemory";
import { remember } from "./memory";
import { ageOf } from "./people";
import { ug, addRep, addHeat } from "./ugState";

// Life inside (v2.23). A sentence used to be a counter. Now it's years of choices: who you stand
// with, what you do with the time, who still shows up, and whether the parole board believes you.
// Release isn't an ending either: the world you left has moved on.

const li = (c: Character) => livingIndex(c.originRegion);
const eventFor = (id: string, text: string, choices: EventChoice[]): LifeEvent => ({ id, minAge: 0, maxAge: 999, who: "", logText: () => "", text: () => text, choices });
const rnd = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

export const KIND_LABEL: Record<PrisonKind, string> = { juvie: "Juvenile detention", county: "County jail", state: "State prison", max: "Maximum security" };

export type ProgramKey = "ged" | "trade" | "therapy" | "library" | "work";
export const PROGRAMS: Record<ProgramKey, { label: string; blurb: string }> = {
  ged: { label: "Finish your schooling", blurb: "A diploma, finally. Employers will notice." },
  trade: { label: "Learn a trade", blurb: "Welding, kitchens or carpentry. A skill to walk out with." },
  therapy: { label: "Counselling group", blurb: "Weekly, uncomfortable, and it helps." },
  library: { label: "The library", blurb: "Read your way through the shelves." },
  work: { label: "Work detail", blurb: "Laundry, kitchens, a few dollars a week." },
};

export function kindFor(years: number, juvenile: boolean, violent: boolean): PrisonKind {
  if (juvenile) return "juvie";
  if (years <= 1) return "county";
  if (years > 10 || (violent && years > 7)) return "max";
  return "state";
}

// ------------------------------------------------------------------ going in

export function startPrison(c: Character, years: number, crime: Pick<CrimeDef, "harm">, juvenile: boolean): void {
  const violent = (crime.harm ?? 0) >= 2;
  const u = ug(c);
  const kind = kindFor(years, juvenile, violent);
  c.inJail = true;
  c.jailYearsLeft = years;
  c.jailYearsTotal = years;
  c.job = null;
  c.partTime = null;
  c.prison = { kind, conduct: 60, rep: Math.round(u.rep / 2), gang: "none", programs: [], visits: 0, year: 0, violent };
  c.yearLog.push(`${KIND_LABEL[kind]}. ${years} year${years === 1 ? "" : "s"}. The door sounds exactly like you thought it would.`);
  remember(c, "went_inside", `Sent to ${KIND_LABEL[kind].toLowerCase()} for ${years} year${years === 1 ? "" : "s"}.`, "Trouble");
  // people on the outside feel it straight away
  for (const r of c.relationships) {
    if (!r.alive) continue;
    if (r.type === "partner") r.level = clamp(r.level - 8);
    else if (r.type === "child" || r.type === "mother" || r.type === "father") r.level = clamp(r.level - 5);
  }
  if (years >= 1) queueDecision(c, { kind: "jlGang" });
}

// ------------------------------------------------------------------ each year inside

export function tickPrison(c: Character, _world: WorldState): void {
  const p = c.prison;
  if (c.jailYearsLeft == null) return;
  c.jailYearsLeft -= 1;
  if (p) {
    p.year += 1;
    // conduct drifts with how you spend your time
    p.conduct = clamp(p.conduct + 2 + p.programs.length * 2 - (p.gang === "member" ? 4 : 0));
    // the people who still show up
    let shown = 0;
    for (const r of c.relationships) {
      if (!r.alive || r.status === "estranged" || r.status === "placed") continue;
      if (!["partner", "child", "mother", "father", "sibling"].includes(r.type)) continue;
      const chance = clamp((r.level - 20) / 100, 0.08, 0.75) * (p.kind === "max" ? 0.55 : 1);
      if (Math.random() < chance) {
        r.level = clamp(r.level + 2);
        if (shown < 2) c.yearLog.push(`${r.name.split(" ")[0]} came to visit.`);
        shown++;
      } else if (r.type === "partner") {
        r.level = clamp(r.level - 9);
        if (r.level < 22 && Math.random() < 0.45) {
          r.status = "estranged";
          r.married = false;
          c.yearLog.push(`${r.name.split(" ")[0]} wrote to say they can't wait any more. It was a kind letter, which made it worse.`);
          remember(c, "partner_left_inside", `${r.name} left while you were inside.`, "Love", { who: r.id });
        }
      } else if (r.type === "child") {
        r.level = clamp(r.level - 4);
      }
    }
    if (shown > 0) p.visits += 1;
    else if (c.relationships.some((r) => r.alive)) { changeStat(c, "happiness", -3, "Nobody came"); c.yearLog.push("Nobody came this year."); }
    if (p.gang === "member") addRep(c, 3);
    // good behaviour shaves time off
    if (p.conduct >= 80 && p.programs.length > 0 && c.jailYearsLeft > 1 && Math.random() < 0.2) {
      c.jailYearsLeft -= 1;
      c.yearLog.push("Good behaviour took a year off your sentence.");
    }
  }

  const served = (c.jailYearsTotal ?? 0) - c.jailYearsLeft;
  const eligible = c.jailYearsLeft > 0 && served >= (c.jailYearsTotal ?? 0) / 2 && (c.jailYearsTotal ?? 0) >= 2;

  if (c.jailYearsLeft <= 0) {
    releaseFromPrison(c, "served");
    return;
  }
  c.yearLog.push(`${c.jailYearsLeft} year${c.jailYearsLeft === 1 ? "" : "s"} left on your sentence.`);
  if (!p) return;

  // one thing happens inside each year
  if ((c.decisions ?? []).length > 0) return;
  if (eligible && p.deniedAge !== c.age) { queueDecision(c, { kind: "jlParole" }); return; }
  const r = Math.random();
  const open = (Object.keys(PROGRAMS) as ProgramKey[]).filter((k) => !p.programs.includes(k));
  if (r < 0.34 && p.kind !== "county" && open.length > 0) queueDecision(c, { kind: "jlProgram" });
  else if (r < 0.58) queueDecision(c, { kind: "jlFight" });
  else if (r < 0.7) queueDecision(c, { kind: "jlContra" });
  else if (r < 0.78 && !ug(c).informant) queueDecision(c, { kind: "jlInform" });
  else if (r < 0.9) queueDecision(c, { kind: "jlLetter" });
}

// ------------------------------------------------------------------ coming out

export function releaseFromPrison(c: Character, how: "served" | "parole"): void {
  const u = ug(c);
  const p = c.prison;
  const total = c.jailYearsTotal ?? 0;
  const served = Math.max(1, total - Math.max(0, c.jailYearsLeft ?? 0));
  u.timeServed += served;
  c.inJail = false;
  c.jailYearsLeft = undefined;
  c.jailYearsTotal = undefined;
  const juvenile = !!c.isJuvenileRecord;
  if (juvenile && Math.random() < 0.5) {
    c.onAnkleMonitor = true;
    c.monitorYearsLeft = randomInt(1, 2);
    c.yearLog.push("You were released from juvie, on an ankle monitor for now.");
  } else {
    c.yearLog.push(how === "parole" ? "You were released on parole." : "You walked out of the gate with a paper bag and a bus ticket.");
  }
  const years = Math.max(2, Math.min(6, Math.round(served / 2) + 1));
  c.reentry = { until: c.age + (juvenile ? 1 : years), officer: !juvenile && (how === "parole" || served >= 3), barrier: served >= 5 ? 2 : 1 };
  if (how === "parole" && !juvenile && Math.random() < 0.35 && !c.onAnkleMonitor) { c.onAnkleMonitor = true; c.monitorYearsLeft = 1; }
  c.money += Math.round(150 * li(c));
  c.stats.happiness = clamp(c.stats.happiness + 6);
  c.stress = clamp((c.stress ?? 25) - 6);
  // what the time was spent on stays with you
  if (p) {
    if (p.programs.includes("ged") && c.educationStage !== "graduated") c.educationStage = "graduated";
    if (p.programs.includes("library")) c.stats.smarts = clamp(c.stats.smarts + 3);
    if (p.programs.includes("trade")) c.stats.smarts = clamp(c.stats.smarts + 2);
    if (p.programs.includes("therapy")) u.guilt = Math.max(0, u.guilt - 20);
    if (p.gang === "member") u.rep = clamp(u.rep + 10, 0, 100);
    if (p.kind === "max" || p.violent) c.stats.health = clamp(c.stats.health - 4);
  }
  c.prison = p ? { ...p } : undefined;
  // anything still waiting for you inside stays inside
  c.decisions = (c.decisions ?? []).filter((d) => !d.kind.startsWith("jl"));
  remember(c, "released", `Released after ${served} year${served === 1 ? "" : "s"}.`, "Trouble");
  queueDecision(c, { kind: "rxFirst" });
}

// ------------------------------------------------------------------ afterwards

export function tickReentry(c: Character): void {
  const r = c.reentry;
  if (!r) return;
  const u = ug(c);
  if (r.officer && u.lastCrimeAge === c.age && Math.random() < 0.4) {
    const extra = randomInt(1, 3);
    c.reentry = undefined;
    c.yearLog.push("Your parole officer found out. It was a violation, and there wasn't a hearing worth the name.");
    startPrison(c, extra, { harm: 0 }, false);
    return;
  }
  if (c.age >= r.until) {
    c.reentry = undefined;
    c.yearLog.push(r.officer ? "Your parole ended. For the first time in years, nobody has to know where you are." : "The gap on your record is far enough behind you that people stop asking about it.");
    remember(c, "off_paper", "Finished with the system. It was behind you at last.", "Trouble");
  } else if (r.officer) {
    c.yearLog.push("You checked in with your parole officer again.");
  }
}

export const reentryBlocksJob = (c: Character) => !!c.reentry && c.age < c.reentry.until;

// ------------------------------------------------------------------ the decisions

const first = (n: string) => n.split(" ")[0];

registerDecision("jlGang", (c, _w, d) => {
  const p = c.prison;
  if (!p) return null;
  const u = ug(c);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  if (u.informant) {
    return eventFor(`jlgang-${d.id}`, `Word travelled faster than the bus did. On your first night someone you've never met says it quietly enough that the guard doesn't hear: they know what you did to your crew.`, [
      {
        label: "Ask for protective custody", sublabel: "Safe and alone",
        effect: (cc) => { if (cc.prison) { cc.prison.gang = "protected"; cc.prison.rep = 0; } changeStat(cc, "happiness", -6, "Locked in alone"); result = "They moved you to a unit with a lot of men who'd done something to deserve it. Nobody talks to anybody."; done(cc); },
        resultText: () => result,
      },
      {
        label: "Face it", sublabel: "Hope they're all talk", tone: "danger",
        effect: (cc) => { const hit = Math.random() < 0.55; if (hit) { changeStat(cc, "health", -28, "Attacked inside"); cc.prison && (cc.prison.rep = 0); result = "It was fast and it was in the shower block. You woke up in the infirmary with a lot of stitches and a very clear picture of how it's going to be."; } else { result = "They watched you for a week and then decided you weren't worth the extra time on their own sentences. You don't relax anyway."; } done(cc); },
        resultText: () => result,
      },
    ]);
  }
  return eventFor(`jlgang-${d.id}`, `${rnd(["The first night is mostly noise.", "Orientation took a day. The rest of it you pick up fast."])} By the second week you understand the block has a structure, and everyone is waiting to see where you fit into it.`, [
    {
      label: "Keep your head down", sublabel: "Do your time. Trust nobody.",
      effect: (cc) => { if (cc.prison) cc.prison.conduct = clamp(cc.prison.conduct + 6); result = "You said little, ate fast and looked at nobody too long. It was boring, in the best sense."; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Take the offer from the crew that approached you", sublabel: "Protection and a name. Strings come with it.",
      effect: (cc) => { if (cc.prison) { cc.prison.gang = "member"; cc.prison.rep = clamp(cc.prison.rep + 20); cc.prison.conduct = clamp(cc.prison.conduct - 10); } addRep(cc, 8); result = "Somebody put a hand on your shoulder and said you'd be fine. Nobody has asked you for anything yet. They will."; done(cc); },
      resultText: () => result, tone: "danger",
    },
    {
      label: "Ask for protective custody", sublabel: "Safer. Lonely. Quiet.",
      effect: (cc) => { if (cc.prison) { cc.prison.gang = "protected"; cc.prison.conduct = clamp(cc.prison.conduct + 4); cc.prison.rep = clamp(cc.prison.rep - 10); } changeStat(cc, "happiness", -4, "Isolated"); result = "The cell door is closed more than it's open. You know exactly how many bricks the wall is made of."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("jlFight", (c, _w, d) => {
  const p = c.prison;
  if (!p) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const member = p.gang === "member";
  const choices: EventChoice[] = [
    {
      label: "Fight back", sublabel: "You find out what you've got",
      effect: (cc) => {
        const pp = cc.prison;
        const odds = clamp(0.4 + (cc.stats.health - 50) / 200 + (pp?.rep ?? 0) / 250, 0.15, 0.8);
        if (Math.random() < odds) { if (pp) { pp.rep = clamp(pp.rep + 8); pp.conduct = clamp(pp.conduct - 10); } changeStat(cc, "health", -5, "A fight inside"); result = "He stopped before you did. The block remembered it, and so did a guard with a notebook."; }
        else { if (pp) { pp.rep = clamp(pp.rep - 4); pp.conduct = clamp(pp.conduct - 10); } changeStat(cc, "health", -16, "A fight inside"); result = "You hit the floor first and it didn't improve from there. Three days in the infirmary and a report with your name on it."; }
        done(cc);
      },
      resultText: () => result, tone: "danger",
    },
    {
      label: "Walk away", sublabel: "Cost: a bit of respect",
      effect: (cc) => { if (cc.prison) cc.prison.rep = clamp(cc.prison.rep - 6); changeStat(cc, "happiness", -3, "Backed down"); result = "You went the long way round. Everyone saw. Nothing happened, which is also a kind of price."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Tell a guard", sublabel: "Safe, and the word gets around",
      effect: (cc) => { if (cc.prison) { cc.prison.conduct = clamp(cc.prison.conduct + 5); cc.prison.rep = clamp(cc.prison.rep - 14); } result = "He got moved. Somebody else got a note about who'd talked. You're not sure whether that was worth it."; done(cc); },
      resultText: () => result,
    },
  ];
  if (member) choices.unshift({
    label: "Call your crew", sublabel: "They'll sort it. You'll owe them.",
    effect: (cc) => { if (cc.prison) { cc.prison.rep = clamp(cc.prison.rep + 6); cc.prison.conduct = clamp(cc.prison.conduct - 6); } addRep(cc, 4); result = "Two men stood at the end of the corridor and the problem simply went away. Someone will mention it later."; done(cc); },
    resultText: () => result,
  });
  return eventFor(`jlfight-${d.id}`, `A man on your block has decided you're his problem. It started with a look at chow and it's been building for a week.`, choices);
});

registerDecision("jlProgram", (c, _w, d) => {
  const p = c.prison;
  if (!p) return null;
  const open = (Object.keys(PROGRAMS) as ProgramKey[]).filter((k) => !p.programs.includes(k) && (k !== "ged" || c.educationStage !== "graduated" || c.age < 19));
  if (open.length === 0) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const pick = open.sort(() => Math.random() - 0.5).slice(0, 3);
  const choices: EventChoice[] = pick.map((k) => ({
    label: PROGRAMS[k].label, sublabel: PROGRAMS[k].blurb,
    effect: (cc: Character) => {
      const pp = cc.prison;
      if (!pp) return done(cc);
      pp.programs.push(k);
      pp.conduct = clamp(pp.conduct + 6);
      if (k === "ged") { cc.stats.smarts = clamp(cc.stats.smarts + 3); result = "Two evenings a week at a desk with a pencil you had to sign out. You are better at this than you thought."; }
      else if (k === "trade") { cc.stats.smarts = clamp(cc.stats.smarts + 2); result = "Your hands got useful. The instructor says that's what the outside wants from you now."; }
      else if (k === "therapy") { cc.stress = clamp((cc.stress ?? 25) - 15); ug(cc).guilt = Math.max(0, ug(cc).guilt - 20); changeStat(cc, "happiness", 4, "Talking"); result = "The circle of chairs was awful for about a month. Then somebody said something true and the room changed."; }
      else if (k === "library") { cc.stats.smarts = clamp(cc.stats.smarts + 5); result = "You read forty books. A few of them rearranged something in you."; }
      else { cc.money += Math.round(800 * li(cc)); result = `Laundry, mostly. ${money(800 * li(cc))} at the end of it, and a steady shape to the days.`; }
      done(cc);
    },
    resultText: () => result, tone: "good",
  }));
  choices.push({ label: "Pass", sublabel: "Just do the time", effect: (cc) => { result = "You let it go by. There's always next year, if next year feels different."; done(cc); }, resultText: () => result });
  return eventFor(`jlprog-${d.id}`, `The programme coordinator slides a sheet across the table. "There are places in a few things this term. The board looks at who bothered."`, choices);
});

registerDecision("jlContra", (c, _w, d) => {
  const p = c.prison;
  if (!p) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`jlcontra-${d.id}`, `Someone you've seen but never talked to leans on the rail. "You got people outside? There's a phone coming in. Doesn't have to be hard, just needs someone to hold it."`, [
    {
      label: "Hold it", sublabel: "Money on your books. Risk of more time.", tone: "danger",
      effect: (cc) => {
        const pp = cc.prison;
        if (Math.random() < 0.3) { cc.jailYearsLeft = (cc.jailYearsLeft ?? 0) + randomInt(1, 2); if (pp) pp.conduct = clamp(pp.conduct - 30); result = "They shook the cell down at six in the morning. It took four minutes. The extra time took longer to sink in."; }
        else { cc.money += Math.round(1200 * li(cc)); if (pp) pp.rep = clamp(pp.rep + 6); addRep(cc, 3); result = `It stayed in your mattress for three weeks. ${money(1200 * li(cc))} turned up on your books and a few people nodded at you after that.`; }
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Say no", sublabel: "You've got enough to lose",
      effect: (cc) => { result = "He shrugged like it didn't matter either way. It did, a little, to both of you."; done(cc); },
      resultText: () => result,
    },
    {
      label: "Report it", sublabel: "Good for the file, bad for the block",
      effect: (cc) => { if (cc.prison) { cc.prison.conduct = clamp(cc.prison.conduct + 8); cc.prison.rep = clamp(cc.prison.rep - 20); } result = "The guard wrote it down with an expression you couldn't read. It'll help with the board. It won't help with the yard."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("jlInform", (c, _w, d) => {
  if (!c.prison) return null;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  return eventFor(`jlinform-${d.id}`, `A guard stops you on the way back from chow. "You're not like these guys. Tell us what's moving on your block and I can make a year disappear."`, [
    {
      label: "Give them what they want", sublabel: "A year off. A target on your back.", tone: "danger",
      effect: (cc) => {
        const u = ug(cc);
        cc.jailYearsLeft = Math.max(1, (cc.jailYearsLeft ?? 1) - 1);
        u.informant = true; u.rep = Math.max(0, u.rep - 30);
        if (cc.prison) { cc.prison.rep = 0; cc.prison.gang = cc.prison.gang === "member" ? "none" : cc.prison.gang; }
        if (Math.random() < 0.4) { changeStat(cc, "health", -24, "Attacked inside"); result = "The paperwork was quick. So were they. It was a week before you could eat properly."; }
        else result = "A year came off the end of the sentence. Nobody has said anything yet, which is the part that keeps you awake.";
        done(cc);
      },
      resultText: () => result,
    },
    {
      label: "Say you don't know anything", sublabel: "Cost: the guard's goodwill",
      effect: (cc) => { if (cc.prison) cc.prison.conduct = clamp(cc.prison.conduct - 3); result = "\"Sure,\" he said, and wrote something down you couldn't see."; done(cc); },
      resultText: () => result, tone: "good",
    },
  ]);
});

registerDecision("jlLetter", (c, _w, d) => {
  const people = c.relationships.filter((r) => r.alive && ["partner", "child", "mother", "father", "sibling"].includes(r.type) && r.status !== "estranged");
  if (people.length === 0) return null;
  const who = people.sort((a, b) => b.level - a.level)[0];
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const n = first(who.name);
  const body = who.type === "child" ? `${n} sent a drawing. It's of the two of you outside, under a very yellow sun, with no wall.` : who.type === "partner" ? `A letter from ${n}. Two pages, the second one half crossed out and then written again.` : `${n} sent a letter. It's mostly about nothing, which is a kindness.`;
  return eventFor(`jlletter-${d.id}`, body, [
    {
      label: "Write back properly", sublabel: "It takes you a whole evening",
      effect: (cc) => { const r = cc.relationships.find((x) => x.id === who.id); if (r) r.level = clamp(r.level + 9); changeStat(cc, "happiness", 5, "A letter from home"); result = `You wrote four drafts. ${n} will keep the one you sent.`; done(cc); },
      resultText: () => result, tone: "good",
    },
    {
      label: "Leave it unanswered", sublabel: "You can't face it",
      effect: (cc) => { const r = cc.relationships.find((x) => x.id === who.id); if (r) r.level = clamp(r.level - 6); changeStat(cc, "happiness", -3, "Couldn't reply"); result = "It stayed on the shelf with the others. You told yourself you'd answer when there was something to say."; done(cc); },
      resultText: () => result,
    },
  ]);
});

registerDecision("jlParole", (c, _w, d) => {
  const p = c.prison;
  if (!p) return null;
  const u = ug(c);
  const base = clamp(0.2 + p.conduct / 250 + p.programs.length * 0.06 - u.priors * 0.05 - (p.violent ? 0.1 : 0) - (p.gang === "member" ? 0.08 : 0), 0.05, 0.85);
  const lawyerCost = Math.round(1500 * li(c));
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const decide = (cc: Character, bonus: number, win: string, lose: string) => {
    const ok = Math.random() < clamp(base + bonus, 0.03, 0.92);
    if (ok) { result = win; releaseFromPrison(cc, "parole"); }
    else { if (cc.prison) cc.prison.deniedAge = cc.age; changeStat(cc, "happiness", -8, "Parole denied"); result = lose; }
    done(cc);
  };
  const choices: EventChoice[] = [
    {
      label: "Speak honestly about what you did", sublabel: u.guilt >= 25 ? "You mean it, and it shows" : "It comes out stiffer than you'd like",
      effect: (cc) => decide(cc, u.guilt >= 25 ? 0.1 : 0.03, "They asked what you'd do differently, and you told them. Three weeks later the letter came: granted.", "The panel thanked you for your candour and denied it anyway. \"Not at this time.\" It's always not at this time."),
      resultText: () => result, tone: "good",
    },
    {
      label: `Hire a parole lawyer (${money(lawyerCost)})`, sublabel: "A firm hand on the file", disabled: c.money < lawyerCost,
      effect: (cc) => { cc.money -= lawyerCost; decide(cc, 0.2, "The lawyer put your whole record in order, the courses first. Granted.", "You paid for a very tidy denial. They said to come back next year."); },
      resultText: () => result,
    },
    {
      label: "Say what they want to hear", sublabel: "Backfires if your record's thin",
      effect: (cc) => decide(cc, (cc.prison?.conduct ?? 0) >= 60 ? 0.05 : -0.1, "You said all the right words in the right order. It worked.", "One of them put down her pen halfway through. You'd have known it was over even without the letter."),
      resultText: () => result,
    },
  ];
  return eventFor(`jlparole-${d.id}`, `Your parole hearing is this week. A panel of three, a table, a file with your name on it that's thicker than you expected. The odds, as best anyone can say, are ${base >= 0.55 ? "decent" : base >= 0.35 ? "even-ish" : "not great"}.`, choices);
});

registerDecision("rxFirst", (c, _w, d) => {
  const u = ug(c);
  const fam = c.relationships.find((r) => r.alive && ["partner", "mother", "father", "sibling"].includes(r.type) && r.level >= 30 && r.status !== "estranged");
  const hadHome = c.residence?.housing === "own" || (c.residence?.housing === "rent" && c.money >= 0);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const choices: EventChoice[] = [];
  if (hadHome) {
    choices.push({
      label: "Go home", sublabel: "Your place is still there",
      effect: (cc) => { result = "The key still worked. It smelled of dust and somebody else's attempt to keep the plants alive."; done(cc); },
      resultText: () => result, tone: "good",
    });
  }
  if (fam) {
    choices.push({
      label: `Stay with ${first(fam.name)}`, sublabel: "A room and a lot of careful conversation",
      effect: (cc) => { const r = cc.relationships.find((x) => x.id === fam.id); if (r) r.level = clamp(r.level + 6); if (cc.residence) { cc.residence.housing = "family"; cc.residence.rentKey = undefined; cc.residence.rent = undefined; cc.residence.arrears = 0; cc.residence.since = cc.age; } result = `${first(fam.name)} was at the gate. Neither of you said anything useful for the first hour.`; done(cc); },
      resultText: () => result, tone: "good",
    });
  }
  choices.push({
    label: "Take a halfway-house room", sublabel: "Cheap, strict, and a curfew",
    effect: (cc) => {
      const r = cc.residence;
      if (r) { r.housing = "rent"; r.rentKey = "share"; r.rent = Math.round(5000 * li(cc)); r.subsidy = true; r.arrears = 0; r.since = cc.age; }
      cc.job = { title: "Warehouse hand", salary: Math.round(23000 * li(cc)), kind: "fulltime", years: 0, company: { name: "Second Chance Logistics" }, perf: 55 } as any;
      result = "A narrow bed, a house manager with a clipboard, and a warehouse that will hire you because they have to.";
      done(cc);
    },
    resultText: () => result,
  });
  if (u.crew.length > 0 || u.rep >= 20 || c.prison?.gang === "member") {
    choices.push({
      label: "Take the call from your old crew", sublabel: "They've been waiting. They have money.", tone: "danger",
      effect: (cc) => { cc.money += Math.round(2500 * li(cc)); addRep(cc, 5); addHeat(cc, 4); result = "A car at the corner, a drive, a table with a plate of food you hadn't realised you wanted. \"Welcome back. We kept your share.\" Staying out of this will take effort."; done(cc); },
      resultText: () => result,
    });
  }
  return eventFor(`rxfirst-${d.id}`, `The gate shuts behind you. You have ${money(c.money)}, a bag, and no idea what to do with your hands. The world looks exactly the same and is nothing like it.`, choices);
});
