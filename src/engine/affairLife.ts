import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { uid } from "./people";
import { fillTokens } from "./conversations";
import { livingIndex, inflation } from "./where";
import { tell } from "./personMemory";
import { maybeLearn } from "./knowing";
import { canConceive, conceptionChance, partnerParty, playerParty, Protection } from "./intimacy";
import { buildCasualPregnancyEvent } from "./casual";
import { activeAffair, discoveryEvent, feelOf, heatOf, isBoss, isProfessor, mateOf, riskOf, trustOf } from "./affair";
import { finishDecision, queueDecision, registerDecision } from "./decisionQueue";

// Living an affair. Once you've said "keep seeing them" it isn't a roll of the dice every time: it has a status
// (how hot, how hidden, how they feel) and its own things to do: meet in secret, sneak a date, message them, cover
// your tracks, talk about where it's going, or end it. Everything adults only, and always secret from someone.

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

export type AffairKey = "meetSecret" | "sneakDate" | "textThem" | "coverTracks" | "affairTalk" | "endAffair";
export const AFFAIR_KEYS: AffairKey[] = ["meetSecret", "sneakDate", "textThem", "coverTracks", "affairTalk", "endAffair"];
export const AFFAIR_CAPS: Record<AffairKey, number> = { meetSecret: 4, sneakDate: 2, textThem: 3, coverTracks: 2, affairTalk: 1, endAffair: 1 };

export function affairLock(c: Character, r: Relationship, key: AffairKey): string | null {
  if (!activeAffair(c, r)) return "n/a";
  const a = r.affair!;
  const sc = scale(c);
  if (key === "sneakDate" && c.money < 90 * sc) return `${money(90 * sc)}`;
  if (key === "coverTracks" && (a.cover ?? 0) >= 30) return "Already well covered";
  if (key === "textThem" && a.paused) return "You've pulled back";
  return null;
}

const bumpAffair = (r: Relationship, heat: number, risk: number, cover = 0): void => {
  const a = r.affair!;
  a.heat = clamp((a.heat ?? 50) + heat);
  // being careful counts: what you've done to cover your tracks takes the edge off the risk
  const eff = risk > 0 ? Math.max(0, Math.round(risk * (1 - (a.cover ?? 0) / 60))) : risk;
  a.risk = clamp((a.risk ?? 10) + eff);
  a.cover = clamp((a.cover ?? 0) + cover, 0, 40);
};

// ------------------------------------------------------------------ meeting in secret

type Venue = { key: string; label: string; sub: string; cost: number; risk: number; heat: number; only?: (c: Character, r: Relationship) => boolean; line: (n: string) => string };
const VENUES: Venue[] = [
  { key: "theirs", label: "Their place", sub: "Easy, and out of sight", cost: 0, risk: 6, heat: 8, line: (n) => `You went to ${n}'s place, leaving the door unlocked behind you in your head.` },
  { key: "hotel", label: "A hotel across town", sub: "Costs money, hides well", cost: 120, risk: 3, heat: 10, line: (n) => `You met ${n} at a hotel on the far side of the city, two people who'd taken separate routes to get there.` },
  { key: "yours", label: "Your place, while they're out", sub: "Thrilling, and reckless", cost: 0, risk: 18, heat: 14, only: (c) => !!mateOf(c), line: (n) => `You let ${n} into the home you share with someone else. Every sound on the stairs made your heart stop.` },
  { key: "work", label: "After hours at work", sub: "Dangerous, and very hot", cost: 0, risk: 20, heat: 15, only: (c, r) => ["coworker", "teacher"].includes(r.type) || isBoss(r), line: (n) => `The office was empty except for you and ${n}. The cleaner's trolley rattled somewhere down the corridor, and neither of you moved.` },
  { key: "away", label: "A weekend away", sub: "Two days, a lie to tell at home", cost: 600, risk: 3, heat: 18, line: (n) => `You told a story at home about a conference, and spent two days with ${n} in a town where nobody knew either of you.` },
];

