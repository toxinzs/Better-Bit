import type { Character, EventChoice, LifeEvent, Relationship, UnionIssue, UnionIssueKey } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf, type Conflict } from "./persona";
import { ageOf, uid } from "./people";
import { fillTokens } from "./conversations";
import { livingIndex, inflation } from "./where";
import { tell, hasMem, settle } from "./personMemory";
import { remember } from "./memory";
import { registerDecision, finishDecision } from "./decisionQueue";
import { endPartnership, confession, secretsOf } from "./affair";
import { moveRegard } from "./inlaws";
import { hooked } from "./addiction";
import {
  onDeadMarriage, addIssue, clearIssue, closeWord, easeIssue, endSeparation, ensureUnion, issueLabel, startSeparation, topIssue, yearsTogether,
} from "./union";

// What happens inside a partnership: the things a partner raises, the arguments, the rut, the
// anniversaries, a job lost, a midlife wobble, a separation and what comes after, and the things you can
// do about any of it. The state they act on is in union.ts; everything here is a scene that changes it.
// A fix is something you actually change (it costs you something). A promise is words, and is checked
// next year. Who they are decides how they say it, how they hear you, and whether they believe you.

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const r1 = (n: number) => Math.round(n * 10) / 10;
const fill = (t: string, r: Relationship) => fillTokens(t, r);
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];

type Style = "fix" | "promise" | "listen" | "defend" | "dismiss";
type Fix = { label: string; sub: string; off?: (c: Character, r: Relationship) => string | null; run: (c: Character, r: Relationship) => { text: string; clears?: boolean; ease?: number; event?: LifeEvent | null } };

// ------------------------------------------------------------------ what they say

const SAY: Record<UnionIssueKey, string[]> = {
  hours: [`"You're never here. I eat dinner with the news and a plate wrapped for you."`, `"You were at work when I got home. You were at work when I woke up. I'm starting to think the job is the one you're really with."`],
  money: [`"I lie awake doing sums. Every night. And you act like it'll sort itself out."`, `"I can't keep pretending we're fine. We're one bill away from not being."`],
  kids: [`"It's bath, school, bed, and then it's tomorrow, and it's me every time. I need you in this with me."`, `"I love them. I do. I also haven't had a thought of my own since they were born."`],
  inlaws: [`"Every time my family comes up you go stiff. Every time yours does, I smile. I can't keep doing it this way."`, `"I'm tired of standing between you and them."`],
  drink: [`"I don't know who I'm talking to when you've been at it. I keep waiting for the person I met to come back."`, `"I'm not angry. I'm frightened. There's a difference, and I need you to hear it."`],
  secret: [`"You're somewhere else. I don't know where. But you aren't here, and you haven't been for a while."`, `"There's something you're not telling me. I can hear it in everything you do tell me."`],
  dream: [`"I asked you for one thing. One. And you said it wasn't the time. When is it going to be the time?"`, `"You'd back anyone's dream but mine."`],
  spark: [`"When did we last touch each other on purpose? Not by accident. On purpose."`, `"We're brilliant at logistics. I miss being wanted."`],
  unheard: [`"I talk and you nod. I can see you nodding. I can't see you listening."`, `"I could say anything to you at this point and it would get the same 'mm'."`],
  future: [`"We want different lives. I've been pretending we don't, and I'm too tired to keep pretending."`, `"I keep waiting for you to want the same future I do. I don't think you're going to."`],
  uprooted: [`"We moved for you. I left everything. I'm not saying I regret it. I'm saying nobody asked."`, `"I still don't feel like I live here."`],
  illness: [`"Everyone asks how you're doing. Nobody asks how I'm doing, carrying the lot of it."`, `"I'm scared, and I'm tired, and I'm not allowed to be either."`],
  tight: [`"There's nowhere to be alone in this place. I'm on top of you and I still miss you."`, `"I love you. I would also love a door that closes."`],
};

const OPEN: Record<Conflict, (n: string, he: string, q: string) => string> = {
  confronts: (n, _he, q) => `${n} puts down whatever ${_he} was doing and turns to face you. "Can we talk? I'm not letting this slide again." ${q}`,
  withdraws: (n, he, q) => `${n} has been quiet for weeks, the particular quiet that means something is building. Tonight ${he} finally says it, looking at the table and not at you. ${q}`,
  smooths: (n, _he, q) => `"I wasn't going to say anything," ${n} says, which is how you know it's been building for a long time. ${q}`,
  "keeps score": (n, _he, q) => `${n} has been keeping count, and tonight the count comes out. It is a long list and the first item is not new. ${q}`,
};

