import type { Character, EventChoice, Gender, LifeEvent, Relationship } from "../types";
import { addPerson, ageOf, randomGender, uid } from "./people";
import { newUnion } from "./union";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { personaOf, type Persona } from "./persona";
import { kidsStance } from "./family";
import { reaction, type Style } from "./styles";
import { maybeLearn } from "./knowing";
import { moment } from "./arcs";
import { tell, noteHistory } from "./personMemory";
import { changeStat } from "./stats";
import { romanceAllowed } from "./romanceRules";
import { fillTokens } from "./conversations";
import { randomFirstName, randomLastName } from "../data/names";

// Dating (the deep version). Nobody becomes your partner in one click any more: you meet
// someone (an app, a friend's set-up, work, a night out, chance), you go on dates, you find out who
// they are (and what you can't quite live with), and sooner or later somebody has to ask what
// you are. Everything is read off the persona, so the same date goes differently with different people.

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);

export const isCourting = (r: Relationship): boolean => !!r.courtship && r.alive && r.type !== "partner" && r.type !== "ex";
export const courting = (c: Character): Relationship[] => c.relationships.filter(isCourting);
export const hasPartner = (c: Character): boolean => c.relationships.some((r) => r.type === "partner" && r.alive);

// ------------------------------------------------------------------ spark & compatibility

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// How well their life and yours would fit, from what's true about you right now. Hidden: it shows
// up as how the dates feel and as things you notice, never as a number.
export function compat(c: Character, r: Relationship): number {
  const p = personaOf(r);
  let x = 0;
  const { stance } = kidsStance(r);
  const plan = c.familyPlan?.plan;
  if (plan === "never" && stance === "wants") x -= 8;
  else if (plan && plan !== "never" && plan !== "open" && stance === "doesnt") x -= 8;
  else if ((plan === "never" && stance === "doesnt") || ((plan === "trying" || plan === "adopt") && stance === "wants")) x += 4;
  const hasKid = c.relationships.some((k) => k.type === "child" && k.alive && k.status !== "placed");
  if (hasKid && p.values.includes("freedom")) x -= 5;
  if (hasKid && p.values.includes("family")) x += 5;
  if (p.values.includes("ambition")) x += c.job && (c.job.rung ?? 0) >= 2 ? 4 : !c.job && c.age >= 24 ? -4 : 0;
  if (p.values.includes("money")) x += c.money < 500 ? -5 : c.money > 50000 ? 4 : 0;
  if (p.values.includes("fun") && (c.stress ?? 0) >= 65) x -= 4;
  const gap = Math.abs(ageOf(c, r) - c.age);
  if (gap > 10) x -= 6; else if (gap > 6) x -= 3;
  x += (c.stats.looks - 50) / 10;
  return clamp(x, -18, 18);
}

export function baseSpark(c: Character, r: Relationship): number {
  return Math.round(clamp(30 + (hash(r.id + c.lastName) % 35) + compat(c, r), 8, 92));
}

export const feeling = (spark: number): string => (spark >= 75 ? "Electric" : spark >= 60 ? "Warm" : spark >= 45 ? "Pleasant" : spark >= 30 ? "Uncertain" : "Flat");

// ------------------------------------------------------------------ what you notice

type Flag = { text: string; good: boolean };

// What this person is like on a date, as small things you could notice. Which of them they show
// is up to them (persona); whether you see them is up to you (the dates).
export function flagPool(r: Relationship): Flag[] {
  const p = personaOf(r);
  const out: Flag[] = [];
  const t = p.temper;
  if (t === "volatile") out.push({ text: "snapped at the waiter over a tiny mistake", good: false });
  if (t === "proud") out.push({ text: "talked about themselves for ten minutes without a breath", good: false });
  if (t === "guarded") out.push({ text: "kept the whole evening at arm's length", good: false });
  if (t === "anxious") out.push({ text: "checked their phone constantly, apologising each time", good: false });
  if (t === "generous") out.push({ text: "quietly paid for a stranger's coffee on the way out", good: true });
  if (t === "steady") out.push({ text: "was exactly the same person to the staff as they were to you", good: true });
  if (p.conflict === "keeps score") out.push({ text: "mentioned, twice, what they'd paid for", good: false });
  if (p.conflict === "smooths") out.push({ text: "noticed you were nervous and made it easy", good: true });
  if (p.conflict === "confronts") out.push({ text: "told you plainly what they were looking for", good: true });
  if (p.conflict === "withdraws") out.push({ text: "went very quiet when you asked something real", good: false });
  for (const v of p.values) {
    if (v === "honesty") out.push({ text: "told you something true, without being asked", good: true });
    if (v === "fun") out.push({ text: "turned a mediocre evening into a great one", good: true });
    if (v === "family") out.push({ text: "talked about their sister with real warmth", good: true });
    if (v === "money") out.push({ text: "knew the price of absolutely everything", good: false });
    if (v === "ambition") out.push({ text: "checked their email at the table", good: false });
    if (v === "loyalty") out.push({ text: "is still best friends with someone from primary school", good: true });
    if (v === "freedom") out.push({ text: "said they were \"not looking for anything serious\", and stayed anyway", good: false });
    if (v === "faith") out.push({ text: "was kind in a way that asked for nothing back", good: true });
  }
  return out;
}

