import type { Character, LifeEvent, Relationship } from "../types";
import { ageOf } from "./people";
import { clamp } from "./util";
import { random } from "./rng";
import { personaOf, type Value } from "./persona";
import { situationOf, type Tag } from "./situation";
import { maybeLearn } from "./knowing";
import { settle, tell, noteHistory } from "./personMemory";
import { moment } from "./arcs";
import { changeStat } from "./stats";
import { livingIndex, inflation } from "./where";
import { bumpGpa } from "./school";
import { scene, type Opt } from "./deeds";

// Asking for advice, doing someone a favour and asking one back (interactions overhaul, part 2).
// Each one starts with a real question - what do you want advice about, what do they need, what do
// you need from them - and the answer depends on who they are (persona), what is going on with them
// (situation) and what stands between you (bond, favour, money owed).

const first = (r: Relationship) => r.name.split(" ")[0];
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const bump = (r: Relationship, n: number) => { r.level = clamp(r.level + Math.round(n)); };
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const has = (r: Relationship, t: string) => (r.traits ?? []).includes(t);
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];

// ------------------------------------------------------------------ advice

type Topic = "money" | "work" | "love" | "feelings";

// How good is this person at this subject? 0.5 (half-useful) .. 1.5 (exactly the right person).
function expertise(c: Character, r: Relationship, topic: Topic): number {
  const t = situationOf(c, r);
  let x = 1;
  const age = ageOf(c, r);
  if (topic === "work") {
    if (r.type === "coworker" || r.type === "teacher") x += 0.4;
    if (t.has("jobless")) x -= 0.4;
    if (t.has("retired") || age >= 50) x += 0.2;
  }
  if (topic === "money") {
    if (t.has("jobless") || t.has("youOwe") || t.has("owesYou")) x -= 0.3;
    if (personaOf(r).values.includes("money")) x += 0.3;
    if (has(r, "frugal")) x += 0.2;
    if (age >= 35) x += 0.15;
  }
  if (topic === "love") {
    if (r.type === "partner") x += 0.2;
    if (r.married || age >= 40) x += 0.2;
    if (personaOf(r).values.includes("honesty")) x += 0.2;
    if (age < 16) x -= 0.4;
  }
  if (topic === "feelings") {
    if (r.type === "friend" || r.type === "partner" || r.type === "mother") x += 0.3;
    if (has(r, "warm") || has(r, "patient")) x += 0.3;
    if (has(r, "grumpy") || has(r, "private")) x -= 0.3;
    if (t.has("ill")) x -= 0.2; // they're carrying their own weight
  }
  return clamp(x * 100, 50, 150) / 100;
}