const saysOf = (r: Relationship, key: UnionIssueKey): string => SAY[key][Math.abs(hash(r.id + key)) % SAY[key].length];
function hash(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

// ------------------------------------------------------------------ what you can really change

const FIXES: Partial<Record<UnionIssueKey, Fix>> = {
  hours: {
    label: "Cut your hours", sub: "Less pay, more evenings",
    off: (c) => (c.job && (c.job.hours ?? 0) >= 45 ? null : "No hours to cut"),
    run: (c, r) => {
      const j = c.job!;
      j.hours = 40;
      j.salary = Math.round(j.salary * 0.9);
      return { text: `You went to your boss and asked for a normal week. They weren't thrilled and agreed anyway. Your pay took a ten percent hit, and on Thursday you were home before the light went. ${first(r)} noticed that you were.`, clears: true };
    },
  },
  money: {
    label: "Sit down and sort the money, together", sub: "Every bill on the table",
    run: (c, r) => {
      c.worry = clamp((c.worry ?? 0) - 9);
      c.stress = clamp((c.stress ?? 25) - 3);
      return { text: `You put every bill on the table and went through them with a pencil, and for the first time you both saw the same numbers. It wasn't good news. It was shared news, which turned out to matter more. ${first(r)} stopped doing sums in bed.`, ease: 2 };
    },
  },
  kids: {
    label: "Take over mornings and bedtimes", sub: "Your share, for real",
    run: (c, r) => {
      const u = ensureUnion(c, r)!;
      u.shared = c.age;
      c.stress = clamp((c.stress ?? 25) + 3);
      return { text: `You took bath and bedtime, and the mornings, and the school bag nobody can ever find. You were bad at it for a month and then you weren't. ${first(r)} sat down one evening and didn't get up for an hour.`, ease: 2 };
    },
  },
  drink: {
    label: "Say you'll get help, and mean it", sub: "The hard way",
    off: (c) => (hooked(c).length ? null : "Nothing to quit"),
    run: (c, r) => {
      const a = hooked(c)[0];
      if (a) a.quitting = true;
      return { text: `You said it out loud: you needed help, and you wanted it. ${first(r)} didn't say anything. ${fill("{He}", r)} reached across the table and held your wrist, hard, for a long time.`, ease: 2 };
    },
  },
  secret: {
    label: "Tell them the truth", sub: "All of it",
    run: (c, r) => {
      const ev = secretsOf(c).length ? confession(c) : null;
      if (ev) return { text: "", event: ev };
      const u = ensureUnion(c, r)!;
      u.close = clamp(r1(u.close + 4));
      return { text: `You told ${first(r)} what you'd been carrying. Not all of it was easy to hear. All of it was true, and ${first(r)} said that mattered most.`, clears: true };
    },
  },
  spark: {
    label: "Plan a proper night", sub: "Something that isn't logistics",
    off: (c) => (c.money < Math.round(150 * scale(c)) ? `${money(150 * scale(c))} for the evening` : null),
    run: (c, r) => {
      const u = ensureUnion(c, r)!;
      c.money -= Math.round(150 * scale(c));
      u.spark = clamp(r1(u.spark + 11));
      u.close = clamp(r1(u.close + 3));
      return { text: `You got a sitter, or a table, or an excuse, and for one evening you were two people who liked each other and had nowhere to be. ${first(r)} laughed at something you said and looked, briefly, surprised to be laughing.`, ease: 2 };
    },
  },
  unheard: {
    label: "Put the phone down and really listen", sub: "Ask, and let it be long",
    run: (c, r) => {
      const u = ensureUnion(c, r)!;
      u.close = clamp(r1(u.close + 6));
      return { text: `You turned everything off and asked, and then you didn't speak. It took forty minutes. ${first(r)} said more in them than in the last year.`, ease: 2 };
    },
  },
  dream: {
    label: "Back their dream", sub: "With real money",
    off: (c, r) => (!r.goal ? "No dream to back" : c.money < Math.round(600 * scale(c)) ? `${money(600 * scale(c))} to put in` : null),
    run: (c, r) => {
      const stake = Math.round(600 * scale(c));
      c.money -= stake;
      if (r.goal) { r.goal.help = "backed"; r.goal.stake = (r.goal.stake ?? 0) + stake; }
      return { text: `You wrote the cheque before you could talk yourself out of it. ${first(r)} looked at it for a long time, and then at you. "I'll make this worth it," ${fill("{he}", r)} said. You believed ${fill("{him}", r)}.`, clears: true };
    },
  },
  future: {
    label: "Say you've changed your mind", sub: "About kids, honestly",
    run: (c, r) => {
      c.familyPlan = { plan: "open", since: c.age, tried: 0, withId: r.id };
      return { text: `You said what you hadn't been able to say: you weren't as sure as you'd claimed, and you were willing to look at it again. It wasn't a promise. ${first(r)} took it as a door left open, and walked up to it carefully.`, clears: true };
    },
  },
  inlaws: {
    label: "Stand up for them to your family", sub: "Say it plainly",
    run: (c, r) => {
      moveRegard(c, r, 1);
      return { text: `You told your family, kindly and without wavering, that ${first(r)} was staying, and the way they were treated was changing. It was a difficult phone call. ${first(r)} heard about it afterwards and didn't say much, which in this case was the highest praise.`, ease: 2 };
    },
  },
  uprooted: {
    label: "Give the move a real year", sub: "Make it home, together",
    run: (c, r) => {
      const u = ensureUnion(c, r)!;
      u.close = clamp(r1(u.close + 3));
      return { text: `You agreed to treat the first year as the work of making it home: friends found, a regular place, a route you both liked. It was slow. It also worked, in the way things do when two people are doing them on purpose.`, ease: 2 };
    },
  },
  illness: {
    label: "Make room to look after them", sub: "Time, not just words",
    run: (c, r) => {
      const u = ensureUnion(c, r)!;
      c.stress = clamp((c.stress ?? 25) + 4);
      u.close = clamp(r1(u.close + 6));
      return { text: `You cleared your calendar and learned the names of the pills, and which of them has to be taken with food. ${first(r)} watched you do it, and cried, and then slept for eleven hours.`, ease: 2 };
    },
  },
};

const PROMISE_LINE: Record<UnionIssueKey, string> = {
  hours: "to be home when you said you would", money: "to take the money seriously", kids: "to carry your share of the kids", inlaws: "to deal with your family",
  drink: "to deal with the habit", secret: "to stop shutting them out", dream: "to back them when it counts", spark: "to put the two of you first again",
  unheard: "to listen properly", future: "to look at the future with them", uprooted: "to make the move work", illness: "to carry some of it", tight: "to find more room",
};

// the response, whichever it is, comes down to this
function respond(c: Character, r: Relationship, issue: UnionIssue, style: Style): { text: string; event?: LifeEvent | null } {
  const u = ensureUnion(c, r)!;
  const p = personaOf(r);
  const n = first(r);
  const key = issue.key;
  u.talked = c.age;
  issue.aired = true;
  if (style === "fix") {
    const fx = FIXES[key];
    if (!fx) return respond(c, r, issue, "promise");
    const out = fx.run(c, r);
    u.close = clamp(r1(u.close + 5));
    if (out.clears) clearIssue(r, key); else easeIssue(r, key, out.ease ?? 2);
    settle(r, "broken_word");
    tell(r, c.age, "mended", `You changed something about ${issueLabel(key).toLowerCase()}, when you could have just said sorry.`, 2);
    if (issue.w >= 2) remember(c, `mended_${key}`, `You fixed what ${n} had been unhappy about, instead of promising to.`, "Love", { who: r.name, unique: false });
    return { text: out.text, event: out.event };
  }
  if (style === "promise") {
    const bad = hasMem(r, "broken_word");
    const ok = random() < clamp(0.62 + (p.temper === "generous" || p.temper === "steady" ? 0.1 : 0) + (p.conflict === "keeps score" ? -0.2 : 0) + (p.temper === "proud" ? -0.05 : 0) + (bad ? -0.22 : 0), 0.15, 0.9);
    if (ok) {
      u.promises = [...(u.promises ?? []).filter((x) => x.key !== key), { key, age: c.age }];
      u.close = clamp(r1(u.close + 3));
      return { text: `You said you'd try ${PROMISE_LINE[key]}. ${n} searched your face and let ${fill("{himself}", r) === "himself" ? "it" : "it"} be enough, for now. "I'm going to hold you to it," ${fill("{he}", r)} said, gently.` };
    }
    u.close = clamp(r1(u.close - 1));
    return { text: `You said you'd try ${PROMISE_LINE[key]}. ${n} nodded in a way that wasn't agreement. "You've said that before." It hung there.` };
  }
  if (style === "listen") {
    u.close = clamp(r1(u.close + 4));
    easeIssue(r, key, 1);
    return { text: p.conflict === "withdraws" ? `You didn't defend yourself. You asked one question and then waited through the silence after it. ${n} said more than ${fill("{he}", r)} had in months, haltingly, and when it was over something in the room had loosened.` : `You listened. You didn't fix it, you didn't argue, you just took it in, all the way to the end. ${n} wiped ${fill("{his}", r)} face and said, "Thank you for not making it about you."` };
  }
  if (style === "defend") {
    u.close = clamp(r1(u.close - 4));
    r.level = clamp(r.level - 3);
    issue.w = Math.min(4, issue.w + 1);
    u.fought = c.age;
    return { text: p.temper === "volatile" ? `You answered every point, and each answer was louder than the last. By the end neither of you was talking about the original thing.` : `You explained why it wasn't that simple, and why you had no choice. ${n} went quiet. "I didn't ask you to win," ${fill("{he}", r)} said.` };
  }
  u.close = clamp(r1(u.close - 7));
  u.spark = clamp(r1(u.spark - 2));
  tell(r, c.age, "dismissed", "You brushed off something they needed you to hear.", -2);
  return { text: `You said it wasn't a big deal. ${n} stopped talking, and the look on ${fill("{his}", r)} face was one you'll remember: not hurt, exactly. Resolved.` };
}

function responseChoices(c: Character, r: Relationship, issueKey: UnionIssueKey, done: (cc: Character) => void, result: { text: string }, withDismiss = false): EventChoice[] {
  const pickIssue = (cc: Character): { rr: Relationship; issue: UnionIssue } | null => {
    const rr = rel(cc, r.id);
    if (!rr) return null;
    ensureUnion(cc, rr);
    let issue = rr.union!.issues.find((i) => i.key === issueKey);
    if (!issue) { addIssue(rr, issueKey, cc.age, 1, true); issue = rr.union!.issues.find((i) => i.key === issueKey)!; }
    return { rr, issue };
  };
  const run = (style: Style) => (cc: Character): LifeEvent | void => {
    const hit = pickIssue(cc);
    done(cc);
    if (!hit) return;
    const out = respond(cc, hit.rr, hit.issue, style);
    result.text = out.text;
    return out.event ?? undefined;
  };
  const fx = FIXES[issueKey];
  const why = fx?.off?.(c, r) ?? null;
  const list: EventChoice[] = [];
  if (fx) list.push({ label: fx.label, sublabel: why ?? fx.sub, tone: "good", disabled: !!why, effect: run("fix"), resultText: () => result.text });
  list.push({ label: "Promise to do better", sublabel: "Words, which will be checked", effect: run("promise"), resultText: () => result.text });
  list.push({ label: "Just listen", sublabel: "No fixing, no arguing", effect: run("listen"), resultText: () => result.text });
  list.push({ label: "Defend yourself", tone: "danger", effect: run("defend"), resultText: () => result.text });
  if (withDismiss) list.push({ label: "Brush it off", tone: "danger", effect: run("dismiss"), resultText: () => result.text });
  return list;
}

function scene(r: Relationship, id: string, text: string, choices: EventChoice[]): LifeEvent {
  return { id: uid(id), minAge: 0, maxAge: 999, who: r.id, logText: () => "", text: () => text, choices };
}

// ------------------------------------------------------------------ they raise it

registerDecision("unTalk", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep) return null;
  let issue = topIssue(r);
  if (!issue) { addIssue(r, "unheard", c.age, 1); issue = topIssue(r)!; }
  const n = first(r);
  const he = fill("{he}", r);
  const p = personaOf(r);
  const result = { text: "" };
  const key = issue.key;
  const done = (cc: Character) => finishDecision(cc, d.id);
  const text = `${OPEN[p.conflict](n, he, saysOf(r, key))}`;
  return scene(r, "untalk", text, responseChoices(c, r, key, done, result));
});