export const unnoticed = (r: Relationship): Flag[] => flagPool(r).filter((f) => !(r.noticed ?? []).includes(`${f.good ? "+" : "-"} ${f.text}`));
export const noticedList = (r: Relationship): Flag[] => (r.noticed ?? []).map((x) => ({ good: x.startsWith("+"), text: x.slice(2) }));

// ------------------------------------------------------------------ starting something

export type Via = NonNullable<Relationship["courtship"]>["via"];

export function startCourtship(c: Character, r: Relationship, via: Via, setUpBy?: string): void {
  if (r.type === "classmate") r.type = "friend";
  r.courtship = { stage: "talking", dates: 0, spark: baseSpark(c, r), since: c.age, seen: c.age, via, setUpBy };
  if (via === "friend" && setUpBy) r.courtship.spark = clamp(r.courtship.spark + 8, 8, 95); // a friend vouched for them
}

// somebody you haven't met before: a real person with a persona, not yet on your list
export type Prospect = { rel: Relationship; bio: string; job: string; appeal: number; tell: string };

const JOBS = ["Nurse", "Electrician", "Teacher", "Graphic designer", "Chef", "Accountant", "Paramedic", "Software developer", "Bartender", "Architect", "Mechanic", "Librarian", "Photographer", "Physio", "Journalist"];

const BIO: Record<string, string[]> = {
  loyalty: ["Looking for someone who shows up.", "Old-fashioned about the important things."],
  ambition: ["Working on something big. Say hi if you can keep up.", "Busy, but I make time for the right person."],
  freedom: ["Never in one place for long. Looking for a travel buddy.", "Spontaneous plans only."],
  family: ["Close with my family. Looking for something real.", "Want a house with noise in it, eventually."],
  money: ["Good with money. Ask me about my spreadsheet.", "Stable, sensible, fun in moderation."],
  honesty: ["I'll tell you what I think. Gently, mostly.", "No games. Ask me anything."],
  fun: ["Here for a good time and a long one.", "Karaoke is non-negotiable."],
  faith: ["Believe in good things coming to good people.", "Quiet, kind, a little bit old soul."],
};

export function makeProspect(c: Character, opts: { minAge?: number; maxAge?: number } = {}): Prospect {
  const gender: Gender = randomGender();
  const age = clamp(c.age + randomInt(-5, 6), opts.minAge ?? 18, opts.maxAge ?? 95);
  const rel0 = (() => {
    const tmp: Character = { ...c, relationships: [] } as Character;
    return addPerson(tmp, {
      type: "friend",
      age,
      gender,
      name: `${randomFirstName(gender, c.originRegion)} ${randomLastName(c.originRegion)}`,
      level: 30,
    });
  })();
  const pe = personaOf(rel0);
  const bio = BIO[pe.values[0]][hash(rel0.id) % 2];
  return {
    rel: rel0,
    bio,
    job: JOBS[hash(rel0.id) % JOBS.length],
    appeal: clamp(Math.round(randomInt(40, 90) + (c.stats.looks - 50) / 8), 25, 98),
    tell: pe.temper === "guarded" ? "Barely any photos" : pe.temper === "proud" ? "Six gym selfies" : pe.temper === "generous" ? "A photo with a rescue dog" : pe.temper === "anxious" ? "Bio edited three times" : pe.temper === "volatile" ? "Intense eye contact in every picture" : "A tidy, friendly profile",
  };
}