// What they'd tell you to do, in their own terms. Keyed by their first value.
const STANCE: Record<Topic, Record<Value, { say: string; kind: "careful" | "bold" | "steady" | "open" | "away" }>> = {
  money: {
    loyalty: { say: "Look after the people who looked after you, and keep something back for a bad year.", kind: "careful" },
    ambition: { say: "Money is a tool. Put it where it grows, and don't be scared to bet on yourself.", kind: "bold" },
    freedom: { say: "Save enough that you can walk away from anything. That's what it's for.", kind: "careful" },
    family: { say: "Cover what the people who depend on you need first. Everything else is extra.", kind: "careful" },
    money: { say: "Track every dollar for a month. You'll be sick, and then you'll be fine.", kind: "careful" },
    honesty: { say: "Stop pretending you don't know where it goes. Open the statement and look.", kind: "careful" },
    fun: { say: "Don't hoard it. Spend on things you'll still be talking about in ten years.", kind: "bold" },
    faith: { say: "Give a little, save a little, and trust that it evens out.", kind: "steady" },
  },
  work: {
    loyalty: { say: "Stay, put in the time, and let them see who you are. People remember who stuck around.", kind: "steady" },
    ambition: { say: "Ask for more. The worst they say is no, and then you know where you stand.", kind: "bold" },
    freedom: { say: "If it's making you smaller, leave. There's always another door.", kind: "away" },
    family: { say: "Pick the job that lets you be home. A title won't sit at your table.", kind: "steady" },
    money: { say: "Know what you're worth, and make them say a number out loud.", kind: "bold" },
    honesty: { say: "Tell your boss what you actually want. Nobody can give you what they can't hear.", kind: "open" },
    fun: { say: "You spend half your life there. If you're not enjoying it, something has to change.", kind: "away" },
    faith: { say: "Do good work and do it quietly. It tends to be noticed.", kind: "steady" },
  },
  love: {
    loyalty: { say: "Love is mostly showing up again, on the days you don't feel like it.", kind: "steady" },
    ambition: { say: "Be with someone who makes you better, and don't settle for less.", kind: "bold" },
    freedom: { say: "Don't let anyone make you smaller to fit. The right one gives you room.", kind: "away" },
    family: { say: "Think about who you want at the table in thirty years, and work back from there.", kind: "steady" },
    money: { say: "Talk about money early. It sinks more couples than anything else.", kind: "open" },
    honesty: { say: "Say the true thing. Even when it's awkward. Especially then.", kind: "open" },
    fun: { say: "If you're not laughing together, ask why. Then fix it.", kind: "bold" },
    faith: { say: "Be patient. Good things don't hurry, and neither should you.", kind: "steady" },
  },
  feelings: {
    loyalty: { say: "You're not alone in this. Call someone who loves you and let them be there.", kind: "open" },
    ambition: { say: "Feeling this bad means you care about something. Use it.", kind: "bold" },
    freedom: { say: "Go outside. Change the scenery. Your head will thank you.", kind: "away" },
    family: { say: "Go home for a weekend. Eat something someone else made.", kind: "steady" },
    money: { say: "Sort the thing that's actually worrying you. The rest follows.", kind: "careful" },
    honesty: { say: "Name it. What you can say out loud, you can start to deal with.", kind: "open" },
    fun: { say: "Do something stupid and good this weekend. Seriously, it works.", kind: "bold" },
    faith: { say: "Be gentle with yourself. This isn't the whole story.", kind: "steady" },
  },
};

const TOPIC_LABEL: Record<Topic, { label: string; sub: string }> = {
  money: { label: "About money", sub: "Spending, saving, a decision with cash in it" },
  work: { label: "About work or school", sub: "Where you're headed" },
  love: { label: "About love and relationships", sub: "Someone in your life" },
  feelings: { label: "About how you're doing", sub: "Something heavy" },
};

function topicsFor(c: Character, r: Relationship): Topic[] {
  const out: Topic[] = [];
  const age = ageOf(c, r);
  if (c.age >= 14) out.push("money");
  out.push("work");
  if (c.age >= 14 && age >= 18) out.push("love");
  out.push("feelings");
  return out;
}

export function buildAdviceEvent(c: Character, r: Relationship, bumpCap: () => void): LifeEvent {
  bumpCap();
  const p = personaOf(r);
  const n = first(r);
  const topics = topicsFor(c, r);
  return scene(r, "advice", `You ask ${n} for advice. What's on your mind?`,
    topics.map((topic): Opt => ({
      label: TOPIC_LABEL[topic].label,
      sublabel: TOPIC_LABEL[topic].sub,
      run: (cc, rr) => {
        const q = expertise(cc, rr, topic);
        const st = STANCE[topic][p.values[0]];
        const gain = Math.max(1, Math.round((3 + (rr.level >= 60 ? 2 : 0)) * (q >= 1 ? 1 : 0.6)));
        bump(rr, gain);
        rr.favor = clamp((rr.favor ?? 50) + 1);
        const humble = q < 0.8 ? ` ${n} added, "Then again, I'm hardly the best person to ask about this."` : q >= 1.3 ? ` It came from someone who's been there, and you could tell.` : "";
        const opener = pick(["thought it over for a moment", "put down what they were doing", "took a slow breath", "leaned back"]);
        const line = `${n} ${opener}. "${st.say}"${humble}`;
        // what following it is worth: stronger when they're the right person to ask
        const w = q;
        const learned = random() < 0.25 ? maybeLearn(cc, rr, 1) : null;
        const follow = followUp(cc, rr, topic, st.kind, w);
        return `${line} ${follow}${learned ? ` ${learned}` : ""}`;
      },
    })),
  );
}