// ------------------------------------------------------------------ the argument

registerDecision("unFight", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep) return null;
  const issue = topIssue(r);
  if (!issue) return null;
  const n = first(r);
  const p = personaOf(r);
  const key = issue.key;
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const start = p.temper === "volatile" ? `It starts over something small, a cup left out, a text unanswered, and in a minute it isn't small. ${n} is on ${fill("{his}", r)} feet. ` : p.temper === "proud" ? `${n} says it very precisely, as if reading from a document ${fill("{he}", r)} has been editing for months. ` : `It begins at the kitchen table, over nothing, and then very quickly over everything. `;
  const text = `${start}${saysOf(r, key)} ${kidsAround(c) ? "You both lower your voices for the sake of the kids, which makes it worse." : "Neither of you is going to back down this easily."}`;
  const out = (kind: "hear" | "fight" | "walk" | "sorry") => (cc: Character): LifeEvent | void => {
    const rr = rel(cc, r.id);
    if (!rr) return;
    const uu = ensureUnion(cc, rr)!;
    done(cc);
    uu.fought = cc.age;
    if (kind === "hear") {
      result.text = `You made yourself stop. You sat down, you said, "Tell me. All of it." Something in the shape of the argument changed.`;
      const iss = uu.issues.find((i) => i.key === key) ?? { key, since: cc.age, w: 1 };
      iss.aired = true;
      const res = { text: "" };
      return scene(rr, "unfight2", `${first(rr)} looks at you for a moment, deciding whether you mean it. "${key === "secret" ? "You really want to know?" : "Then listen."}"`, responseChoices(cc, rr, key, () => undefined, res));
    }
    if (kind === "fight") {
      uu.close = clamp(r1(uu.close - 6));
      uu.spark = clamp(r1(uu.spark - 2));
      rr.level = clamp(rr.level - (p.temper === "volatile" ? 6 : 3));
      const i = uu.issues.find((x) => x.key === key); if (i) { i.aired = true; i.w = Math.min(4, i.w + 1); }
      if (kidsAround(cc)) for (const k of kidsOf(cc)) k.level = clamp(k.level - 1);
      tell(rr, cc.age, "fought", "You gave as good as you got, and it got ugly.", -2);
      result.text = `You gave as good as you got. By the end you were both saying things that had nothing to do with it, and one of them can't be taken back. The house was very quiet afterwards.`;
      return;
    }
    if (kind === "walk") {
      uu.close = clamp(r1(uu.close - 4));
      uu.spark = clamp(r1(uu.spark - 1));
      const i = uu.issues.find((x) => x.key === key); if (i) i.aired = true;
      result.text = `You took your keys and left. You drove nowhere for an hour and came back to ${n} sitting in the dark. Neither of you said anything. The argument hadn't gone anywhere; it had just waited.`;
      return;
    }
    // say sorry first
    const ok = random() < clamp(0.55 + (p.conflict === "smooths" ? 0.2 : p.conflict === "keeps score" ? -0.25 : 0) + (p.temper === "proud" ? -0.1 : 0), 0.15, 0.85);
    if (ok) {
      uu.close = clamp(r1(uu.close + 3));
      result.text = `You said sorry first, for the tone and not the point, and something gave. ${n} let out a breath. "Okay. Okay. Now can we actually talk about it?"`;
      const iss = uu.issues.find((i) => i.key === key); if (iss) iss.aired = true;
      return scene(rr, "unfight3", `${n} sits down across from you. The anger has gone out of the room, and what's left is the actual problem.`, responseChoices(cc, rr, key, () => undefined, { text: "" }));
    }
    uu.close = clamp(r1(uu.close - 2));
    result.text = `You said sorry. ${n} heard it as a way to end the conversation. "That's not an answer. That's an exit."`;
  };
  return scene(r, "unfight", text, [
    { label: "Make yourself hear them out", tone: "good", effect: out("hear"), resultText: () => result.text },
    { label: "Say sorry first", sublabel: "For the way, not the point", effect: out("sorry"), resultText: () => result.text },
    { label: "Give as good as you get", tone: "danger", effect: out("fight"), resultText: () => result.text },
    { label: "Walk out", tone: "danger", effect: out("walk"), resultText: () => result.text },
  ]);
});