export function bringIn(c: Character, p: Prospect, via: Via, setUpBy?: string): Relationship {
  const r: Relationship = JSON.parse(JSON.stringify(p.rel)); // the prospect lives on in the menu; the person you meet is a copy
  r.job = p.job;
  r.level = 40;
  r.met = c.age;
  c.relationships.push(r);
  startCourtship(c, r, via, setUpBy);
  return r;
}

// ------------------------------------------------------------------ the date itself

export type DateSetting = { name: string; cost: number; hap?: number; blurb?: string };

type Beat = { label: string; sublabel?: string; style: Style; line: string };

const OPENERS: Beat[] = [
  { label: "Ask about them", sublabel: "Listen properly", style: "listen", line: "You asked, and then you shut up and let the answer be as long as it needed to be." },
  { label: "Tell them something real about you", sublabel: "Be honest", style: "honest", line: "You told them something you don't usually say on a first date." },
  { label: "Make them laugh", sublabel: "Go for the joke", style: "joke", line: "You went for the joke, and let it hang there for a second." },
  { label: "Flirt a little", sublabel: "Tease", style: "tease", line: "You let the conversation tip a little, just to see which way it went." },
];

function sparkMove(rx: { m: number }, base = 3): number {
  return Math.round(rx.m * base);
}