// You take it or you don't - and either way, it gets filed under what happened between you.
function followUp(c: Character, r: Relationship, topic: Topic, kind: "careful" | "bold" | "steady" | "open" | "away", w: number): string {
  const n = first(r);
  const hot = (x: number) => Math.max(1, Math.round(x * w));
  switch (topic) {
    case "money": {
      if (kind === "careful") {
        c.stress = clamp((c.stress ?? 25) - hot(4));
        const saved = Math.round(120 * scale(c) * w);
        if (c.age >= 18) c.money += saved;
        return `You went home and did it. By the end of the month you'd kept ${money(saved)} that would've leaked out.`;
      }
      if (kind === "bold") {
        if (random() < 0.55 && c.money >= 100) {
          const win = Math.round(260 * scale(c) * w);
          c.money += win;
          return `You took the swing. It paid off, to the tune of ${money(win)}.`;
        }
        const lose = Math.min(c.money, Math.round(120 * scale(c)));
        c.money -= lose;
        return `You took the swing. It didn't land, and cost you ${money(lose)}. ${n} was sorry, and still thinks it was the right call.`;
      }
      changeStat(c, "happiness", hot(2), `${n}'s advice`);
      return "You didn't change much, but you feel calmer about it.";
    }
    case "work": {
      const stu = !c.job && c.age < 25;
      if (stu) {
        changeStat(c, "smarts", hot(2), `${n}'s advice`);
        if (c.gpa !== undefined) bumpGpa(c, 0.05 * w);
        return "You put it into practice at school, and it shows.";
      }
      if (c.job) {
        if (kind === "bold") {
          c.job.perf = clamp((c.job.perf ?? 55) + hot(3));
          c.job.rapport = clamp((c.job.rapport ?? 50) + (random() < 0.6 ? 3 : -3));
          return "You asked for more at work. Your boss noticed, one way or the other.";
        }
        if (kind === "away") {
          changeStat(c, "happiness", hot(3), `${n}'s advice`);
          c.network = clamp((c.network ?? 0) + hot(3));
          return "You started looking around. It's a relief just to know you could go.";
        }
        c.job.rapport = clamp((c.job.rapport ?? 50) + hot(4));
        c.stress = clamp((c.stress ?? 25) - hot(2));
        return "You stopped fighting the place and started working with it. It's gone quietly better.";
      }
      c.network = clamp((c.network ?? 0) + hot(4));
      return "You made a list of people to call. Some of them even called back.";
    }
    case "love": {
      const ptn = c.relationships.find((x) => x.type === "partner" && x.alive);
      if (ptn) {
        bump(ptn, kind === "open" ? hot(5) : kind === "bold" ? hot(3) : hot(2));
        return `You took it back to ${first(ptn)}. It opened up a conversation you'd been avoiding.`;
      }
      changeStat(c, "happiness", hot(2), `${n}'s advice`);
      return "It gave you something to sit with, and you feel steadier about it.";
    }
    default: {
      c.stress = clamp((c.stress ?? 25) - hot(6));
      c.sanity = clamp((c.sanity ?? 75) + hot(2));
      changeStat(c, "happiness", hot(2), `${n}'s advice`);
      return "You walked away lighter than you came.";
    }
  }
}

// ------------------------------------------------------------------ do them a favour

type Need = { tag: Tag | "any"; label: string; sub: string; test?: (c: Character, r: Relationship) => boolean; run: (c: Character, r: Relationship, w: number) => string };

