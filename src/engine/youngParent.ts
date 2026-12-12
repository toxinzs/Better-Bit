import type { Character, EventChoice, LifeEvent, Relationship } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { ageOf, uid } from "./people";
import { fillTokens } from "./conversations";
import { livingIndex, inflation } from "./where";
import { tell } from "./personMemory";
import { remember } from "./memory";
import { hasFlag, setFlag } from "./school";
import { queueDecision, finishDecision, registerDecision } from "./decisionQueue";
import { dropOut } from "./higher";
import { dropOutOfSchool } from "./education";

// Being a parent at 18-24, while the rest of a life is still being built: school, college, a first job. Your
// family's reaction comes from who they are; money, grades and work all feel it; and there are real
// choices (move back home, push on, leave school, cut your hours). Adults only: pregnancy and parenthood
// anywhere in this game start at 18 at the earliest.

const first = (r: Relationship) => r.name.split(" ")[0];
const rel = (c: Character, id: string) => c.relationships.find((x) => x.id === id);
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const mateOf = (c: Character) => c.relationships.find((r) => r.type === "partner" && r.alive);

export const YOUNG_MIN = 18;
export const YOUNG_MAX = 24;

// a child of yours, little, in your care
export function littleOnes(c: Character): Relationship[] {
  return c.relationships.filter((r) => r.type === "child" && r.alive && r.status !== "placed" && !r.adoption && !r.hidden && ageOf(c, r) <= 5);
}

export const expecting = (c: Character): boolean => !!c.pregnancy && c.pregnancy.plan === "keep";

export function isYoungParent(c: Character): boolean {
  return c.age >= YOUNG_MIN && c.age <= YOUNG_MAX && (expecting(c) || littleOnes(c).length > 0);
}

// ------------------------------------------------------------------ how your family takes it

function speaker(c: Character): Relationship | undefined {
  const ps = c.relationships.filter((r) => r.alive && (r.type === "mother" || r.type === "father") && r.status !== "estranged");
  return ps.sort((a, b) => b.level - a.level)[0];
}

export function reactionOf(c: Character, r: Relationship): "supportive" | "quiet" | "furious" {
  const p = personaOf(r);
  let s = 0;
  if (p.values.includes("family")) s += 2;
  if (p.values.includes("loyalty")) s += 1;
  if (p.values.includes("ambition")) s -= 1;
  if (p.values.includes("faith")) s -= 1;
  if (p.values.includes("money")) s -= 1;
  if (p.temper === "generous") s += 2;
  else if (p.temper === "steady") s += 1;
  else if (p.temper === "volatile") s -= 2;
  else if (p.temper === "proud" || p.temper === "guarded") s -= 1;
  if (r.level >= 80) s += 1;
  if (r.level < 40) s -= 1;
  if (c.age >= 21) s += 1;
  if (c.age <= 19) s -= 1; // barely out of school yourself
  if (["high", "college"].includes(c.educationStage)) s -= 1; // a plan that's about to change
  const mate = mateOf(c);
  if (mate && (mate.married || mate.level >= 60)) s += 1;
  else if (!mate) s -= 1;
  s += Math.round((random() - 0.5) * 2);
  return s >= 3 ? "supportive" : s >= 0 ? "quiet" : "furious";
}