export function meetEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const sc = scale(c);
  return {
    id: uid("afmeet"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `You've arranged to see ${n}. Where? ${r.affair?.paused ? `(It's been quiet between you since you pulled back.)` : ""}`,
    choices: [
      ...VENUES.filter((v) => !v.only || v.only(c, r)).map((v): EventChoice => ({
        label: v.label,
        sublabel: v.cost > 0 ? `${v.sub} (${money(v.cost * sc)})` : v.sub,
        disabled: c.money < v.cost * sc,
        tone: v.risk >= 18 ? "danger" : undefined,
        effect: (cc) => {
          const rr = rel(cc, r.id) ?? r;
          cc.money -= Math.round(v.cost * scale(cc));
          if (rr.affair) rr.affair.paused = false;
          bumpAffair(rr, v.heat, v.risk);
          return togetherEvent(cc, rr, v);
        },
        resultText: () => "",
      })),
      { label: "Never mind", effect: () => {} },
    ],
  };
}

function togetherEvent(c: Character, r: Relationship, v: Venue): LifeEvent {
  const n = first(r);
  const p = personaOf(r);
  const f = feelOf(r);
  let result = "";
  const mood =
    f === "in love" ? `${n} looks at you like it's the only thing in the world, and that's both lovely and frightening.`
    : f === "attached" ? `${n} is happier to see you than ${fillTokens("{he}", r)} lets on.`
    : p.temper === "proud" ? `${n} is composed, and amused by how much you want this.`
    : `${n} greets you with the easy grin of someone who has no illusions.`;
  return {
    id: uid("aftogether"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `${v.line(n)} ${mood}`,
    choices: [
      { label: "Spend the night together", tone: "danger", effect: (cc) => { const rr = rel(cc, r.id) ?? r; return protectionStep(cc, rr, v, (t) => { result = t; }); }, resultText: () => result },
      { label: "Just talk", sublabel: "Closer, not hotter", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        rr.level = clamp(rr.level + 5);
        bumpAffair(rr, 2, 0);
        const learned = maybeLearn(cc, rr, 0.8);
        tell(rr, cc.age, "talked_secret", "You talked, properly, in the middle of something you shouldn't be in.", 1);
        result = `You talked until it was nearly light. ${n} said things ${fillTokens("{he}", rr)} doesn't say to most people.${learned ? ` ${learned}` : ""} (+5 bond)`;
        return aftermath(cc, rr);
      }, resultText: () => result },
      { label: "Keep it light", sublabel: "A drink, a laugh", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        rr.level = clamp(rr.level + 2);
        bumpAffair(rr, 4, -2);
        result = `You kept it to a drink and a long, loaded look. ${n} didn't push, and neither did you. It still felt like a secret.`;
        return aftermath(cc, rr);
      }, resultText: () => result },
      { label: "Call it off", sublabel: "End the affair", effect: (cc) => { return endEvent(cc, rel(cc, r.id) ?? r); }, resultText: () => "" },
    ],
  };
}