const NEEDS: Need[] = [
  {
    tag: "ill", label: "Look after them for a few days", sub: "They're unwell",
    run: (c, r, w) => {
      r.health = clamp((r.health ?? 60) + 6);
      c.stress = clamp((c.stress ?? 25) + 3);
      bump(r, 7 * w);
      r.favor = clamp((r.favor ?? 50) + 12);
      moment(c, r, "helped", "You looked after them when they were ill.", 2);
      return `You cooked, tidied and sat with {n} through the bad nights. {He}'ll remember who showed up.`;
    },
  },
  {
    tag: "owesYou", label: "Tell them to forget what they owe you", sub: "Forgive the debt",
    run: (c, r, w) => {
      const owed = Math.max(0, r.ledger ?? 0);
      r.ledger = 0;
      settle(r, "owing", "stiffed");
      bump(r, 8 * w);
      r.favor = clamp((r.favor ?? 50) + 14);
      moment(c, r, "forgave", `You wiped away the ${money(owed)} they owed you.`, 2);
      return `You told {n} to forget the ${money(owed)}. {He} looked at you for a long moment and said thank you like {he} meant it.`;
    },
  },
  {
    tag: "jobless", label: "Help them look for work", sub: "They're between jobs",
    run: (c, r, w) => {
      bump(r, 6 * w);
      r.favor = clamp((r.favor ?? 50) + 10);
      c.stress = clamp((c.stress ?? 25) + 2);
      const lucky = random() < 0.3;
      if (lucky) noteHistory(r, c.age, "You helped them land an interview.", "book");
      return lucky ? `You went through CVs and made a few calls for {n}. One of them turned into an interview.` : `You sat with {n} and went through the listings. It wasn't glamorous, but it was something to do together.`;
    },
  },
  {
    tag: "student", label: "Help them study", sub: "They're in school",
    run: (c, r, w) => {
      bump(r, 6 * w);
      r.favor = clamp((r.favor ?? 50) + 8);
      changeStat(c, "smarts", 1, "Teaching it back");
      return `You went through {n}'s work together until it clicked. Explaining it made you sharper too.`;
    },
  },
  {
    tag: "old", label: "Run their errands and fix things around the house", sub: "They could use the hands",
    run: (c, r, w) => {
      bump(r, 7 * w);
      r.favor = clamp((r.favor ?? 50) + 11);
      r.health = clamp((r.health ?? 60) + 2);
      return `You fixed the dripping tap, sorted the shopping and changed the bulb {n} couldn't reach. {He} kept finding things for you to take home.`;
    },
  },
  {
    tag: "working", test: (_c, r) => r.type === "coworker", label: "Cover for them at work", sub: "A favour that costs you a bit",
    run: (c, r, w) => {
      if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) + 1);
      bump(r, 7 * w);
      r.favor = clamp((r.favor ?? 50) + 12);
      return `You picked up {n}'s shift and said nothing about it. It counts for more at work than you'd think.`;
    },
  },
  {
    tag: "any", label: "Help them move something heavy", sub: "A morning of your time",
    run: (c, r, w) => {
      c.stats.health = clamp(c.stats.health - 1);
      bump(r, 5 * w);
      r.favor = clamp((r.favor ?? 50) + 8);
      return `You and {n} carried a sofa up three flights and argued about the corner the whole way. It was a good morning.`;
    },
  },
  {
    tag: "any", label: "Give them a ride when they need one", sub: "A little time and some fuel",
    run: (c, r, w) => {
      const cost = Math.round(15 * scale(c));
      if (c.age >= 18 && c.money >= cost) c.money -= cost;
      bump(r, 4 * w);
      r.favor = clamp((r.favor ?? 50) + 6);
      return `You drove {n} where {he} needed to be, and talked the whole way. (-${money(cost)})`;
    },
  },
  {
    tag: "any", label: "Cover something small for them", sub: `About ${"$40"}`,
    test: (c) => c.age >= 18 && c.money >= 40,
    run: (c, r, w) => {
      const cost = Math.round(40 * scale(c));
      c.money = Math.max(0, c.money - cost);
      bump(r, 5 * w);
      r.favor = clamp((r.favor ?? 50) + 10);
      tell(r, c.age, "helped", `You covered something small when they were short.`, 1);
      return `You quietly covered what {n} was short on. Nobody made a thing of it. (-${money(cost)})`;
    },
  },
];