const kidsOf = (c: Character): Relationship[] => c.relationships.filter((k) => k.type === "child" && k.alive && !k.hidden && k.status !== "placed" && ageOf(c, k) < 13);
const kidsAround = (c: Character): boolean => kidsOf(c).length > 0;

// ------------------------------------------------------------------ the rut

registerDecision("unRut", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const night = Math.round(300 * scale(c));
  const away = Math.round(1400 * scale(c));
  const text = `Somewhere in the last few years you and ${n} turned into extremely good housemates. You share a calendar and a dishwasher and a view on the bins. You can't remember the last time either of you tried to impress the other. ${n} says it first, lightly, as a joke: "We're basically flatmates." It isn't a joke.`;
  const act = (fn: (cc: Character, rr: Relationship, uu: NonNullable<Relationship["union"]>) => string) => (cc: Character): LifeEvent | void => {
    const rr = rel(cc, r.id); if (!rr) return;
    const uu = ensureUnion(cc, rr)!; done(cc);
    result.text = fn(cc, rr, uu);
  };
  return scene(r, "unrut", text, [
    { label: "Plan a real night", sublabel: `${money(night)}, and no phones`, tone: "good", disabled: c.money < night, effect: act((cc, rr, uu) => { cc.money -= night; uu.spark = clamp(r1(uu.spark + (p.values.includes("fun") ? 14 : 10))); uu.close = clamp(r1(uu.close + 3)); settle(rr, "missed"); return `You booked somewhere neither of you had been, dressed up, and spent three hours being curious about each other. It was slightly awkward at the start and then it wasn't. Walking home, ${n} took your hand without noticing.`; }), resultText: () => result.text },
    { label: "Go away for a weekend", sublabel: money(away), tone: "good", disabled: c.money < away, effect: act((cc, rr, uu) => { cc.money -= away; uu.spark = clamp(r1(uu.spark + 16)); uu.close = clamp(r1(uu.close + 7)); uu.fought = uu.fought; remember(cc, "weekend_away", `You and ${n} went away for a weekend to find each other again.`, "Love", { who: rr.name, unique: false }); return `Two days somewhere with nothing to fix. By the second evening you were laughing at things from ten years ago, and ${n} said, "There you are." You hadn't known you'd been gone.`; }), resultText: () => result.text },
    { label: "Suggest counselling", sublabel: "Before it hardens", effect: (cc) => { const rr = rel(cc, r.id); done(cc); return (rr ? counsellingEvent(cc, rr) : null) ?? undefined; }, resultText: () => "" },
    { label: "Say it's just a phase", sublabel: "Every couple has one", tone: "danger", effect: act((cc, rr, uu) => { uu.spark = clamp(r1(uu.spark - 3)); uu.close = clamp(r1(uu.close - 2)); addIssue(rr, "spark", cc.age, 1, true); return `You said every couple goes through it, and you'd come out the other side. ${n} agreed, in the way people agree when they've decided to stop asking.`; }), resultText: () => result.text },
  ]);
});

// ------------------------------------------------------------------ the anniversary

registerDecision("unMile", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || !r.married) return null;
  const n = first(r);
  const yrs = yearsTogether(c, r);
  const hollow = u.close < 42 || u.strain >= 55;
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const big = Math.round((yrs >= 25 ? 2500 : yrs >= 10 ? 1200 : 450) * scale(c));
  const quiet = Math.round(120 * scale(c));
  const word = yrs === 1 ? "A year" : `${yrs} years`;
  const text = hollow
    ? `${word}. You've both noticed the date, and neither of you has said so. ${n} is being very careful not to expect anything, which is somehow louder than expecting.`
    : u.close >= 70 && u.spark >= 50
      ? `${word} together. ${n} has left a card on the counter with no occasion on the envelope, and a note that says, "Whatever you've planned, I'm in."`
      : `${word}. It's your anniversary, and it falls on a Tuesday, in a year that has had a lot in it. ${n} asks what you'd like to do, and means it.`;
  const act = (cost: number, close: number, spark: number, line: (rr: Relationship) => string, mem?: string) => (cc: Character): void => {
    const rr = rel(cc, r.id); if (!rr) return;
    const uu = ensureUnion(cc, rr)!; done(cc);
    cc.money = Math.max(0, cc.money - cost);
    const k = hollow ? 0.5 : 1;
    uu.close = clamp(r1(uu.close + close * k));
    uu.spark = clamp(r1(uu.spark + spark * k));
    result.text = line(rr) + (hollow ? ` It was lovely, and ${n} knew, and you knew, that one good evening wasn't the thing that was missing.` : "");
    if (mem && !hollow) remember(cc, `anniversary_${yrs}`, mem, "Love", { who: rr.name, unique: false });
  };
  return scene(r, "unmile", text, [
    { label: "Celebrate properly", sublabel: money(big), tone: "good", disabled: c.money < big, effect: act(big, 7, 7, () => `You did it properly: a table, the people who matter, a toast that made ${n} cry into the napkin. At midnight you were still talking.`, `You and ${n} marked ${word} together.`), resultText: () => result.text },
    { label: "Something quiet, just the two of you", sublabel: money(quiet), effect: act(quiet, 5, 4, () => `You cooked, badly, and ate it anyway. Afterwards you looked through the old photos and found three you'd both forgotten.`), resultText: () => result.text },
    ...(yrs >= 5 && u.close >= 55 ? [{ label: "Renew your vows", sublabel: "Small, and for real", tone: "good" as const, effect: (cc: Character): void => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; done(cc); cc.money = Math.max(0, cc.money - Math.round(300 * scale(cc))); uu.close = clamp(r1(uu.close + 8)); uu.spark = clamp(r1(uu.spark + 8)); uu.vows = cc.age; remember(cc, "renewed_vows", `You and ${n} said your vows again, ${word} on.`, "Love", { who: rr.name, unique: false }); result.text = `You said it again, a few words in a garden with a handful of people, and meant it differently the second time: not as a hope, but as a record.`; }, resultText: () => result.text }] : []),
    { label: "Let it pass", sublabel: hollow ? "Nothing's wrong, you tell yourself" : "Next year", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; done(cc); uu.close = clamp(r1(uu.close - 4)); uu.spark = clamp(r1(uu.spark - 3)); tell(rr, cc.age, "forgot_anniv", "You let the anniversary go by.", -2); result.text = `You let it go by. ${n} said it was fine. ${fill("{He}", rr)} had said it was fine for long enough that you could hear what it cost.`; }, resultText: () => result.text },
  ]);
});