registerDecision("ypFamily", (c, _w, d) => {
  const r = rel(c, d.relId ?? "");
  const yp = c.youngParent;
  if (!r || !yp) return null;
  const n = first(r);
  const reaction = yp.reaction === "none" ? "quiet" : yp.reaction;
  const mate = mateOf(c);
  const kidWord = c.pregnancy ? "baby" : "child";
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const setSupport = (cc: Character, support: "family" | "partner" | "alone", home = false) => {
    const y = cc.youngParent;
    if (y) { y.support = support === "alone" && mate && mate.level >= 50 ? "partner" : support; y.home = home; }
  };
  const act = (fn: (cc: Character, rr: Relationship) => void): EventChoice["effect"] => (cc) => { const rr = rel(cc, r.id) ?? r; fn(cc, rr); done(cc); };

  const text =
    reaction === "supportive"
      ? `You tell ${n}. There's a long pause, and then ${n} is crying, and then laughing, and then asking if you've eaten. "We'll figure it out. Of course we will. Come here." You've been braced for the wrong thing.`
      : reaction === "quiet"
        ? `You tell ${n}. ${n} is very quiet. ${personaOf(r).temper === "proud" ? "Composed, and giving nothing away." : "Hands flat on the table."} "Okay," ${fillTokens("{he}", r)} says, eventually. "Okay. We'll talk." It isn't yes, and it isn't no.`
        : `You tell ${n}. ${personaOf(r).temper === "volatile" ? `${n} is on ${fillTokens("{his}", r)} feet before you've finished the sentence.` : `${n} goes very still.`} "You're twenty. You had a whole life lined up, and you've thrown it away. Do you have any idea what this costs?" Every word is something you were afraid of, and you were right to be.`;

  const choices: EventChoice[] =
    reaction === "supportive"
      ? [
          { label: "Move back home for a while", sublabel: "Cheaper, and you're not alone", tone: "good", effect: act((cc, rr) => { setSupport(cc, "family", true); rr.level = clamp(rr.level + 5); changeStat(cc, "happiness", 3, "Family close by"); result = `"Your room's still your room," ${n} said, as if it had never been in question. You moved back with a car full of boxes, and for the first time in weeks you slept.`; }), resultText: () => result },
          { label: "Accept their help, stay where you are", effect: act((cc, rr) => { setSupport(cc, "family"); rr.level = clamp(rr.level + 4); result = `${n} came round with a casserole and a list of things you'd need. It's a kind of love, and you took it.`; }), resultText: () => result },
          { label: "Say you want to do this on your own", sublabel: "Pride, and a harder year", effect: act((cc, rr) => { setSupport(cc, "alone"); rr.level = clamp(rr.level + 3); result = `${n} looked proud and worried at once. "The offer doesn't expire." You hope you'll be able to afford the pride.`; }), resultText: () => result },
        ]
      : reaction === "quiet"
        ? [
            { label: "Ask them straight for help", effect: act((cc, rr) => {
              if (random() < 0.62) { setSupport(cc, "family", random() < 0.4); rr.level = clamp(rr.level + 4); result = `${n} breathed out. "Yes. Of course yes. I just needed a day." It took the day, and then ${n} was all in.`; }
              else { setSupport(cc, "alone"); rr.level = clamp(rr.level - 3); result = `"I want to help," ${n} said, "and I can't, not like that. I'm sorry." It's honest, and it leaves you where you were.`; }
            }), resultText: () => result },
            { label: "Don't ask, but don't turn it down", effect: act((cc, rr) => { setSupport(cc, random() < 0.7 ? "family" : "alone"); rr.level = clamp(rr.level + 2); result = `A week later a box turned up on your doorstep: small clothes, a pram secondhand and scrubbed clean, and no note. That's how ${n} says things.`; }), resultText: () => result },
            { label: "Handle it yourself", effect: act((cc, rr) => { setSupport(cc, "alone"); rr.level = clamp(rr.level + 1); result = `"If that's what you want," ${n} said. It wasn't quite a yes and it wasn't a goodbye. You'll find out which it was.`; }), resultText: () => result },
          ]
        : [
            { label: "Hear them out", sublabel: "Take it, and don't fight", effect: act((cc, rr) => {
              rr.level = clamp(rr.level - 6); changeStat(cc, "happiness", -5, "A hard conversation");
              if (random() < 0.4) { setSupport(cc, "family"); result = `It went on a long time. Near the end ${n} ran out of words, and then, quietly, "...What do you need?" It isn't forgiveness. It's the first crack in the wall.`; }
              else { setSupport(cc, "alone"); result = `You let ${n} say all of it. It didn't change anything, and it cost you something to sit there. You went home to the two of you, and the third.`; }
            }), resultText: () => result },
            { label: "Stand your ground", tone: "danger", effect: act((cc, rr) => { rr.level = clamp(rr.level - 12); changeStat(cc, "happiness", -4, "A fight"); setSupport(cc, "alone"); if (random() < 0.2) rr.status = "distant"; result = `"This is my life," you said, and meant it, and watched ${n} not understand it. The door closed, not slammed, which was worse. It's going to be a while.`; }), resultText: () => result },
            { label: "Ask for help anyway", sublabel: "Swallow your pride", effect: act((cc, rr) => {
              if (random() < 0.3) { setSupport(cc, "family"); rr.level = clamp(rr.level - 2); result = `${n} said some things first, and then said yes, and that was how you knew ${fillTokens("{he}", r)} would be there in the end.`; }
              else { setSupport(cc, "alone"); rr.level = clamp(rr.level - 8); result = `"You made your choice," ${n} said. You'd known, and it still landed.`; }
            }), resultText: () => result },
          ];
  return { id: uid("ypfam"), minAge: 0, maxAge: 999, who: r.id, logText: () => "", text: () => `${text} (A ${kidWord}, at ${c.age}.)${mate ? "" : " You're doing this without a partner at your side."}`, choices };
});