export function buildFavourEvent(c: Character, r: Relationship, bumpCap: () => void): LifeEvent {
  bumpCap();
  const t = situationOf(c, r);
  const p = personaOf(r);
  const n = first(r);
  const needs = NEEDS.filter((x) => (x.tag === "any" || t.has(x.tag)) && (!x.test || x.test(c, r)));
  // the specific needs first, the generic ones after, never more than six
  const ordered = [...needs.filter((x) => x.tag !== "any"), ...needs.filter((x) => x.tag === "any")].slice(0, 6);
  return scene(r, "favour", t.has("ill") ? `${n} isn't well. What can you do?` : `You want to do something for ${n}. What do they need?`,
    ordered.map((x): Opt => ({
      label: x.label,
      sublabel: x.sub,
      run: (cc, rr) => {
        // some people take help better than others
        let w = 1;
        let tail = "";
        if (p.temper === "proud") { w = 0.7; tail = ` {n} took it stiffly, the way proud people accept help.`; }
        else if (p.temper === "generous") { rr.favor = clamp((rr.favor ?? 50) + 4); tail = ` {n} is the kind who'll want to pay it back.`; }
        else if (p.conflict === "keeps score") { rr.favor = clamp((rr.favor ?? 50) + 5); tail = ` You can tell {n} is keeping track, in a good way.`; }
        changeStat(cc, "happiness", 1, "Being helpful");
        const line = x.run(cc, rr, w);
        const learned = random() < 0.2 ? maybeLearn(cc, rr, 1) : null;
        return `${line}${tail}${learned ? ` ${learned}` : ""}`;
      },
    })),
  );
}

// ------------------------------------------------------------------ ask them for one

// How likely they are to say yes to something that costs them.
function willing(c: Character, r: Relationship, cost: "small" | "big"): number {
  const p = personaOf(r);
  let x = 0.25 + r.level / 200 + (r.favor ?? 50) / 220;
  if (p.temper === "generous") x += 0.12;
  if (p.temper === "guarded") x -= 0.08;
  if (p.values.includes("loyalty") || p.values.includes("family")) x += 0.06;
  if (p.values.includes("money") && cost === "big") x -= 0.12;
  if (has(r, "generous")) x += 0.08;
  if (has(r, "frugal") && cost === "big") x -= 0.1;
  if (p.conflict === "keeps score" && (r.ledger ?? 0) < 0) x -= 0.1;
  if ((r.ledger ?? 0) < -300) x -= 0.2; // you already owe them
  const t = situationOf(c, r);
  if (t.has("ill") || t.has("jobless")) x -= cost === "big" ? 0.25 : 0.08; // they're hardly in a position
  return clamp(x, 0.05, 0.9);
}

function refusal(r: Relationship): string {
  const n = first(r);
  switch (personaOf(r).conflict) {
    case "confronts": return `${n} said no, straight out, and gave you the reason.`;
    case "withdraws": return `${n} went quiet, and said {he}'d think about it. {He} never really came back to it.`;
    case "smooths": return `${n} said {he}'d love to, if only {he} could, and you both knew what that meant.`;
    default: return `${n} said no, and you suspect this one is going on a list.`;
  }
}

type Ask = { label: string; sub: string; test: (c: Character, r: Relationship) => boolean; cost: "small" | "big"; yes: (c: Character, r: Relationship) => string };