// ------------------------------------------------------------------ their job, their crisis

const JOBS = ["Contractor", "Sales Rep", "Office Administrator", "Delivery Driver", "Technician", "Teaching Assistant"];
registerDecision("unCrisis", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep) return null;
  const n = first(r);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const lost = r.job ?? "work";
  const gap = Math.round(1800 * scale(c));
  const text = `${n} comes home in the middle of the afternoon, which is the first thing wrong. ${fill("{He}", r)} sits down on the stairs with ${fill("{his}", r)} coat still on. "They let ${fill("{him}", r)} go," would be the wrong way to say it, so ${n} just says it: "I lost the job. Today. Twenty minutes, and a box."`;
  const act = (fn: (cc: Character, rr: Relationship, uu: NonNullable<Relationship["union"]>) => string) => (cc: Character): void => {
    const rr = rel(cc, r.id); if (!rr) return;
    const uu = ensureUnion(cc, rr)!; done(cc);
    rr.job = "Between jobs";
    result.text = fn(cc, rr, uu);
  };
  void lost;
  return scene(r, "uncrisis", text, [
    { label: "Be there, completely", sublabel: "Time and attention", tone: "good", effect: act((cc, rr, uu) => { uu.close = clamp(r1(uu.close + 8)); tell(rr, cc.age, "there_for", "You were there the day they lost the job.", 3); remember(cc, "there_for_job", `${n} lost the job, and you were the first person ${fill("{he}", rr)} wanted.`, "Love", { who: rr.name, unique: false }); return `You didn't offer a solution. You made tea, sat on the stairs next to ${n}, and said, "That's rubbish. I'm sorry." You stayed there until the light went.`; }), resultText: () => result.text },
    { label: "Cover things for a while", sublabel: money(gap), tone: "good", disabled: c.money < gap, effect: act((cc, rr, uu) => { cc.money -= gap; uu.close = clamp(r1(uu.close + 5)); uu.strain = Math.max(0, uu.strain - 6); return `You said you'd cover the bills until ${n} found something, and put the figure on the table so it was real. ${n} didn't speak. ${fill("{He}", rr)} nodded, and later you heard ${fill("{him}", rr)} crying quietly in the other room, the good kind.`; }), resultText: () => result.text },
    { label: "Tell them to get another one fast", sublabel: "We can't carry this", tone: "danger", effect: act((cc, rr, uu) => { uu.close = clamp(r1(uu.close - 8)); addIssue(rr, "money", cc.age, 2, true); tell(rr, cc.age, "no_support", "You told them to find another job fast, the day they lost one.", -3); return `You said you understood, and that the numbers didn't work, and that they needed to start applying this week. Every word was true. ${n} said, quietly, "I'd hoped you'd say something else first."`; }), resultText: () => result.text },
  ]);
});

// ------------------------------------------------------------------ the midlife

registerDecision("unMid", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const cost = Math.round(2500 * scale(c));
  const what = p.values.includes("freedom") ? `${n} has started leaving travel brochures on the table and not mentioning them.` : p.values.includes("ambition") ? `${n} has stopped talking about work and started talking about the job ${fill("{he}", r)} didn't take.` : p.values.includes("fun") ? `${n} has bought a bike, a different haircut, and a completely new group of friends, very quickly.` : `${n} sits on the edge of the bed in the evenings and doesn't say what's the matter.`;
  const text = `${what} One night ${fill("{he}", r)} asks you, very seriously: "Is this it? Is this the whole thing?" There's no answer in the question. ${fill("{He}", r)} just needs somebody to be in it with ${fill("{him}", r)}.`;
  const act = (fn: (cc: Character, rr: Relationship, uu: NonNullable<Relationship["union"]>) => string) => (cc: Character): void => {
    const rr = rel(cc, r.id); if (!rr) return;
    const uu = ensureUnion(cc, rr)!; done(cc);
    uu.mid = cc.age;
    result.text = fn(cc, rr, uu);
  };
  return scene(r, "unmid", text, [
    { label: "Ask what they actually want", sublabel: "And mean it", tone: "good", effect: act((cc, rr, uu) => { uu.close = clamp(r1(uu.close + 6)); uu.spark = clamp(r1(uu.spark + 4)); uu.mid = cc.age - 3; return `You asked, and then spent a month asking again. It turned out to be a few specific things, most of them smaller and more possible than either of you had feared. ${n} stopped looking at the door.`; }), resultText: () => result.text },
    { label: "Join in", sublabel: money(cost), disabled: c.money < cost, effect: act((cc, rr, uu) => { cc.money -= cost; uu.spark = clamp(r1(uu.spark + 12)); uu.close = clamp(r1(uu.close + 4)); changeStat(cc, "happiness", 3, "Starting something new"); return `You said yes to the thing, whatever it was, and did it with ${n}, badly, at the same speed. It cost real money. It also felt like being twenty-eight.`; }), resultText: () => result.text },
    { label: "Tell them to grow up", tone: "danger", effect: act((cc, rr, uu) => { uu.close = clamp(r1(uu.close - 8)); uu.spark = clamp(r1(uu.spark - 4)); tell(rr, cc.age, "belittled", "You told them to grow up when they were frightened.", -3); return `You said you both had responsibilities and this wasn't the time. It was practical, and ${n} took it like a door closing.`; }), resultText: () => result.text },
    { label: "Give them space", sublabel: "Trust it'll pass", effect: act((cc, rr, uu) => { uu.close = clamp(r1(uu.close - 1)); return `You didn't push. You let ${n} be, and ${n} was, for a while, somewhere else. It did pass, mostly. You never quite found out what it had been.`; }), resultText: () => result.text },
  ]);
});

// ------------------------------------------------------------------ the end of something