// ------------------------------------------------------------------ the crossroads: school, work, money

registerDecision("ypCrossroads", (c, _w, d) => {
  const yp = c.youngParent;
  if (!yp) return null;
  const k = littleOnes(c)[0];
  if (!k) return null;
  const n = first(k);
  const college = c.educationStage === "college" || !!c.higher;
  const school = ["high", "middle"].includes(c.educationStage);
  const working = !!c.job;
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const help = yp.support !== "alone";
  const base = college
    ? `${n} is here, and you have a degree to get through. The library closes at ten; the baby doesn't sleep at night. Something has to give, and you get to choose what.`
    : school
      ? `You're still in school, and now there's ${n}. Some of your classmates are being kind. Some of them aren't. Your counsellor has "a few options" she'd like to talk through.`
      : working
        ? `The job doesn't care that there's a ${n}. You've been taking calls in the car park, and your manager has noticed the bags under your eyes.`
        : `You're twenty-something with a baby, no steady income, and a lot of forms. It would be easier if someone told you what to do. Nobody will.`;
  const choices: EventChoice[] = [];
  if (college) {
    choices.push(
      { label: "Push on, with a lighter load", sublabel: help ? "Your family's covering the gaps" : "A slow, hard road", tone: "good", effect: (cc) => { cc.helpBonus = (cc.helpBonus ?? 0) - (help ? 2 : 4); cc.stress = clamp((cc.stress ?? 25) + (help ? 4 : 9)); setFlag(cc, "yp-pushed-on"); result = `You dropped two classes and kept the rest. Some weeks the whole thing is held together by coffee and a friend's old notes. But you're still in.`; done(cc); }, resultText: () => result },
      { label: "Take it all on, and prove them wrong", sublabel: "Maximum strain", tone: "danger", effect: (cc) => { cc.helpBonus = (cc.helpBonus ?? 0) - 6; cc.stress = clamp((cc.stress ?? 25) + 15); changeStat(cc, "health", -3, "Exhaustion"); setFlag(cc, "yp-pushed-on"); result = `You kept the full load. You also got eleven hours of sleep across a whole week. It's not sustainable, and you know that, and you do it anyway.`; done(cc); }, resultText: () => result },
      { label: "Leave university", sublabel: "No qualification, but breathing room", effect: (cc) => { dropOut(cc, false); cc.stress = clamp((cc.stress ?? 25) - 8); setFlag(cc, "yp-left-school"); result = `You told the department you were leaving. The woman behind the desk said "Come back when you can," and you wrote it on your hand so you'd remember it was a possibility.`; done(cc); }, resultText: () => result },
    );
  } else if (school) {
    choices.push(
      { label: "Stay and graduate", sublabel: "Evening catch-up, a tough year", tone: "good", effect: (cc) => { cc.helpBonus = (cc.helpBonus ?? 0) - (help ? 1 : 3); cc.stress = clamp((cc.stress ?? 25) + 8); setFlag(cc, "yp-pushed-on"); result = `You stayed. People look, and you let them look. You will walk across that stage with a diploma and a baby on someone's hip, and it will be the loudest cheer in the room.`; done(cc); }, resultText: () => result },
      { label: "Leave school for now", sublabel: "You can finish later", effect: (cc) => { dropOutOfSchool(cc); cc.stress = clamp((cc.stress ?? 25) - 6); setFlag(cc, "yp-left-school"); result = `You left. It doesn't feel like quitting; it feels like a choice with a bad name. There's a GED in your future if you want it.`; done(cc); }, resultText: () => result },
    );
  } else if (working) {
    choices.push(
      { label: "Ask your manager for flexibility", effect: (cc) => { if (cc.job) { const ok = random() < 0.55 + (cc.job.rapport ?? 50) / 300; cc.job.rapport = clamp((cc.job.rapport ?? 50) + (ok ? 3 : -4)); result = ok ? `Your manager rearranged the rota without making a thing of it. "Family comes first." You'll remember that.` : `"We'll see what we can do," your manager said, in the tone of someone who won't. You stayed on the same hours, and slightly lower in her estimation.`; if (ok) cc.stress = clamp((cc.stress ?? 25) - 6); } done(cc); }, resultText: () => result },
      { label: "Pick up extra shifts", sublabel: "More money, less of everyone", effect: (cc) => { cc.money += Math.round(5200 * scale(cc)); cc.stress = clamp((cc.stress ?? 25) + 12); for (const r of littleOnes(cc)) r.level = clamp(r.level - 3); result = `You took every shift going. The money helped. ${n} learned the shape of the door.`; done(cc); }, resultText: () => result },
      { label: "Keep going as you are", effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 5); result = `You kept your head down and your hours the same, and learned how to cry in the stairwell with the door closed.`; done(cc); }, resultText: () => result },
    );
  } else {
    choices.push(
      { label: "Look for work, any work", effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 6); setFlag(cc, "yp-job-hunt"); result = `You filled in forms at the kitchen table with ${n} on your knee. It's slow, and you're doing it.`; done(cc); }, resultText: () => result },
      { label: "Ask for what you're owed", sublabel: "Benefits, help, the forms", effect: (cc) => { cc.money += Math.round(2400 * scale(cc)); result = `It took six phone calls and a waiting room. At the end of it there was an actual amount of money. Nobody tells you that asking is a skill.`; done(cc); }, resultText: () => result },
    );
  }
  return { id: uid("ypcross"), minAge: 0, maxAge: 999, who: k.id, logText: () => "", text: () => base, choices };
});