function protectionStep(c: Character, r: Relationship, v: Venue, say: (t: string) => void): LifeEvent | void {
  const me = playerParty(c);
  const them = partnerParty(c, r);
  if (!canConceive(c, me, them)) return night(c, r, "none", say);
  const anyBC = me.onBC || them.onBC;
  let result = "";
  const go = (pr: Protection): EventChoice["effect"] => (cc) => { const rr = rel(cc, r.id) ?? r; return night(cc, rr, pr, (t) => { result = t; say(t); }); };
  return {
    id: uid("afprot"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `It's going to happen, and there's a moment where one of you has to be the sensible one.`,
    choices: [
      { label: "Use a condom", sublabel: "Very low chance of pregnancy", effect: go("condom"), resultText: () => result },
      { label: "Rely on birth control", sublabel: anyBC ? "Low chance" : "Neither of you is on it", disabled: !anyBC, effect: go("bc"), resultText: () => result },
      { label: "Condom and birth control", sublabel: anyBC ? "Almost no chance" : "Neither of you is on it", disabled: !anyBC, effect: go("both"), resultText: () => result },
      { label: "No protection", sublabel: "A real chance of pregnancy", tone: "danger", effect: go("none"), resultText: () => result },
    ],
  };
}

const NIGHTS = [
  "It was easy, and urgent, and neither of you said the name of the person you were each going home to.",
  "You lost the whole night to it. When the light came up you were both quiet in the way people are when they know exactly what they're doing.",
  "It had the particular heat of something that isn't allowed. You didn't talk about afterwards.",
];

function night(c: Character, r: Relationship, protection: Protection, say: (t: string) => void): LifeEvent | void {
  const n = first(r);
  const a = r.affair!;
  a.times += 1;
  a.last = c.age;
  r.intimate = (r.intimate ?? 0) + 1;
  r.level = clamp(r.level + 3);
  r.favor = clamp((r.favor ?? 50) + 3);
  bumpAffair(r, 12, 3);
  changeStat(c, "happiness", 5, `A night with ${n}`);
  say(`${NIGHTS[randomInt(0, NIGHTS.length - 1)]} (+3 bond)`);
  tell(r, c.age, "secret_night", "You spent the night together, behind someone's back.", 1);
  const me = playerParty(c);
  const them = partnerParty(c, r);
  if (canConceive(c, me, them) && random() < conceptionChance(me, them, protection)) {
    const carrier: "player" | "partner" = me.bio === "female" ? "player" : "partner";
    return buildCasualPregnancyEvent(c, r, carrier);
  }
  return aftermath(c, r);
}

// a risky meeting can turn into a close call
function aftermath(c: Character, r: Relationship): LifeEvent | void {
  const mate = mateOf(c);
  if (!mate) return;
  if (random() < riskOf(r) / 220) return closeCallEvent(c, r, mate);
}

// ------------------------------------------------------------------ close calls and questions

export function closeCallEvent(c: Character, r: Relationship, mate: Relationship, done?: (cc: Character) => void): LifeEvent {
  const n = first(r);
  const m = first(mate);
  const kind = randomInt(0, 2);
  const text =
    kind === 0 ? `Your phone buzzes on the kitchen counter while ${m} is standing right beside it. The preview starts with ${n}'s name, and the first line of something that is not about work.`
    : kind === 1 ? `${m} borrows your phone to look something up, and your thumb is on the way to stopping it before you've decided to.`
    : `${m} comes home early. You can hear the key in the door, and ${n}'s coat is still on your chair.`;
  let result = "";
  const verbal = (c.talents?.verbal ?? 50) / 100;
  const fin = (cc: Character, ok: boolean, rr: Relationship, mm: Relationship, win: string, lose: string): LifeEvent | void => {
    done?.(cc);
    if (ok) { bumpAffair(rr, 3, -8); result = win; return; }
    result = lose;
    return discoveryEvent(cc, mm, rr, "caught", undefined, `${first(mm)} is not stupid. ${first(mm)} pieced it together, and the pieces were all ${first(rr)}.`);
  };
  const choices: EventChoice[] = [
    { label: "Say it's work", sublabel: "Calm, and plausible", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const mm = rel(cc, mate.id) ?? mate; const ok = random() < clamp(0.4 + verbal * 0.4 - riskOf(rr) / 300 + (trustOf(mm) - 60) / 250, 0.12, 0.88); return fin(cc, ok, rr, mm, `"It's just work," you said, and put it away, and ${m} nodded and went back to what ${fillTokens("{he}", mm)} was doing. You could hear your pulse for an hour.`, `"It's work," you said. It was the wrong tone, at the wrong speed.`); }, resultText: () => result },
    { label: "Make a joke of it", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const mm = rel(cc, mate.id) ?? mate; const ok = random() < clamp(0.3 + verbal * 0.35 - riskOf(rr) / 300, 0.1, 0.8); return fin(cc, ok, rr, mm, `You laughed, a beat early, and said something so ridiculous that ${m} laughed too. It worked. It shouldn't have.`, `You made a joke. ${m} didn't laugh.`); }, resultText: () => result },
    { label: "Tell the truth", sublabel: "Everything, right now", tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const mm = rel(cc, mate.id) ?? mate; done?.(cc); return discoveryEvent(cc, mm, rr, "confessed"); }, resultText: () => "" },
  ];
  return { id: uid("afclose"), minAge: 0, maxAge: 999, who: r.id, logText: () => "", text: () => text, choices };
}

registerDecision("afClose", (c, _w, d) => {
  const mate = mateOf(c);
  const other = rel(c, d.relId ?? "");
  if (!mate || !other || !activeAffair(c, other)) return null;
  return closeCallEvent(c, other, mate, (cc) => finishDecision(cc, d.id));
});