const ASKS: Ask[] = [
  {
    label: "Ask to borrow some money", sub: "You'll owe them", cost: "big",
    test: (c, r) => ageOf(c, r) >= 18 && c.age >= 14 && !["child"].includes(r.type) && !situationOf(c, r).has("jobless"),
    yes: (c, r) => {
      const amt = Math.round((r.type === "mother" || r.type === "father" ? 500 : r.type === "partner" ? 400 : 250) * scale(c));
      c.money += amt;
      r.ledger = (r.ledger ?? 0) - amt;
      tell(r, c.age, "youOwe", `They lent you ${money(amt)}.`, 1);
      return `{n} lent you ${money(amt)}. "Pay me back when you can." You will, and you both know it.`;
    },
  },
  {
    label: "Ask for a word with their boss", sub: "A reference, an in", cost: "small",
    test: (c, r) => ageOf(c, r) >= 20 && c.age >= 16 && situationOf(c, r).has("working"),
    yes: (c, r) => {
      c.network = clamp((c.network ?? 0) + 6);
      if (!c.flags?.includes("return-offer")) c.flags = [...(c.flags ?? []), "return-offer"];
      c.wordFor = { from: first(r), until: c.age + 2 };
      moment(c, r, "vouched", "They put in a good word for you.", 2, "Work");
      return `{n} made a call and put in a good word for you. A door has opened, and you know whose hand is on it.`;
    },
  },
  {
    label: "Ask for somewhere to stay for a while", sub: "Till you're back on your feet", cost: "big",
    test: (c, r) => c.age >= 18 && ageOf(c, r) >= 20 && (situationOf(c, r).has("youBroke") || situationOf(c, r).has("youJobless")) && ["mother", "father", "sibling", "friend", "partner"].includes(r.type),
    yes: (c, r) => {
      const saved = Math.round(550 * scale(c));
      c.money += saved;
      c.stress = clamp((c.stress ?? 25) - 6);
      r.favor = clamp((r.favor ?? 50) - 12);
      bump(r, -2);
      return `{n} made up the spare bed without being asked twice. A few weeks of rent saved (${money(saved)}), and a few weeks of being a guest too.`;
    },
  },
  {
    label: "Ask them to look after something for you", sub: "Kids, a pet, the house", cost: "small",
    test: (c, r) => c.age >= 20 && ageOf(c, r) >= 18 && ["mother", "father", "sibling", "friend", "partner"].includes(r.type),
    yes: (c, r) => {
      c.stress = clamp((c.stress ?? 25) - 5);
      changeStat(c, "happiness", 2, "A real break");
      r.favor = clamp((r.favor ?? 50) - 6);
      return `{n} took it on without a fuss. You got a proper night off for the first time in a long while.`;
    },
  },
  {
    label: "Ask for an introduction", sub: "Someone they know", cost: "small",
    test: (c, r) => ageOf(c, r) >= 22 && c.age >= 18 && r.level >= 45 && situationOf(c, r).has("working"),
    yes: (c) => {
      c.network = clamp((c.network ?? 0) + 7);
      return `{n} put you in touch with someone who knows people. You came away with a number and a promise to call.`;
    },
  },
  {
    label: "Just ask them to help with something", sub: "Whatever's on your plate", cost: "small",
    test: (c, r) => ageOf(c, r) >= 12 && c.age >= 10,
    yes: (c, r) => {
      const saved = Math.round(180 * scale(c));
      if (c.age >= 18) c.money += saved;
      changeStat(c, "happiness", 2, `${first(r)} came through`);
      return `{n} dropped what {he} was doing and helped you sort it out. It'd have cost you real money otherwise.`;
    },
  },
];

export function buildAskFavourEvent(c: Character, r: Relationship, bumpCap: () => void): LifeEvent {
  bumpCap();
  const n = first(r);
  const list = ASKS.filter((a) => a.test(c, r));
  return scene(r, "askfavour", `You need a hand. What do you ask ${n} for?`,
    list.map((a): Opt => ({
      label: a.label,
      sublabel: a.sub,
      run: (cc, rr) => {
        const p = willing(cc, rr, a.cost);
        if (random() >= p) {
          bump(rr, -3);
          return `${refusal(rr)} It wasn't pleasant, but it wasn't the end of anything either.`;
        }
        rr.favor = clamp((rr.favor ?? 50) - (a.cost === "big" ? 10 : 6));
        return a.yes(cc, rr);
      },
    })),
  );
}