registerDecision("unApart", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || u.sep || !r.married) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const open = p.conflict === "withdraws"
    ? `${n} has been spending nights at ${fill("{his}", r)} sister's. Tonight ${fill("{he}", r)} comes home to say it properly.`
    : p.conflict === "confronts"
      ? `${n} sits you down and says it plainly, which is the kindest way to say it.`
      : `${n} has been rehearsing this, and it shows.`;
  const text = `${open} "I think we need time apart. I don't know if it's forever. I know I can't do it like this."`;
  const sep = (cc: Character, leaver: "you" | "them", by: "you" | "them") => { const rr = rel(cc, r.id)!; startSeparation(cc, rr, by, leaver); };
  return scene(r, "unapart", text, [
    { label: "Ask for counselling first", sublabel: "Before anyone moves out", tone: "good", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; done(cc); const ok = random() < clamp(0.35 + uu.close / 160 + (p.temper === "generous" || p.temper === "steady" ? 0.12 : 0) - (p.conflict === "withdraws" ? 0.1 : 0), 0.1, 0.8); if (ok) { result.text = `${n} was quiet for a long time. "Six sessions," ${fill("{he}", rr)} said. "And if nothing changes, I go." You'd take it.`; return counsellingEvent(cc, rr) ?? undefined; } sep(cc, "them", "them"); result.text = `"I've done counselling in my head for two years," ${n} said. "I'm going." ${fill("{He}", rr)} packed a bag that night.`; }, resultText: () => result.text },
    { label: "Agree, and be the one to go", sublabel: "You'll move out", effect: (cc) => { done(cc); sep(cc, "you", "them"); result.text = `You said you understood, and you found a place that week. ${n} stood in the hall as you took the last box. Neither of you said "goodbye". Neither of you said "see you soon" either.`; }, resultText: () => result.text },
    { label: "Agree, and let them go", sublabel: `${n} will move out`, effect: (cc) => { done(cc); sep(cc, "them", "them"); result.text = `${n} took what ${fill("{he}", r)} needed for a few weeks and the house stopped sounding like a house.`; }, resultText: () => result.text },
    { label: "Say you want a divorce", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id); done(cc); if (rr) result.text = endPartnership(cc, rr, true) + ` You didn't ask for time. You asked for the end.`; }, resultText: () => result.text },
  ]);
});

registerDecision("unApartEnd", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const u = r && ensureUnion(c, r);
  if (!r || !u || !u.sep) return null;
  const n = first(r);
  const p = personaOf(r);
  const forced = !!d.data?.forced;
  const away = c.age - u.sep.since;
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const text = forced
    ? `It's been ${away} years. Nobody decided; the years did. The arrangement has become the marriage, and a solicitor's letter has arrived asking what you intend. ${n} has already said ${fill("{he}", r)} won't be the one to answer it.`
    : `${away === 1 ? "A year" : `${away} years`} apart. ${u.close >= 50 ? `You've still been speaking, and each conversation has been a little longer.` : u.close >= 30 ? `The conversations are shorter now, and about logistics.` : `You mostly hear about each other through other people.`} ${n} says: "We should decide. Not for them, not for the house. For us."`;
  const chance = clamp(0.22 + u.close / 150 + (u.helped !== undefined ? 0.12 : 0) + (p.temper === "generous" || p.temper === "steady" ? 0.1 : p.temper === "proud" ? -0.1 : 0) + (p.conflict === "keeps score" ? -0.1 : 0) + ((r.trust ?? 80) < 50 ? -0.15 : 0) - u.issues.length * 0.04, 0.05, 0.85);
  const choices: EventChoice[] = [
    { label: "Ask them to come home", sublabel: "Try again, properly", tone: "good", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; done(cc); if (random() < chance) { endSeparation(cc, rr, "together"); result.text = `${n} was quiet, and then said, "Okay. On one condition: we do this differently." You agreed to that, and to the counselling, and to a lot of things you hadn't known you could say. It wasn't a fresh start. It was better: a real one.`; } else { const uu = ensureUnion(cc, rr)!; uu.close = clamp(r1(uu.close - 5)); result.text = `${n} held your gaze for a long time. "I wanted to be able to say yes." ${fill("{He}", rr)} couldn't, and that's the whole sentence. You both knew what happened next.`; const ev = scene(rr, "unapart3", `${n} says gently that ${fill("{he}", rr)} thinks it's time to make it official.`, [{ label: "Agree", effect: (c2) => { const r2 = rel(c2, r.id); if (r2) result.text = endPartnership(c2, r2, false) + ` It was quiet, and kind, and the saddest part of it was how calm both of you were.`; }, resultText: () => result.text }, { label: "Ask for more time", effect: (c2) => { const r2 = rel(c2, r.id); if (r2?.union?.sep) r2.union.sep.since = c2.age; result.text = `${n} agreed to another year, and not a day longer.`; }, resultText: () => result.text }]); return ev; } }, resultText: () => result.text },
    { label: "File for divorce", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id); done(cc); if (rr) result.text = endPartnership(cc, rr, false) + ` You'd both known for a long time.`; }, resultText: () => result.text },
  ];
  if (!forced) choices.push({ label: "Keep things as they are, for now", sublabel: "Another year", effect: (cc) => { done(cc); const rr = rel(cc, r.id); const uu = rr && ensureUnion(cc, rr); if (uu) uu.close = clamp(r1(uu.close - 2)); result.text = `You agreed to wait, and the waiting settled around you like weather.`; }, resultText: () => result.text });
  return scene(r, "unapartend", text, choices);
});

// ------------------------------------------------------------------ things you can do

export type UnionKey = "stateOfUs" | "getaway" | "askSpace" | "comeHome" | "renewVows";
export const UNION_KEYS: UnionKey[] = ["stateOfUs", "getaway", "askSpace", "comeHome", "renewVows"];
export const UNION_CAPS: Record<UnionKey, number> = { stateOfUs: 1, getaway: 1, askSpace: 1, comeHome: 1, renewVows: 1 };
export const isUnionKey = (k: string): k is UnionKey => (UNION_KEYS as string[]).includes(k);

export function unionLock(c: Character, r: Relationship, key: UnionKey): string | null {
  if (r.type !== "partner" || !r.alive) return "n/a";
  if (c.age < 18 || ageOf(c, r) < 18) return "n/a";
  const u = r.union;
  if (r.blocked || r.status === "estranged") return "They won't talk to you";
  const sep = !!u?.sep;
  const yrs = u ? yearsTogether(c, r) : 0;
  switch (key) {
    case "stateOfUs":
      return sep ? "n/a" : null;
    case "getaway":
      if (sep) return "n/a";
      return c.money < Math.round(600 * scale(c)) ? `${money(600 * scale(c))} for a weekend` : null;
    case "askSpace":
      if (sep || !u || (!r.married && yrs < 2)) return "n/a";
      if (u.close >= 60 && u.issues.length === 0 && u.strain < 45) return "n/a"; // nothing to need space from
      return null;
    case "comeHome":
      return sep ? null : "n/a";
    case "renewVows":
      if (!r.married || sep || !u) return "n/a";
      if (yrs < 5) return "Five years first";
      if (u.vows !== undefined && c.age - u.vows < 8) return "You did, recently";
      if (u.close < 60) return "Not while it's like this";
      return null;
  }
}