registerDecision("afAsk", (c, _w, d) => {
  const mate = mateOf(c);
  const other = rel(c, d.relId ?? "");
  if (!mate || !other || !activeAffair(c, other)) return null;
  const m = first(mate);
  const mp = personaOf(mate);
  let result = "";
  const trusting = (mp.temper === "generous" || mp.temper === "anxious" || mp.temper === "steady" ? 0.18 : -0.08) + (trustOf(mate) - 60) / 220;
  const done = (cc: Character) => finishDecision(cc, d.id);
  const resolve = (belief: number, win: string, lose: string) => (cc: Character): LifeEvent | void => {
    const rr = rel(cc, other.id) ?? other;
    const mm = rel(cc, mate.id) ?? mate;
    done(cc);
    if (random() < clamp(belief + trusting - riskOf(rr) / 250, 0.08, 0.85)) { result = win; bumpAffair(rr, 0, -20); mm.level = clamp(mm.level - 2); changeStat(cc, "happiness", -3, "Lying to someone you love"); return; }
    result = lose;
    return discoveryEvent(cc, mm, rr, "caught", undefined, `${m} doesn't believe you, and says so, and then asks to see your phone.`);
  };
  return {
    id: uid("afask"), minAge: 0, maxAge: 999, who: mate.id, logText: () => "",
    text: () => `${m} has gone quiet over dinner. "Can I ask you something," ${fillTokens("{he}", mate)} says, "and will you actually answer it? Is there someone else?"`,
    choices: [
      { label: "Deny it, calmly", tone: "danger", effect: resolve(0.5, `"No. Of course not," you said, holding ${m}'s eyes. ${m} searched your face for a long moment, and then, slowly, let it go.`, `"No," you said. ${m} nodded slowly, in a way that wasn't agreement.`), resultText: () => result },
      { label: "Turn it back on them", sublabel: "Make it about their trust", tone: "danger", effect: resolve(0.32, `"Where is this coming from? Do you actually trust me?" It was a cruel move, and it worked: ${m} apologised.`, `"Do you trust me?" you said. "Not right now," ${m} said, quietly.`), resultText: () => result },
      { label: "Come clean", tone: "good", effect: (cc) => { const rr = rel(cc, other.id) ?? other; const mm = rel(cc, mate.id) ?? mate; done(cc); return discoveryEvent(cc, mm, rr, "confessed"); }, resultText: () => "" },
    ],
  };
});

// ------------------------------------------------------------------ smaller things to do

export function textThem(c: Character, r: Relationship): LifeEvent | void {
  const n = first(r);
  const lines = [
    `You sent ${n} something you'd never have said in daylight. The reply took four seconds.`,
    `You and ${n} traded messages all evening, in the gaps between what you were supposed to be doing.`,
    `${n} sent a photo with no caption. You looked at it for far too long.`,
  ];
  bumpAffair(r, 6, 3);
  r.level = clamp(r.level + 2);
  c.yearLog.push(`${lines[randomInt(0, lines.length - 1)]} (+2 bond)`);
  const mate = mateOf(c);
  if (mate && random() < 0.06 + riskOf(r) / 500) return closeCallEvent(c, r, mate);
}

export function sneakDateEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const sc = scale(c);
  let result = "";
  const opts: { label: string; sub: string; cost: number; risk: number; heat: number; lvl: number; line: string }[] = [
    { label: "Dinner across town", sub: "Candlelight, far from anyone you know", cost: 90, risk: 5, heat: 6, lvl: 6, line: `You and ${n} had dinner somewhere neither of you had ever been, and for two hours you were just two people who liked each other.` },
    { label: "A day trip", sub: "Out of the city, back by dark", cost: 250, risk: 3, heat: 9, lvl: 8, line: `You spent a whole day with ${n} somewhere with a view, and for once nothing was hidden but the reason you were there.` },
    { label: "A crowded gig", sub: "Free, and hard to be spotted in", cost: 0, risk: 9, heat: 6, lvl: 5, line: `You lost yourselves in a crowd of strangers, shoulder to shoulder, and held hands where nobody could see.` },
  ];
  return {
    id: uid("afdate"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `A date with ${n}, away from everyone who knows you. Where?`,
    choices: [
      ...opts.map((o): EventChoice => ({
        label: o.label, sublabel: o.cost > 0 ? `${o.sub} (${money(o.cost * sc)})` : o.sub, disabled: c.money < o.cost * sc,
        effect: (cc) => { const rr = rel(cc, r.id) ?? r; cc.money -= Math.round(o.cost * scale(cc)); rr.level = clamp(rr.level + o.lvl); bumpAffair(rr, o.heat, o.risk); changeStat(cc, "happiness", 4, "A stolen evening"); result = `${o.line} (+${o.lvl} bond${o.cost > 0 ? `, -${money(o.cost * scale(cc))}` : ""})`; return aftermath(cc, rr); },
        resultText: () => result,
      })),
      { label: "Never mind", effect: () => {} },
    ],
  };
}