// A date as three short scenes. It runs for a courtship, or for the first outing with someone new.
export function buildDateScene(c: Character, r: Relationship, setting?: DateSetting, onDone?: (cc: Character, rr: Relationship) => void): LifeEvent {
  const n = first(r);
  const p = personaOf(r);
  const first1 = (r.courtship?.dates ?? 0) === 0;
  const where = setting?.name ? ` at ${setting.name.charAt(0).toLowerCase()}${setting.name.slice(1)}` : "";
  let recap = "";
  const cost = setting?.cost ?? 0;
  const log: string[] = [];

  // mutate a live courtship with a spark change and a line
  const nudge = (cc: Character, rr: Relationship, d: number) => {
    if (rr.courtship) rr.courtship.spark = clamp(rr.courtship.spark + d, 0, 100);
  };

  const beat1: LifeEvent = {
    id: uid("date1"),
    minAge: 0,
    maxAge: 999,
    who: r.id,
    logText: () => "",
    text: () => fillTokens(
      `${first1 ? `Your first date with ${n}${where}.` : `Another evening with ${n}${where}.`} ${p.temper === "anxious" ? `${n} arrives a few minutes early and is trying hard to look relaxed.` : p.temper === "proud" ? `${n} is already holding court by the time you sit down.` : p.temper === "guarded" ? `${n} is pleasant and hard to read.` : p.temper === "generous" ? `${n} greets you like you've known each other for years.` : p.temper === "volatile" ? `${n} is electric, and a little unpredictable.` : `${n} is easy company from the first minute.`} The conversation has to start somewhere.`,
      r,
    ),
    choices: OPENERS.map((o): EventChoice => ({
      label: o.label,
      sublabel: o.sublabel,
      disabled: false,
      effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        cc.money = Math.max(0, cc.money - cost);
        const rx = reaction(rr, o.style, random());
        const d = sparkMove(rx);
        nudge(cc, rr, d);
        const learned = o.style === "listen" || o.style === "honest" ? maybeLearn(cc, rr, 0.55) : random() < 0.2 ? maybeLearn(cc, rr, 1) : null;
        recap = fillTokens(`${o.line} ${rx.line}${learned ? ` ${learned}` : ""}`, rr).replace(/\s+/g, " ").trim();
        log.push(recap);
        return beat2(cc, rr);
      },
      resultText: () => recap,
    })),
  };

  // the moment a small thing about them shows
  function beat2(cc: Character, rr: Relationship): LifeEvent {
    const pool = unnoticed(rr);
    const flag = pool.length ? pool[Math.floor(random() * pool.length)] : null;
    let r2 = "";
    return {
      id: uid("date2"),
      minAge: 0,
      maxAge: 999,
      who: r.id,
      logText: () => "",
      text: () =>
        fillTokens(
          flag
            ? `${recap} Somewhere around the second drink, you notice something: ${n} ${flag.text}.`
            : `${recap} The evening settles into something comfortable. There's nothing new to find out tonight, which is its own kind of answer.`,
          rr,
        ),
      choices: flag
        ? [
            { label: flag.good ? "Smile, and take note" : "Let it go", sublabel: flag.good ? "A good sign" : "Everyone has off nights", effect: (c2) => { const x = rel(c2, r.id) ?? rr; (x.noticed ??= []).push(`${flag.good ? "+" : "-"} ${flag.text}`); nudge(c2, x, flag.good ? 5 : -3); r2 = flag.good ? `You tucked it away. It's the kind of thing that stays with you.` : `You let it go. You noticed it, though, and you'll remember you did.`; log.push(r2); return beat3(c2, x, r2); }, resultText: () => r2 },
            { label: flag.good ? "Say something about it" : "Say something about it", sublabel: "Honest, and a little risky", effect: (c2) => { const x = rel(c2, r.id) ?? rr; (x.noticed ??= []).push(`${flag.good ? "+" : "-"} ${flag.text}`); const rx = reaction(x, "honest", random()); const good = rx.m >= 0; nudge(c2, x, flag.good ? 6 : good ? 4 : -7); r2 = flag.good ? `You said so. ${first(x)} looked pleased and slightly caught out.` : good ? `You said it, kindly. ${first(x)} took it better than you'd feared. It made you trust ${fillTokens("{him}", x)} more.` : `You said it. ${first(x)} did not take it well, and the evening cooled by a few degrees.`; log.push(r2); return beat3(c2, x, r2); }, resultText: () => r2 },
            { label: "Change the subject", sublabel: "Not tonight", effect: (c2) => { const x = rel(c2, r.id) ?? rr; r2 = `You moved the conversation on. It stayed in the back of your mind.`; log.push(r2); return beat3(c2, x, r2); }, resultText: () => r2 },
          ]
        : [{ label: "Enjoy it", effect: (c2) => { const x = rel(c2, r.id) ?? rr; nudge(c2, x, 2); r2 = `You enjoyed it, simply.`; log.push(r2); return beat3(c2, x, r2); }, resultText: () => r2 }],
    };
  }

  // how the night ends
  function beat3(cc: Character, rr: Relationship, prev: string): LifeEvent {
    let r3 = "";
    const adult = c.age >= 18 && ageOf(c, rr) >= 18;
    const finish = (c2: Character, x: Relationship, text: string, again: boolean) => {
      if (x.courtship) {
        x.courtship.dates += 1;
        x.courtship.seen = c2.age;
        x.courtship.stage = x.courtship.dates >= 2 ? "dating" : "talking";
        if (!again) x.courtship.spark = clamp(x.courtship.spark - 10, 0, 100);
      }
      x.dates = (x.dates ?? 0) + 1;
      x.level = clamp(x.level + Math.round(((x.courtship?.spark ?? 50) - 45) / 7));
      changeStat(c2, "happiness", (x.courtship?.spark ?? 50) >= 55 ? 4 : 1, `A date with ${first(x)}`);
      if (setting?.hap) changeStat(c2, "happiness", setting.hap, setting.name);
      r3 = `${text}  ${x.courtship ? `${feeling(x.courtship.spark)} between you (${x.courtship.dates} ${x.courtship.dates === 1 ? "date" : "dates"}).` : ""}${cost > 0 ? ` (-$${cost})` : ""}`;
      if (x.courtship?.setUpBy) {
        const friend = rel(c2, x.courtship.setUpBy);
        if (friend && x.courtship.dates === 1) {
          friend.level = clamp(friend.level + (x.courtship.spark >= 55 ? 3 : x.courtship.spark < 35 ? -2 : 0));
          if (x.courtship.spark < 35) r3 += ` ${first(friend)} has been apologising by text all evening.`;
        }
      }
      onDone?.(c2, x);
      const ended = x.courtship && x.courtship.spark <= 12;
      if (ended) endCourtship(c2, x, "fizzled");
      return r3;
    };
    return {
      id: uid("date3"),
      minAge: 0,
      maxAge: 999,
      who: r.id,
      logText: () => "",
      text: () => fillTokens(`${prev} The bill comes, the restaurant empties, and then you're on the pavement and neither of you has said what happens now.`, rr),
      choices: [
        { label: "Suggest seeing each other again", sublabel: "Say it plainly", tone: "good", effect: (c2) => { const x = rel(c2, r.id) ?? rr; const yes = (x.courtship?.spark ?? 50) >= 42; nudge(c2, x, yes ? 3 : -2); finish(c2, x, yes ? `"I'd like that," ${first(x)} said, immediately. You both pretended not to grin.` : `${first(x)} said "maybe", in the voice that means no. You smiled anyway.`, yes); }, resultText: () => r3 },
        ...(adult && romanceAllowed(c, rr) ? [{ label: "Kiss them goodnight", sublabel: (rr.courtship?.dates ?? 0) === 0 ? "Bold, on a first date" : "If it feels right", effect: (c2: Character) => { const x = rel(c2, r.id) ?? rr; const sp = x.courtship?.spark ?? 50; const bold = (x.courtship?.dates ?? 0) === 0; const wants = sp >= (bold ? 62 : 52) - (personaOf(x).temper === "guarded" ? -8 : 0); if (wants) { x.kissed = true; nudge(c2, x, 6); finish(c2, x, `It was a good kiss. ${first(x)} held on a second longer than strictly necessary.`, true); } else { nudge(c2, x, -6); finish(c2, x, `${first(x)} stepped back, kindly. "Not tonight." It was handled gracefully, and it still stung.`, sp >= 40); } }, resultText: () => r3 } as EventChoice] : []),
        { label: "Walk them home", sublabel: "Take your time", effect: (c2) => { const x = rel(c2, r.id) ?? rr; nudge(c2, x, 1); finish(c2, x, `You walked ${first(x)} home the long way, and said goodnight at the door like it was nothing.`, true); }, resultText: () => r3 },
        { label: "Say you had a nice time, and leave it there", sublabel: "Not feeling it", effect: (c2) => { const x = rel(c2, r.id) ?? rr; nudge(c2, x, -14); finish(c2, x, `You said you'd had a lovely evening. You both knew what the lovely evening was for.`, false); }, resultText: () => r3 },
      ],
    };
  }

  return beat1;
}