export function counsellingEvent(c: Character, r: Relationship): LifeEvent | null {
  const u = ensureUnion(c, r);
  if (!u) return null;
  const n = first(r);
  const p = personaOf(r);
  const fee = Math.round(450 * scale(c));
  const result = { text: "" };
  return scene(r, "uncouns", `The counsellor's office has two armchairs and a box of tissues placed exactly between them. ${n} ${p.conflict === "withdraws" ? "sits with arms folded, which is a position, not a mood" : p.conflict === "keeps score" ? "has brought notes" : p.conflict === "confronts" ? "is ready to say everything at once" : "keeps saying everything is fine"}. How do you go in?`, [
    { label: "Open, and honest", sublabel: `${money(fee)} a session`, tone: "good", disabled: c.money < fee, effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; cc.money -= fee; const p2 = personaOf(rr); const ok = random() < clamp(0.5 + uu.close / 220 + (p2.conflict === "confronts" ? 0.1 : p2.conflict === "withdraws" ? -0.1 : p2.conflict === "keeps score" ? -0.04 : 0.02) + Math.min(3, uu.tried ?? 0) * 0.05, 0.2, 0.88); uu.tried = (uu.tried ?? 0) + 1; uu.helped = cc.age; if (ok) { uu.close = clamp(r1(uu.close + 9)); uu.spark = clamp(r1(uu.spark + 3)); const t = topIssue(rr); if (t) easeIssue(rr, t.key, 2); if ((rr.trust ?? 80) < 80) rr.trust = clamp((rr.trust ?? 80) + 6); remember(cc, "counselling_worked", `Counselling helped you and ${n} hear each other again.`, "Love", { who: rr.name, unique: false }); result.text = `Forty minutes in, the counsellor asked one question and you both started to answer at once, and stopped. ${n} said, "That's the first time I've heard you say that." You left holding hands without noticing.`; } else { uu.close = clamp(r1(uu.close + 1)); result.text = `The counsellor was kind, and the hour was long, and you and ${n} ended up having the argument you'd had at home, with better chairs. It wasn't nothing. It wasn't enough yet.`; } }, resultText: () => result.text },
    { label: "Go through the motions", sublabel: `${money(fee)}, for show`, tone: "danger", disabled: c.money < fee, effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; cc.money -= fee; uu.tried = (uu.tried ?? 0) + 1; uu.helped = cc.age; uu.close = clamp(r1(uu.close - 1)); result.text = `You said the words that sounded right and nodded at the right places. The counsellor, who had seen it before, said nothing. ${n} said nothing either, in the car, all the way home.`; }, resultText: () => result.text },
  ]);
}

function stateOfUsEvent(c: Character, r: Relationship): LifeEvent {
  const u = ensureUnion(c, r)!;
  const n = first(r);
  const p = personaOf(r);
  const unaired = u.issues.filter((i) => !i.aired);
  const will = p.conflict === "confronts" || p.conflict === "keeps score" || (p.conflict === "withdraws" && u.close >= 45) || (p.conflict === "smooths" && (u.close >= 55 || u.talked === c.age - 1 || u.talked === c.age - 2));
  const result = { text: "" };
  const open = `You picked a quiet evening and asked, simply, how things really were between you.`;
  if (!will || u.issues.length === 0) {
    return scene(r, "unstate", `${open} ${will ? `${n} thought about it, and said honestly that ${fill("{he}", r)} didn't have a list. "We're all right. Mostly. Keep asking me, though."` : `${n} smiled and said everything was fine, in a voice so even that you weren't sure.`}`, [
      { label: "Take it at face value", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; uu.talked = cc.age; uu.close = clamp(r1(uu.close + 2)); result.text = `You let it be enough. ${n} looked relieved in a way you decided not to examine.`; }, resultText: () => result.text },
      { label: "Ask again, more gently", sublabel: "Make it safe to say", tone: "good", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; uu.talked = cc.age; uu.close = clamp(r1(uu.close + 3)); const t = topIssue(rr, false); if (t && (will || random() < 0.5)) { t.aired = true; result.text = `${n} was quiet, then said: ${saysOf(rr, t.key)} It came out small and hurried, as if it had been practising.`; return scene(rr, "unstate2", result.text, responseChoices(cc, rr, t.key, () => undefined, { text: "" })); } result.text = `You asked again, and left room. ${n} said, eventually, "Honestly, it's nice that you're asking." That was all there was, this time.`; }, resultText: () => result.text },
    ]);
  }
  const t = [...u.issues].sort((a, b) => b.w - a.w)[0];
  for (const i of unaired) if (p.conflict === "keeps score" || i === t) i.aired = true;
  const list = u.issues.filter((i) => i.aired).map((i) => issueLabel(i.key).toLowerCase());
  return scene(r, "unstate", `${open} ${n} took a breath. ${p.conflict === "keeps score" ? `"All right. Since you asked." The list, when it came, covered ${list.slice(0, 3).join(", ")}${list.length > 3 ? " and more" : ""}. ` : ""}"${closeWord(u.close) === "Inseparable" ? "Honestly? Not a lot." : "Honestly?"} ${saysOf(r, t.key).replace(/^"|"$/g, "")}"`, responseChoices(c, r, t.key, (cc) => { const rr = rel(cc, r.id); if (rr?.union) rr.union.talked = cc.age; }, result));
}

function getawayEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const kids = c.relationships.filter((k) => k.type === "child" && k.alive && !k.hidden && k.status !== "placed" && ageOf(c, k) < 12);
  const grand = c.relationships.find((x) => (x.type === "mother" || x.type === "father") && x.alive && x.level >= 50 && ageOf(c, x) < 85);
  const sitter = kids.length && !grand ? Math.round(300 * scale(c)) : 0;
  const options = [
    { label: "A weekend away", cost: Math.round(600 * scale(c)), close: 7, spark: 9, line: `You spent two days somewhere with a view and no schedule. The best part was a Saturday morning where nobody was in a hurry.` },
    { label: "A proper week somewhere good", cost: Math.round(2600 * scale(c)), close: 11, spark: 15, line: `A week of sea and long dinners. By day four you'd stopped talking about home, and by day six you'd stopped checking your phones.` },
    { label: "A trip you'll talk about for years", cost: Math.round(7000 * scale(c)), close: 15, spark: 20, line: `You went somewhere you'd both always said you would, and for ten days you were the people you'd been before the mortgage.` },
  ];
  const result = { text: "" };
  return scene(r, "ungetaway", `You and ${n} could do with time away from everything that's been going on. ${kids.length ? (grand ? `${first(grand)} has offered to look after the kids.` : `You'd need a sitter for the kids, which adds ${money(sitter)}.`) : ""} Where?`, [
    ...options.map((o): EventChoice => ({
      label: o.label, sublabel: money(o.cost + sitter), disabled: c.money < o.cost + sitter,
      effect: (cc) => {
        const rr = rel(cc, r.id); if (!rr) return;
        const uu = ensureUnion(cc, rr)!;
        cc.money -= o.cost + sitter;
        const cracks = uu.issues.some((i) => i.w >= 3) && random() < 0.2;
        const k = cracks ? 0.5 : 1;
        uu.close = clamp(r1(uu.close + o.close * k));
        uu.spark = clamp(r1(uu.spark + o.spark * k));
        changeStat(cc, "happiness", 5, "Time away together");
        cc.stress = clamp((cc.stress ?? 25) - 5);
        if (grand) grand.level = clamp(grand.level + 2);
        if (!cracks) remember(cc, "getaway", `You and ${n} went away together, just the two of you.`, "Love", { who: rr.name, unique: false });
        result.text = cracks ? `${o.line} It was also where the thing you hadn't dealt with finally came out, over a very nice dinner. It didn't ruin it. It also wasn't a holiday from it.` : o.line;
      },
      resultText: () => result.text,
    })),
    { label: "Not this year", effect: () => { result.text = ""; }, resultText: () => "" },
  ]);
}

function askSpaceEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const go = (leaver: "you" | "them", gentle: boolean) => (cc: Character): void => {
    const rr = rel(cc, r.id); if (!rr) return;
    const uu = ensureUnion(cc, rr)!;
    startSeparation(cc, rr, "you", leaver);
    uu.close = clamp(r1(uu.close + (gentle ? 0 : -4)));
    result.text = gentle
      ? `You said it as kindly as it can be said: that you weren't saying it was over, only that you couldn't breathe like this. ${n} was silent for a long while. "Okay." ${p.temper === "anxious" ? `${fill("{He}", rr)} was shaking.` : `${fill("{He}", rr)} was very still.`} "Thank you for not just leaving."`
      : `You said you needed to go. ${n} said, "For how long?" and you said you didn't know, which was the true answer and the worst one.`;
  };
  return scene(r, "unspace", `Things have reached the point where being in the same house isn't helping either of you. You've been rehearsing this for weeks: not the end, but a pause. ${n} is across the table. Whatever you say next will be remembered.`, [
    { label: "Tell them kindly, and go", sublabel: "You move out", effect: go("you", true), resultText: () => result.text },
    { label: "Ask them to stay somewhere else", sublabel: `${n} moves out`, effect: go("them", true), resultText: () => result.text },
    { label: "Just say you need to go", tone: "danger", effect: go("you", false), resultText: () => result.text },
    { label: "Never mind", effect: () => { result.text = ""; }, resultText: () => "" },
  ]);
}

function comeHomeEvent(c: Character, r: Relationship): LifeEvent {
  const u = ensureUnion(c, r)!;
  const n = first(r);
  const p = personaOf(r);
  const chance = clamp(0.2 + u.close / 150 + (u.helped !== undefined ? 0.12 : 0) + (p.temper === "generous" || p.temper === "steady" ? 0.1 : p.temper === "proud" ? -0.1 : 0) + (p.conflict === "keeps score" ? -0.1 : 0) + ((r.trust ?? 80) < 50 ? -0.15 : 0) - u.issues.length * 0.04, 0.05, 0.85);
  const result = { text: "" };
  return scene(r, "uncome", `You've thought about it for weeks. You ask ${n} to meet you somewhere neutral, a cafe with bad light and good cake, and you tell ${fill("{him}", r)} what you've come to say: you want to try again, properly, and you're ready to do the work this time.`, [
    { label: "Ask them to come home", tone: "good", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; if (random() < chance) { endSeparation(cc, rr, "together"); result.text = `${n} looked at the table for a long time. "I've been waiting for you to say that for a year." ${fill("{He}", rr)} came home that weekend, with fewer bags than you'd feared.`; } else { const uu = ensureUnion(cc, rr)!; uu.close = clamp(r1(uu.close - 3)); result.text = `${n} listened to every word, and said, kindly, "I believe you mean it. I just don't know that I can." You didn't push. It stayed with you for a long time.`; } }, resultText: () => result.text },
    { label: "Not yet", effect: () => { result.text = ""; }, resultText: () => "" },
  ]);
}

function renewVowsEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const cost = Math.round(600 * scale(c));
  const result = { text: "" };
  return scene(r, "unvows", `You've been together long enough, and through enough, that saying it again feels less like a ceremony and more like a reckoning. ${n} would, you suspect, cry. How do you do it?`, [
    { label: "Small, with the people who matter", sublabel: money(cost), tone: "good", disabled: c.money < cost, effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; cc.money -= cost; uu.close = clamp(r1(uu.close + 9)); uu.spark = clamp(r1(uu.spark + 8)); uu.vows = cc.age; changeStat(cc, "happiness", 6, "Saying it again"); remember(cc, "renewed_vows", `You and ${n} renewed your vows.`, "Love", { who: rr.name, unique: false }); result.text = `You said it again, in a garden, to a handful of people, and meant it differently the second time: not as a hope, but as a record. ${n} had written something, and read it, and laughed in the middle.`; }, resultText: () => result.text },
    { label: "Just the two of you", sublabel: "Free", effect: (cc) => { const rr = rel(cc, r.id); if (!rr) return; const uu = ensureUnion(cc, rr)!; uu.close = clamp(r1(uu.close + 6)); uu.spark = clamp(r1(uu.spark + 5)); uu.vows = cc.age; result.text = `You found a hill and said it to each other, in your own words, with the wind taking half of them. It was the best fifteen minutes of the year.`; }, resultText: () => result.text },
    { label: "Not this time", effect: () => { result.text = ""; }, resultText: () => "" },
  ]);
}

export function runUnionAction(c: Character, r: Relationship, key: UnionKey): LifeEvent | void {
  ensureUnion(c, r);
  switch (key) {
    case "stateOfUs": return stateOfUsEvent(c, r);
    case "getaway": return getawayEvent(c, r);
    case "askSpace": return askSpaceEvent(c, r);
    case "comeHome": return comeHomeEvent(c, r);
    case "renewVows": return renewVowsEvent(c, r);
  }
}

// the moment a partnership's job-loss clears
export function recoverWork(c: Character, r: Relationship): void {
  if (r.job === "Between jobs" && random() < 0.45) {
    r.job = pick(JOBS);
    c.yearLog.push(`${first(r)} found work again.`);
    const u = r.union;
    if (u) u.close = clamp(r1(u.close + 2));
  }
}
void randomInt;

// a marriage that has been dead for years is ended on paper, quietly (union.ts can't import the divorce itself)
onDeadMarriage((c, r) => { endPartnership(c, r, false); });