export function coverEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const sc = scale(c);
  let result = "";
  const p = personaOf(r);
  return {
    id: uid("afcover"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `The messages, the receipts, the story at home: it all adds up if anyone looks. How careful do you want to be?`,
    choices: [
      { label: "Get a second phone", sublabel: `Pays for itself in peace of mind (${money(80 * sc)})`, disabled: c.money < 80 * sc, effect: (cc) => { const rr = rel(cc, r.id) ?? r; cc.money -= Math.round(80 * scale(cc)); bumpAffair(rr, 0, -10, 18); result = `You bought a cheap phone and hid it where nobody would look. You and ${n} stopped using the old thread. It's a little sad how fast it became routine.`; }, resultText: () => result },
      { label: "Settle a cover story with them", effect: (cc) => { const rr = rel(cc, r.id) ?? r; bumpAffair(rr, 0, -6, 12); if (p.values.includes("honesty") || p.values.includes("faith")) { rr.level = clamp(rr.level - 3); result = `${n} agreed, but didn't like it. "I hate lying about this," ${fillTokens("{he}", rr)} said. "I'm going to keep doing it, and I hate it."`; } else result = `You and ${n} agreed a story, in case anyone ever asked. It came very easily to both of you, which tells you something.`; }, resultText: () => result },
      { label: "Delete everything", sublabel: "Free, and only a little help", effect: (cc) => { const rr = rel(cc, r.id) ?? r; bumpAffair(rr, 0, -4, 6); result = `You went through your phone and wiped it clean. You felt like a criminal, which is the point of being careful.`; }, resultText: () => result },
      { label: "Never mind", effect: () => {} },
    ],
  };
}

// ------------------------------------------------------------------ where is this going

export function talkEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  const m = mateOf(c) ? first(mateOf(c)!) : "them";
  const f = feelOf(r);
  const p = personaOf(r);
  let result = "";
  const intro =
    f === "in love" ? `${n} has been quiet. Then, all at once: "I think about you all the time. I need to know what this is."`
    : f === "attached" ? `${n} says, carefully, "Can I ask where you think this is going? I'm not asking for anything. I'm just asking."`
    : `${n} stretches out on the sofa. "So what is this, exactly? Because I'm happy with it. I just want to know we mean the same thing."`;
  return {
    id: uid("aftalk"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => intro,
    choices: [
      { label: "It stays exactly as it is", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        const ok = random() < (f === "casual" ? 0.85 : f === "attached" ? 0.55 : 0.32) + (p.values.includes("freedom") ? 0.15 : 0) - (p.values.includes("loyalty") ? 0.1 : 0);
        if (ok) { rr.level = clamp(rr.level + 1); result = `${n} nodded slowly. "Okay. As long as we're both honest about it." You're both lying a little, but it's mutual.`; }
        else { rr.level = clamp(rr.level - 7); bumpAffair(rr, -8, 4); result = `${n} looked away. "Right. Fine." It wasn't fine, and it's going to be somewhere between you now.`; }
      }, resultText: () => result },
      { label: `Promise you'll leave ${m}, eventually`, sublabel: "A lie, or a plan", tone: "danger", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        rr.level = clamp(rr.level + 8); bumpAffair(rr, 6, 2);
        if (rr.affair) rr.affair.promised = cc.age;
        result = `${n}'s whole face changed. "Really? You mean that?" You said you did. It's going to be very hard to take back.`;
      }, resultText: () => result },
      ...(f !== "casual" ? [{ label: "Say you love them", sublabel: "It's true, or it's close", tone: "danger" as const, effect: (cc: Character) => {
        const rr = rel(cc, r.id) ?? r;
        rr.level = clamp(rr.level + 10); bumpAffair(rr, 10, 4);
        if (rr.affair) rr.affair.loved = true;
        result = `${n} said it back so quickly it was almost a collision. It's the happiest you've been in months, and the most dangerous thing you've ever said.`;
      }, resultText: () => result }] : []),
      { label: "Pull back for a while", sublabel: "Pause it, and cool down", effect: (cc) => {
        const rr = rel(cc, r.id) ?? r;
        if (rr.affair) rr.affair.paused = true;
        rr.level = clamp(rr.level - 4); bumpAffair(rr, -15, -15);
        result = `You told ${n} you needed space to think. ${n} said ${fillTokens("{he}", rr)} understood, which is what people say when they don't. You're on pause.`;
      }, resultText: () => result },
      { label: "Tell them it has to end", tone: "danger", effect: (cc) => endEvent(cc, rel(cc, r.id) ?? r), resultText: () => "" },
    ],
  };
}