// ------------------------------------------------------------------ the middle of it

export function endCourtship(c: Character, r: Relationship, how: "fizzled" | "you" | "they" | "ghosted"): string {
  const n = first(r);
  r.courtship = undefined;
  r.level = clamp(r.level - (how === "ghosted" ? 12 : how === "they" ? 6 : 2));
  const line = how === "fizzled" ? `It fizzled out with ${n}. Nobody had to say anything.` : how === "you" ? `You told ${n} you weren't feeling it. ${first(r)} took it well, mostly.` : how === "they" ? `${n} told you it wasn't working. It was kind, and it was final.` : `${n} stopped replying. That's that.`;
  if (how !== "fizzled") tell(r, c.age, "dating_ended", line, how === "ghosted" ? -2 : -1);
  noteHistory(r, c.age, line, "heart");
  return line;
}

// How likely they are to say yes to being exclusive (0-1).
export function readiness(c: Character, r: Relationship): number {
  const p: Persona = personaOf(r);
  const spark = r.courtship?.spark ?? 50;
  let x = 0.2 + spark / 120;
  if (p.values.includes("freedom") || p.values.includes("ambition")) x -= 0.1;
  if (p.values.includes("loyalty") || p.values.includes("family") || p.values.includes("faith")) x += 0.1;
  if (p.temper === "guarded") x -= 0.06;
  x += (compat(c, r) / 18) * 0.1;
  return clamp(x, 0.05, 0.95);
}

export function makeOfficial(c: Character, r: Relationship): void {
  const n = first(r);
  r.type = "partner";
  r.level = clamp(Math.max(r.level, 58) + 5);
  r.dates = Math.max(r.dates ?? 0, r.courtship?.dates ?? 0);
  r.kissed = r.kissed ?? (ageOf(c, r) >= 18 && c.age >= 18);
  const spark = r.courtship?.spark ?? 55;
  r.courtship = undefined;
  if (c.age >= 18 && ageOf(c, r) >= 18) newUnion(c, r);
  moment(c, r, "became_official", `You and ${n} became official.`, 3);
  changeStat(c, "happiness", 12, `Being with ${n}`);
  // anyone else you were seeing hears about it
  for (const o of courting(c)) {
    if (o.id === r.id) continue;
    const m = first(o);
    endCourtship(c, o, "you");
    c.yearLog.push(`You let ${m} know you'd met someone. It was an awkward text to send.`);
  }
  void spark;
}

// the yearly tick: every courtship either moves or cools
export function datingTick(c: Character): void {
  if (hasPartner(c)) {
    // you can't be seeing people on the side without it meaning something else; they drift
    for (const r of courting(c)) r.courtship = undefined;
    return;
  }
  for (const r of courting(c)) {
    const cs = r.courtship!;
    const yearsIn = c.age - cs.since;
    // the year you haven't seen them, the spark goes
    const seenThisYear = (cs.seen ?? cs.since) >= c.age - 1;
    if (!seenThisYear) {
      cs.spark = clamp(cs.spark - 9, 0, 100);
      if (cs.spark < 25 || yearsIn >= 3) {
        const line = endCourtship(c, r, random() < 0.5 ? "ghosted" : "fizzled");
        c.yearLog.push(line);
      }
    }
  }
}