// ------------------------------------------------------------------ what other people say

registerDecision("ypJudge", (c, _w, d) => {
  const pool = c.relationships.filter((r) => r.alive && ["friend", "coworker", "classmate", "mother", "father", "sibling"].includes(r.type) && ageOf(c, r) >= 16 && r.status !== "estranged");
  if (pool.length === 0 || !isYoungParent(c)) return null;
  const r = pool[Math.floor(random() * pool.length)];
  const p = personaOf(r);
  const kind = (p.values.includes("family") || p.temper === "generous" ? 2 : 0) + (p.values.includes("ambition") || p.temper === "proud" || p.temper === "guarded" ? -2 : 0) + (r.level >= 65 ? 1 : 0) + Math.round((random() - 0.5) * 2);
  const n = first(r);
  let result = "";
  const done = (cc: Character) => finishDecision(cc, d.id);
  const gentle = kind >= 1;
  const text = gentle
    ? `${n} turns up with a bag of baby things. "Don't say anything. I was worried you'd say no." It's a small kindness at the right moment.`
    : `${n} says it in front of other people: "Honestly? I don't know how you're going to manage. You're so young." It's not even said unkindly. That's what stings.`;
  const choices: EventChoice[] = gentle
    ? [
        { label: "Accept it, gratefully", tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; rr.level = clamp(rr.level + 6); changeStat(cc, "happiness", 4, "Being looked after"); result = `You said thank you and meant it. ${n} just nodded. Some people will surprise you.`; done(cc); }, resultText: () => result },
        { label: "Insist you're fine", effect: (cc) => { const rr = rel(cc, r.id) ?? r; rr.level = clamp(rr.level - 2); result = `You said you were fine, which was a lie you both heard. ${n} left the bag anyway.`; done(cc); }, resultText: () => result },
      ]
    : [
        { label: "Say nothing, and keep going", effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 3); changeStat(cc, "happiness", -2, "A comment"); result = `You smiled and changed the subject. It sat in your stomach for days.`; done(cc); }, resultText: () => result },
        { label: "Tell them straight", tone: "good", effect: (cc) => { const rr = rel(cc, r.id) ?? r; const win = random() < 0.5; rr.level = clamp(rr.level + (win ? 3 : -8)); changeStat(cc, "happiness", win ? 3 : -3, "Standing up for yourself"); result = win ? `"I know exactly what I'm doing," you said. ${n} blinked, and then, to your surprise, apologised. People don't always know how it sounds.` : `"You don't get to say that," you said. ${n} bristled, and it got cold between you.`; done(cc); }, resultText: () => result },
        { label: "Prove them wrong, quietly", effect: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 4); changeStat(cc, "smarts", 1, "Determination"); result = `You added it to the list of things you'd prove. The list is getting long, and you're getting good at it.`; done(cc); }, resultText: () => result },
      ];
  return { id: uid("ypjudge"), minAge: 0, maxAge: 999, who: r.id, logText: () => "", text: () => text, choices };
});