// ------------------------------------------------------------------ ending it

export function endEvent(c: Character, r: Relationship): LifeEvent {
  const n = first(r);
  let result = "";
  const f = feelOf(r);
  const p = personaOf(r);
  const risky = (f === "in love" ? 0.34 : f === "attached" ? 0.14 : 0.03) + (p.temper === "volatile" || p.temper === "proud" ? 0.18 : 0) + (r.affair?.promised ? 0.15 : 0);
  const end = (kind: "kind" | "cold") => (cc: Character): void => {
    const rr = rel(cc, r.id) ?? r;
    if (rr.affair) { rr.affair.ongoing = false; rr.affair.paused = false; rr.affair.heat = 0; rr.affair.risk = clamp((rr.affair.risk ?? 10) - 10); }
    rr.casual = false;
    rr.level = clamp(rr.level - (kind === "kind" ? 14 : 28));
    changeStat(cc, "happiness", kind === "kind" ? -4 : -2, "Ending it");
    const spill = random() < risky * (kind === "kind" ? 0.6 : 1.5);
    const m = mateOf(cc);
    if (spill && m) {
      queueDecision(cc, { kind: "afCaught", relId: m.id, data: { otherId: rr.id, by: "them" } });
      result = `${kind === "kind" ? `You told ${n} as gently as you could.` : `You ended it flatly.`} ${n} went very still. "You'll regret this," ${fillTokens("{he}", rr)} said, and walked out. You have a bad feeling about it.`;
    } else {
      result = kind === "kind"
        ? `You told ${n} it was over, and why, and that it wasn't ${fillTokens("{his}", rr)} fault. ${n} cried a little, and thanked you for being honest, and left. It's a clean ending, as those go.`
        : `You ended it in a few cold sentences. ${n} stared at you as if you'd changed shape, and then, without a word, left. It's over.`;
    }
  };
  return {
    id: uid("afend"), minAge: 0, maxAge: 999, who: r.id, logText: () => "",
    text: () => `You've decided it's over with ${n}. How do you do it?`,
    choices: [
      { label: "Kindly, and honestly", tone: "good", effect: end("kind"), resultText: () => result },
      { label: "Coldly, and quickly", effect: end("cold"), resultText: () => result },
      { label: "Not yet", effect: () => {} },
    ],
  };
}

// ------------------------------------------------------------------ dispatcher for interactions.ts

export function runAffairAction(c: Character, r: Relationship, key: AffairKey): LifeEvent | void {
  switch (key) {
    case "meetSecret": return meetEvent(c, r);
    case "sneakDate": return sneakDateEvent(c, r);
    case "textThem": return textThem(c, r);
    case "coverTracks": return coverEvent(c, r);
    case "affairTalk": return talkEvent(c, r);
    case "endAffair": return endEvent(c, r);
  }
}

export const isAffairKey = (k: string): k is AffairKey => (AFFAIR_KEYS as string[]).includes(k);
// (kept so boss/professor flavour can be read elsewhere)
export const affairFlavor = (c: Character, r: Relationship): string => (isBoss(r) ? "your boss" : isProfessor(c, r) ? "your professor" : "");
export { heatOf };