export function friendsToIntroduce(c: Character): Relationship[] {
  return c.relationships.filter((r) => r.alive && r.type === "friend" && !r.courtship && r.level >= 45 && ageOf(c, r) >= 20 && !r.blocked);
}

// ------------------------------------------------------------------ the ways you meet someone

const COFFEE: DateSetting = { name: "Coffee", cost: 12, hap: 1 };

// message someone from the app: they may or may not be interested
export function approachProspect(c: Character, p: Prospect): LifeEvent | null {
  if (c.age < 18) { c.yearLog.push("You're too young for that."); return null; }
  if (hasPartner(c)) { c.yearLog.push("You're already seeing someone."); return null; }
  const chance = clamp(0.3 + p.appeal / 150 + (c.social ? c.social.fame / 500 : 0), 0.2, 0.9);
  if (random() >= chance) {
    changeStat(c, "happiness", -2, "No reply");
    c.yearLog.push(`You messaged ${first(p.rel)}. A day passed, then three, and nothing came back.`);
    return null;
  }
  const r = bringIn(c, p, "app");
  c.yearLog.push(`You matched with ${first(r)}. Coffee on Saturday.`);
  return buildDateScene(c, r, COFFEE);
}

// a friend who vouches for someone: better odds, and a friend who'll want to know how it went
export function setUpByFriend(c: Character, friend: Relationship): LifeEvent | null {
  if (c.age < 18) return null;
  if (hasPartner(c)) { c.yearLog.push("You're already seeing someone."); return null; }
  const p = makeProspect(c);
  const r = bringIn(c, p, "friend", friend.id);
  friend.level = clamp(friend.level + 2);
  c.yearLog.push(`${first(friend)} set you up with ${first(r)}. "Trust me," ${first(friend)} said.`);
  return buildDateScene(c, r, { name: "Dinner, set up by a friend", cost: 40, hap: 1 });
}

export function blindDateEvent(c: Character): LifeEvent | null {
  if (c.age < 18) return null;
  if (hasPartner(c)) { c.yearLog.push("You're already seeing someone."); return null; }
  const p = makeProspect(c);
  const r = bringIn(c, p, "chance");
  r.courtship!.spark = clamp(r.courtship!.spark - 6, 8, 90); // a stranger from nowhere: nobody has vouched for them
  return buildDateScene(c, r, { name: "A blind date", cost: 30, hap: 1 });
}

// Someone catches your eye. Whether it goes anywhere is a different question.
export function meetSomeoneEvent(c: Character, via: Via = "chance", where = ""): LifeEvent {
  const p = makeProspect(c);
  const n = first(p.rel);
  let result = "";
  return {
    id: uid("meet"),
    minAge: 0,
    maxAge: 999,
    logText: () => "",
    text: () => `${where || "Out of nowhere,"} you notice ${n}. ${p.bio.replace(/\.$/, "")}, you'd guess, from the way they carry themselves. ${n} glances up, and then, a moment later, glances up again.`,
    choices: [
      {
        label: "Walk over and say hello",
        sublabel: "Be brave",
        tone: "good",
        effect: (cc) => {
          const chance = clamp(0.4 + (cc.stats.looks - 40) / 200 + (personaOf(p.rel).temper === "guarded" ? -0.1 : 0), 0.2, 0.85);
          if (random() < chance) {
            const r = bringIn(cc, p, via);
            result = `You said hello. ${n} smiled, and you ended up swapping numbers.`;
            return buildDateScene(cc, r, { name: "A first date", cost: 20, hap: 1 });
          }
          changeStat(cc, "happiness", -2, "A polite no");
          result = `You said hello. ${n} was kind about it and not interested. You're allowed to survive that.`;
        },
        resultText: () => result,
      },
      { label: "Smile and see what happens", effect: (cc) => { if (random() < 0.3) { bringIn(cc, p, via); result = `${n} walked over to you, in the end. You swapped numbers.`; } else result = `You smiled. ${n} smiled back, and then the moment passed.`; }, resultText: () => result },
      { label: "Let it go", effect: () => { result = `You let it go. You'll wonder, occasionally.`; }, resultText: () => result },
    ],
  };
}