// ------------------------------------------------------------------ the yearly squeeze

export function youngParentTick(c: Character): void {
  const on = isYoungParent(c);
  if (!on) {
    const y = c.youngParent;
    if (y && !y.eased && c.age > YOUNG_MAX) {
      y.eased = true;
      c.yearLog.push("The squeeze has eased. You're not a kid with a kid anymore; you're a parent, and a good one.");
    }
    return;
  }
  const mate = mateOf(c);
  // the first year: the family hears, and the early choices come up
  if (!c.youngParent) {
    const sp = speaker(c);
    const reaction = sp ? reactionOf(c, sp) : "none";
    c.youngParent = { since: c.age, reaction, support: mate && mate.level >= 55 ? "partner" : "alone" };
    remember(c, "young_parent", `Became a parent at ${c.age}.`, "Love", { unique: true });
    if (sp) {
      queueDecision(c, { kind: "ypFamily", relId: sp.id });
      tell(sp, c.age, "young_parent", "You told them you were having a baby, and you were so young.", reaction === "furious" ? -2 : 1);
    }
  }
  const yp = c.youngParent!;
  if (littleOnes(c).length > 0 && !hasFlag(c, "yp-crossroads")) {
    setFlag(c, "yp-crossroads");
    queueDecision(c, { kind: "ypCrossroads" });
  }
  if (littleOnes(c).length === 0) return; // expecting: the money and time come when the baby does

  // money: childcare, nappies, a bigger place; shared with whoever is carrying you
  const kids = littleOnes(c).length;
  let cost = 4800 * scale(c) * (1 + (kids - 1) * 0.6);
  if (yp.support === "family") cost *= yp.home ? 0.4 : 0.6;
  if (mate && mate.level >= 50) cost *= 0.7;
  cost = Math.round(cost);
  const paid = Math.min(cost, Math.max(0, c.money));
  c.money -= paid;
  const short = cost - paid;
  if (short > 0) { c.stress = clamp((c.stress ?? 25) + 6); changeStat(c, "happiness", -3, "Not being able to cover it all"); }
  c.yearLog.push(`Being a young parent is expensive: ${money(cost)} on childcare and baby things${yp.home ? " (even with a family home to share)" : yp.support === "family" ? " (your family chips in)" : short > 0 ? ", and you couldn't cover all of it" : ""}.`);

  // time and nerves
  const strain = yp.support === "alone" ? 7 : yp.support === "partner" ? 4 : 2;
  c.stress = clamp((c.stress ?? 25) + strain);
  const inCollege = !!c.higher && c.educationStage === "college";
  if (inCollege || ["high", "middle"].includes(c.educationStage)) c.helpBonus = (c.helpBonus ?? 0) - (yp.support === "alone" ? 3 : yp.support === "partner" ? 2 : 1);
  if (c.job) { c.job.rapport = clamp((c.job.rapport ?? 50) - (yp.support === "alone" ? 2 : 1)); c.job.perf = clamp((c.job.perf ?? 55) - (yp.support === "alone" ? 2 : 1)); }
  // the baby's other side: joy
  changeStat(c, "happiness", 4, "Your little one");
  if (yp.home) { const sp = speaker(c); if (sp) sp.level = clamp(sp.level + 2); }
  if (random() < 0.28) queueDecision(c, { kind: "ypJudge" });
}
