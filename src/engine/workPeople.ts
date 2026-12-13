import type { Character, EventChoice, LifeEvent, Relationship, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { ageOf } from "./people";
import { fillTokens } from "./conversations";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell } from "./personMemory";
import { partnerNow, ensureUnion, addIssue, easeIssue } from "./union";
import { promoCheck } from "./career";
import {
  addWin, bossChange, bossOf, bossStyle, ensureWork, ensureWorkplace, fullTime, hasBenefit, rel, STYLE, styleOf, topOfLadder, weeklyHours,
} from "./workplace";
import { first, partnerReacts, pick, scene, withResult } from "./workLife";

// The people at work, as a thread: the boss who runs the room their way, the one who takes you
// under their wing, the one who wants your step, the day the kid's recital lands on the deadline, the
// reorganisation that changes who you answer to. At most one a year, chosen by who is actually there.

const fill = (t: string, r: Relationship) => fillTokens(t, r);
const bump = (c: Character, n: number) => { if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) + n); };
const perf = (c: Character, n: number) => { if (c.job) c.job.perf = clamp((c.job.perf ?? 55) + n); };
const burn = (c: Character, n: number) => { const w = ensureWork(c); w.burn = clamp(w.burn + n); };
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const rep = (c: Character, n: number) => { const w = ensureWork(c); w.rep = clamp(w.rep + n); };

const THINGS = ["the pricing proposal", "the onboarding redesign", "the quarterly report", "the supplier renegotiation", "the new rota", "the customer survey", "the training pack", "the audit response"];

// ------------------------------------------------------------------ the boss, run their way

registerDecision("wkBoss", (c, _world, d) => {
  const boss = bossOf(c);
  const j = c.job;
  if (!boss || !j || !fullTime(c)) return null;
  const style = styleOf(boss);
  const p = personaOf(boss);
  const wp = ensureWorkplace(c)!;
  const n = first(boss);
  const thing = THINGS[Math.abs((c.age * 7 + (j.title.length || 3))) % THINGS.length];
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const big = j.company?.size !== "Small business";
  const make = (text: string, cs: EventChoice[]) => scene("wkboss", text, withResult(result, cs), boss.id);

  if (style === "credit-taker") {
    const reaction = p.conflict === "confronts" ? () => { bump(c, 4); rep(c, 2); return `${n} didn't flinch. "You're right. I should have named you." And, to be fair, next time ${fill("{he}", boss)} did.`; }
      : p.conflict === "smooths" ? () => `${n} apologised warmly and fluently, and nothing at all changed.`
      : p.conflict === "keeps score" ? () => { bump(c, -4); tell(boss, c.age, "called_me_out", "You told them they'd taken your credit.", -1); return `${n} smiled and said "of course", and you could feel it going into a file with your name on it.`; }
      : () => { bump(c, -2); return `${n} avoided you for a week and then acted as if nothing had been said.`; };
    return make(`You spent three weeks on ${thing}. In the leadership meeting ${n} presented it, said "I" nine times, and never said your name.`, [
      { label: "Raise it with them privately", sublabel: "Calm and specific", tone: "good", effect: (cc) => { done(cc); result.text = reaction(); } },
      { label: "Say it in the room, next time", sublabel: "Put your name on it out loud", tone: "danger",
        effect: (cc) => { done(cc); if (random() < 0.5) { rep(cc, 5); bump(cc, -8); result.text = "You said, mid-meeting, 'that's the part I built.' The room noticed. So did the boss."; } else { rep(cc, -3); bump(cc, -10); result.text = "It came out sharper than you meant. Some of the room thought you were right. Nobody said so."; } } },
      { label: "Go over their head", sublabel: wp.mentor ? "With someone behind you" : "Risky on your own", disabled: !big,
        effect: (cc) => {
          done(cc);
          const ok = random() < clamp(0.25 + (ensureWork(cc).rep - 50) / 120 + (wp.mentor ? 0.25 : 0), 0.1, 0.8);
          if (ok) { rep(cc, 4); bump(cc, -12); result.text = `The director heard you out. The credit was corrected in writing. ${n} will not forget it.`; if (random() < 0.3) { bossChange(cc, "moved"); result.text += " Within the quarter, " + n + " was moved sideways."; } }
          else { rep(cc, -4); bump(cc, -12); result.text = "They heard you out politely and told you to work it out with your manager. Now your manager knows you tried not to."; }
        } },
      { label: "Let it go, but keep records", sublabel: "A folder with dates in it",
        effect: (cc) => { done(cc); changeStat(cc, "happiness", -2, "Swallowing it"); rep(cc, -1); result.text = "You started a folder. It's the least satisfying thing you've ever built, and one day it might matter."; } },
    ]);
  }

  if (style === "micromanager") {
    return make(`${n} has asked for the draft of ${thing} four times since Tuesday. Each version gets a note, and each note contradicts the last.`, [
      { label: "Give them everything, early", sublabel: "Feed the machine", tone: "good", effect: (cc) => { done(cc); bump(cc, 4); perf(cc, -2); burn(cc, 4); stressUp(cc, 4); result.text = "You sent updates before they asked. They stopped asking. It cost you your afternoons."; } },
      { label: "Ask them to trust you for a month", sublabel: "Name your terms",
        effect: (cc) => { done(cc); const ok = random() < clamp(0.3 + (ensureWork(cc).rep - 50) / 250 + (p.conflict === "smooths" ? 0.15 : 0), 0.1, 0.7); if (ok) { bump(cc, 6); perf(cc, 3); result.text = `${n} blinked, then agreed, then checked in only twice that week. You'll take it.`; } else { bump(cc, -5); result.text = `${n} heard "I don't trust you to trust me." The updates doubled.`; } } },
      { label: "Work around them", sublabel: "Ship it done", tone: "danger",
        effect: (cc) => { done(cc); if (random() < 0.5) { perf(cc, 4); result.text = "You delivered before the next round of notes. The result was good enough that nobody could argue."; } else { bump(cc, -10); perf(cc, -5); result.text = `${n} found out, and ${fill("{he}", boss)} took it personally. Meetings are longer now.`; } } },
    ]);
  }

  if (style === "volatile") {
    return make(`${n} comes out of a meeting like a weather system and your name is the first thing out of ${fill("{his}", boss)} mouth, loudly, in front of the team.`, [
      { label: "Stay calm and let it pass", sublabel: "Absorb it", tone: "good", effect: (cc) => { done(cc); stressUp(cc, 6); bump(cc, 2); rep(cc, 1); if (random() < 0.6) { boss.level = clamp(boss.level + 3); result.text = `You said "understood" and went back to your desk. ${n} found you an hour later and almost apologised.`; } else result.text = "You said 'understood' and went back to your desk. Nobody apologised. Your hands shook for an hour."; } },
      { label: "Walk out", sublabel: "Not like this", tone: "danger", effect: (cc) => { done(cc); bump(cc, -10); rep(cc, -1); changeStat(cc, "happiness", 2, "Walking out of that"); result.text = "You stood up, said 'I'll come back when we can talk like adults', and left. It felt wonderful for about a minute."; } },
      { label: "Talk to them once they've cooled", sublabel: "Tomorrow, one on one",
        effect: (cc) => { done(cc); if (random() < 0.65) { bump(cc, 6); boss.level = clamp(boss.level + 4); result.text = `${n} apologised in the awkward, sideways way hot people do. Something between you shifted.`; } else { bump(cc, -2); result.text = `${n} said ${fill("{he}", boss)} had "no memory of it". You do.`; } } },
      { label: "Write it down and go to HR", sublabel: big ? "On the record" : "There's no HR here", disabled: !big,
        effect: (cc) => { done(cc); bump(cc, -8); boss.level = clamp(boss.level - 10); if (random() < 0.3) { bossChange(cc, "moved"); result.text = `HR opened a file. Six weeks later ${n} had "moved on to new opportunities".`; } else result.text = `HR opened a file and had a conversation. ${n} knows it was you.`; changeStat(cc, "happiness", 2, "Being heard"); } },
    ]);
  }

  if (style === "backer") {
    const hrs = weeklyHours(c);
    return make(`${n} stops by your desk. "There's a project going to the board in March. I've put your name on it." It's visible, it's a lot, and it's yours if you want it.`, [
      { label: "Take it, and share the credit", sublabel: "Lift the team with you", tone: "good",
        effect: (cc) => { done(cc); wp.stretch = cc.age; burn(cc, 6); rep(cc, 5); bump(cc, 4); for (const r of cc.relationships) if (r.type === "coworker" && r.alive && !r.boss) r.level = clamp(r.level + 3); addWin(cc, "Led a project that went to the board"); result.text = `You brought three colleagues in and said their names at the board. It went well. ${n} looked like a proud parent.${hrs >= 45 ? partnerReacts(cc, "hours") : ""}`; } },
      { label: "Take it", sublabel: "It's your moment", tone: "good",
        effect: (cc) => { done(cc); wp.stretch = cc.age; burn(cc, 8); rep(cc, 7); perf(cc, 5); bump(cc, 3); const rv = rel(cc, wp.rival); if (rv) rv.level = clamp(rv.level - 6); addWin(cc, "Led a project that went to the board"); result.text = `You took it and ran. It was seen. People who'd never learned your name did.${partnerReacts(cc, "hours")}`; } },
      { label: "Say not this year", sublabel: "You've got enough on",
        effect: (cc) => { done(cc); burn(cc, -3); rep(cc, -1); result.text = `${n} nodded. "That's fair. I'd rather you said it than did it badly." They'll ask again. They always do.${partnerReacts(cc, "home")}`; } },
    ]);
  }

  if (style === "fair") {
    const talents = c.talents;
    const weak = (c.personality?.c ?? 50) < 45 ? "your follow-through" : (talents?.social ?? 50) < 45 ? "how you handle the room" : (talents?.verbal ?? 50) < 45 ? "how you put things in writing" : "how you say no";
    return make(`${n} asks for ten minutes. "I want to give you honest feedback. You're good. Here's where you're not yet: ${weak}."`, [
      { label: "Take it on board", sublabel: "Do something about it", tone: "good", effect: (cc) => { done(cc); perf(cc, 4); bump(cc, 4); changeStat(cc, "smarts", 1, "Honest feedback"); result.text = `It stung for a day. By Friday you'd changed one thing, and ${n} noticed that too.`; } },
      { label: "Push back where you disagree", sublabel: "Make your case",
        effect: (cc) => { done(cc); if (random() < 0.5) { bump(cc, 3); perf(cc, 2); result.text = `${n} listened, conceded one point, and held the other. You came out with more respect than you went in with.`; } else { bump(cc, -2); result.text = `${n} heard you out and stayed exactly where ${fill("{he}", boss)} was. It's all fine. It's also noted.`; } } },
      { label: "Ask what it would take to move up", sublabel: "Turn it into a plan", tone: "good",
        effect: (cc, w) => { done(cc); cc.promoAsked = undefined; rep(cc, 1); const chk = promoCheck(cc, w); result.text = chk.canRise ? `${n} gave you a straight answer: ${chk.reqs.map((x) => `${x.label}${x.met ? " (you have it)" : ""}`).join("; ")}.` : `${n} was honest: this is as far as this employer goes. It's useful to know.`; } },
    ]);
  }

  // hands-off
  return make(`${n} hasn't asked for an update in a month. Nobody has. ${thing[0].toUpperCase()}${thing.slice(1)} is yours, at your pace, at your risk.`, [
    { label: "Fill the vacuum", sublabel: "Own it", tone: "good", effect: (cc) => { done(cc); perf(cc, 4); rep(cc, 3); burn(cc, 5); bump(cc, 2); result.text = `You set your own deadlines and beat them. When ${n} finally looked up, there was a finished thing on the desk.`; } },
    { label: "Coast for a bit", sublabel: "Nobody's looking", effect: (cc) => { done(cc); burn(cc, -6); perf(cc, -3); stressUp(cc, -4); changeStat(cc, "happiness", 2, "Breathing room"); result.text = "You did what was asked and not a keystroke more. It was glorious. It wasn't free."; } },
    { label: "Use the time for yourself", sublabel: "A side project, or a quiet look around",
      effect: (cc) => { done(cc); wp.looking = cc.age; cc.network = clamp((cc.network ?? 0) + 6); if (random() < 0.4) { bump(cc, -3); result.text = "Someone noticed the unusual number of calls you were taking in the stairwell."; } else result.text = "You made good use of the quiet. Nobody even noticed."; } },
  ]);
});

// ------------------------------------------------------------------ the one who takes you under their wing

registerDecision("wkMentor", (c, _w, d) => {
  const wp = ensureWorkplace(c);
  const m = rel(c, wp?.mentor);
  if (!wp || !m || !fullTime(c)) return null;
  const n = first(m);
  const result = { text: "" };
  const done = (cc: Character) => { finishDecision(cc, d.id); (wp.beats ??= []).push("mentor"); };
  const p = personaOf(m);
  const why = p.values.includes("loyalty") ? "somebody once did the same for them" : p.values.includes("honesty") ? "they hate watching good people learn things the hard way" : p.values.includes("family") ? "they treat the whole floor like family" : "they like seeing people do well";
  return scene("wkmentor", `${n} has been here longer than the coffee machine, and has watched you for a year. They stop at your desk. "Walk with me." The unwritten rules, the people to keep close, the things nobody tells you: you can have all of it. ${why[0].toUpperCase()}${why.slice(1)}, and ${n} is offering.`, withResult(result, [
    { label: "Let them show you the ropes", sublabel: "A real mentor", tone: "good",
      effect: (cc) => { done(cc); (wp.beats ??= []).push("mentoring"); m.level = clamp(m.level + 10); rep(cc, 3); perf(cc, 4); cc.network = clamp((cc.network ?? 0) + 5); tell(m, cc.age, "took_my_advice", "You let them teach you.", 3); result.text = `Monthly walks, one rule at a time. ${n} has opinions about the director's moods and the best seat in meetings, and all of it turns out to matter.`; } },
    { label: "Keep it friendly, no more", sublabel: "Coffee, not a commitment",
      effect: (cc) => { done(cc); m.level = clamp(m.level + 3); result.text = `You grabbed coffee and left it there. ${n} didn't push. The offer stands, quietly.`; } },
    { label: "You don't need a mentor", sublabel: "Thanks, but no",
      effect: (cc) => { done(cc); m.level = clamp(m.level - 6); wp.mentor = undefined; result.text = `${n} said "of course" with their whole face, and kept to their own side of the floor afterwards.`; } },
  ]), m.id);
});

// ------------------------------------------------------------------ the one who wants your step

registerDecision("wkRival", (c, _w, d) => {
  const wp = ensureWorkplace(c);
  const rv = rel(c, wp?.rival);
  if (!wp || !rv || !fullTime(c) || wp.contest) return null;
  const n = first(rv);
  const p = personaOf(rv);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const play = (kind: "work" | "team" | "undercut" | "concede") => (cc: Character): void => {
    done(cc);
    wp.contest = { with: rv.id, since: cc.age, play: kind };
    if (kind === "work") { burn(cc, 8); perf(cc, 4); rep(cc, 2); result.text = `You stopped taking lunch and started shipping early. ${n} noticed, and picked up the pace too. It's a race now, and both of you know it.`; }
    else if (kind === "team") { rv.level = clamp(rv.level + 8); rep(cc, 2); bump(cc, 2); result.text = `You said, plainly, that it would go to whoever did the better work and you'd rather it be visible. ${n} blinked, then relaxed a little. You've swapped a rival for a competitor.`; }
    else if (kind === "undercut") {
      const found = random() < clamp(0.35 + (p.conflict === "keeps score" ? 0.15 : 0.0), 0.2, 0.6);
      if (found) { bump(cc, -8); rep(cc, -5); rv.level = clamp(rv.level - 25); tell(rv, cc.age, "undercut_me", "You tried to undercut them.", -3); wp.contest.play = "work"; result.text = `You let slip something about ${n}'s numbers in the wrong ear. It got back. Now there's a cold war and you started it.`; }
      else { changeStat(cc, "happiness", -2, "A guilty conscience"); result.text = `A well-timed word to the right person. It worked, and nobody knows. You'll know.`; }
    } else { rv.level = clamp(rv.level + 8); result.text = `You told ${n} you'd decided it wasn't your year, and that you'd back them. They didn't believe it for a week.`; }
  };
  return scene("wkrival", `${n} has been working the same step you have. ${p.values.includes("ambition") ? `${n} is hungry for it, openly.` : p.values.includes("money") ? `${n} has done the maths on the raise.` : `${n} is quiet about it, which doesn't mean less.`} It won't go to both of you, and everyone knows it.`, withResult(result, [
    { label: "Out-work them", sublabel: "Hours and results", tone: "good", effect: play("work") },
    { label: "Be straight with them", sublabel: "Compete in the open", effect: play("team") },
    { label: "Undercut them", sublabel: "Make them look worse", tone: "danger", effect: play("undercut") },
    { label: "Back them instead", sublabel: "Let it be their year", effect: play("concede") },
  ]), rv.id);
});

// ------------------------------------------------------------------ the day it all lands at once

registerDecision("wkClash", (c, _w, d) => {
  const j = c.job;
  if (!j || !fullTime(c)) return null;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const wp = ensureWorkplace(c)!;
  const kid = rel(c, typeof d.data?.kid === "string" ? d.data.kid : undefined);
  const m = partnerNow(c);
  const target: Relationship | undefined = kid ?? m;
  if (!target) return null;
  const isKid = !!kid;
  const n = first(target);
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const what = isKid
    ? pick([`${n}'s school play`, `${n}'s football final`, `${n}'s parents' evening`, `${n}'s recital`, `${n}'s birthday party`])
    : pick(["your anniversary dinner", `the hospital appointment ${n} asked you to come to`, `${n}'s work do, where they've told everyone you'd be`, "the night you promised was theirs"]);
  const clash = pick(["a client dinner your boss expects you at", "a deadline that moved to four o'clock", "a late meeting with the director", "the quarterly push"]);
  const he = boss ? fill("{he}", boss) : "they";
  const heavy = !isKid && personaOf(target).values.includes("family") ? 1.5 : 1;
  const bossHot = style === "credit-taker" || style === "volatile" || style === "micromanager";
  const mood = (cc: Character, k: number) => { if (isKid) { const t = rel(cc, target.id); if (t) t.level = clamp(t.level + k); } else { const u = ensureUnion(cc, target); if (u && !u.sep) u.close = clamp(u.close + k * 0.8); } };
  return scene("wkclash", `${what[0].toUpperCase()}${what.slice(1)} is tonight. So is ${clash}.${boss ? ` ${first(boss)} ${bossHot ? `has made it clear ${he} notices who's there` : "hasn't said a word about it"}.` : ""} You can't be in both places.`, withResult(result, [
    {
      label: isKid ? `Be there for ${n}` : `Be there for ${n}`, sublabel: "Go", tone: "good",
      effect: (cc) => { done(cc); mood(cc, Math.round(6 * heavy)); bump(cc, bossHot ? -6 : -3); rep(cc, -1); perf(cc, -2); if (!isKid) { easeIssue(target, "hours", 1); } tell(target, cc.age, "was_there", `You came to ${what}.`, 3); remember(cc, "was_there", `Chose ${what} over work.`, "Work", { unique: false, who: target.id }); result.text = isKid ? `${n} looked for you in the crowd and found you straight away. You'll be the person in that photograph.` : `${n} said nothing. ${fill("{He}", target)} just reached for your hand.`; },
    },
    {
      label: "Stay and deliver", sublabel: "It's the job", tone: "default",
      effect: (cc) => { done(cc); mood(cc, -Math.round(7 * heavy)); perf(cc, 4); rep(cc, 2); bump(cc, bossHot ? 5 : 2); if (!isKid) addIssue(target, "hours", cc.age, 1); tell(target, cc.age, "missed_it", `You missed ${what} for work.`, -3); remember(cc, "missed_it", `Missed ${what} for work.`, "Work", { unique: false, who: target.id }); result.text = isKid ? `The deadline was met. ${n} was fine about it, in the voice kids use when they aren't.` : `It went well, and you got home to a quiet house. ${n} was asleep, or pretending.`; stressUp(cc, 3); },
    },
    {
      label: "Try to do both", sublabel: "Leave early, arrive late",
      effect: (cc) => { done(cc); if (random() < 0.5) { mood(cc, 2); bump(cc, -1); result.text = isKid ? `You slid into the back row in the dark with five minutes to spare. ${n} saw you. It counted.` : `You made it, late, apologising. ${n} let it go. This time.`; } else { mood(cc, -3); bump(cc, -3); perf(cc, -1); result.text = `You were late to both. ${isKid ? `${n}'s bit was already over.` : `${n}'s dinner had gone cold.`} It's the worst of both worlds, and the one you chose.`; } },
    },
  ]), target.id);
  void wp;
});

// ------------------------------------------------------------------ the org chart moves

registerDecision("wkReorg", (c, _w, d) => {
  const boss = bossOf(c);
  const j = c.job;
  if (!j || !boss || !fullTime(c)) return null;
  const wp = ensureWorkplace(c)!;
  const result = { text: "" };
  const done = (cc: Character) => finishDecision(cc, d.id);
  const kind = d.data?.kind === "survivors" ? "survivors" : "newboss";
  if (kind === "newboss") {
    const old = first(boss);
    const mine = boss.level >= 55;
    const meet = (how: "intro" | "wait" | "word") => (cc: Character): void => {
      done(cc);
      const nb = bossChange(cc, "moved");
      if (!nb) { result.text = "Nothing changed after all."; return; }
      const st = styleOf(nb);
      const hint = `${first(nb)} turns out to be the kind who ${STYLE[st].line.charAt(0).toLowerCase()}${STYLE[st].line.slice(1)}`;
      if (how === "intro") { bump(cc, 6); rep(cc, 1); result.text = `You booked time in the first week and came with a one-page summary of what you do. ${hint}`; }
      else if (how === "word") { bump(cc, 4 + (mine ? 3 : 0)); result.text = `${old} put in a word on the way out the door, which was kind. ${hint}`; }
      else { bump(cc, -2); result.text = `You kept your head down and let them settle. ${hint}`; }
    };
    return scene("wkreorg", `${old} has been promoted out of the department. There's a new boss starting on Monday, and nobody can tell you a thing about them.`, withResult(result, [
      { label: "Introduce yourself properly", sublabel: "Make a first impression", tone: "good", effect: meet("intro") },
      { label: "Ask for a word from the old boss", sublabel: mine ? `${old} likes you` : `${old} barely knows you`, effect: meet("word") },
      { label: "Wait and see", sublabel: "Let them come to you", effect: meet("wait") },
    ]), boss.id);
  }
  // survivors: someone you like is cut, and you aren't
  const staff = c.relationships.filter((r) => r.type === "coworker" && r.alive && !r.boss && r.id !== wp.mentor);
  const v = staff.sort((a, b) => b.level - a.level)[0];
  if (!v) return null;
  const n = first(v);
  const lose = () => { v.job = "Between jobs"; v.type = v.level >= 40 ? "friend" : v.type; if (v.type === "coworker") c.relationships = c.relationships.filter((r) => r.id !== v.id); };
  return scene("wkreorg", `They cut the team. ${n} is in the list of names, and you aren't. You can see ${fill("{him}", v)} across the room clearing a desk with the lid of a box as a tray.`, withResult(result, [
    { label: `Help ${n} land somewhere`, sublabel: "Calls, an intro, a reference", tone: "good",
      effect: (cc) => { done(cc); lose(); v.level = clamp(v.level + 12); cc.network = clamp((cc.network ?? 0) - 3); tell(v, cc.age, "put_in_word", "You helped them when they were let go.", 4); v.job = pick(["Contractor", "Sales Rep", "Office Administrator", "Technician"]); result.text = `Three calls and a reference later, ${n} had somewhere to be by the end of the month. ${fill("{He}", v)} won't forget who made them.`; } },
    { label: "Keep your head down", sublabel: "You're lucky, don't push it",
      effect: (cc) => { done(cc); lose(); v.level = clamp(v.level - 8); changeStat(cc, "happiness", -3, "Survivor's guilt"); result.text = `You were sorry, briefly, and then you went back to your screen. ${n} noticed that you didn't come over.`; } },
    { label: "Take on their work", sublabel: "Step up while there's a gap",
      effect: (cc) => { done(cc); lose(); v.level = clamp(v.level - 15); perf(cc, 5); bump(cc, 3); rep(cc, 2); burn(cc, 6); changeStat(cc, "happiness", -3, "Guilt"); tell(v, cc.age, "took_my_work", "You took on their work when they were let go.", -2); result.text = `You picked up ${n}'s accounts by Wednesday. It looked good and felt worse.`; } },
  ]), v.id);
});

// ------------------------------------------------------------------ when it's going very well

registerDecision("wkReview", (c, _w, d) => {
  const j = c.job;
  if (!j || !fullTime(c) || !j.review) return null;
  const boss = bossOf(c);
  const style = bossStyle(c);
  const wp = ensureWorkplace(c)!;
  const result = { text: "" };
  const done = (cc: Character) => { finishDecision(cc, d.id); (wp.beats ??= []).push(`rv${cc.age}`); };
  const n = boss ? first(boss) : "Your boss";
  const lever = style === "backer" || style === "fair" ? 0.1 : style === "volatile" || style === "credit-taker" ? -0.08 : 0;
  return scene("wkreview", `${n} reads your review aloud: ${j.review.verdict.toLowerCase()}. It's the best year anyone's had on this floor. You have exactly one moment of leverage and it's now.`, withResult(result, [
    { label: "Ask for more money", sublabel: "While you're hot", tone: "good",
      effect: (cc) => { done(cc); const jj = cc.job!; if (random() < clamp(0.62 + lever, 0.2, 0.9)) { const pct = randomInt(5, 9); jj.salary = Math.round(jj.salary * (1 + pct / 100)); wp.raised = cc.age; result.text = `${n} nodded slowly and came back with ${pct}%. "You've earned it."${partnerReacts(cc, "pay")}`; } else { bump(cc, -3); result.text = `${n} said the budget wasn't there this cycle. You were praised, warmly, and paid the same.`; } } },
    { label: "Ask what it takes to move up", sublabel: "Make the next step concrete",
      effect: (cc, w) => { done(cc); cc.promoAsked = undefined; const chk = promoCheck(cc, w); result.text = chk.canRise ? `${n} laid it out: ${chk.reqs.map((x) => `${x.label}${x.met ? " ✓" : ""}`).join("; ")}.` : `${n} was honest: this is the top of the ladder at this employer.`; rep(cc, 1); } },
    { label: "Ask for a better week", sublabel: "Hours or home days instead of money",
      effect: (cc) => { done(cc); const ok = random() < clamp(0.55 + lever + (hasBenefit(cc.job, "Flexible shifts") ? 0.2 : 0), 0.15, 0.9); if (ok) { wp.flex = weeklyHours(cc) >= 46 ? "hours" : "remote"; cc.stress = clamp((cc.stress ?? 25) - 4); result.text = "They agreed, and wrote it down. Quietly, it's the best thing you could have asked for."; } else { bump(cc, -2); result.text = "They said not right now. It's remembered that you asked, which is no bad thing."; } } },
    { label: "Just say thank you", sublabel: "Let the good year be a good year",
      effect: (cc) => { done(cc); bump(cc, 3); changeStat(cc, "happiness", 2, "A good year"); result.text = `You said thank you and meant only that. ${n} remembered it more than a demand.`; } },
  ]), boss?.id);
});

// ------------------------------------------------------------------ one story a year

const WORK_KINDS = ["wkBoss", "wkMentor", "wkRival", "wkClash", "wkReorg", "wkReview", "wkOffer", "wkRestless", "wkPromo", "wkWarning", "wkBurnout", "wkLeave"];
const queued = (c: Character) => (c.decisions ?? []).some((q) => WORK_KINDS.includes(q.kind));

export function workBeats(c: Character, world: WorldState): void {
  if (!fullTime(c) || c.age < 18) return;
  const wp = ensureWorkplace(c);
  if (!wp) return;
  const w = ensureWork(c);
  // a baby arrives: what do you do about work
  if (c.pendingBabyId && w.leaveSeen !== c.pendingBabyId && !queued(c) && c.age >= 20) {
    w.leaveSeen = c.pendingBabyId;
    queueDecision(c, { kind: "wkLeave", data: { babyId: c.pendingBabyId } });
    wp.qAge = c.age;
    return;
  }
  if (wp.qAge === c.age || queued(c)) return;
  const j = c.job!;
  const yrs = Math.max(0, c.age - (j.since ?? c.age));
  const years = (c.jobHistory ?? []).slice().reverse().find((h) => h.to === -1);
  const here = years ? c.age - years.from : yrs;
  if (here < 1) return;
  const boss = bossOf(c);
  const rung = j.rung ?? 0;
  const top = topOfLadder(c, j);
  const hrs = weeklyHours(c);
  const kids = c.relationships.filter((r) => r.type === "child" && r.alive && !r.adoption && ageOf(c, r) >= 3 && ageOf(c, r) <= 16);
  const mate = partnerNow(c);
  const opts: { kind: string; weight: number; data?: Record<string, unknown> }[] = [];
  if (wp.low !== undefined && wp.low >= 1) opts.push({ kind: "wkRestless", weight: 6 });
  const lastBoss = Math.max(0, ...(wp.beats ?? []).filter((b) => b.startsWith("bs")).map((b) => Number(b.slice(2))));
  if (boss && c.age - lastBoss >= 4) opts.push({ kind: "wkBoss", weight: 0.9 });
  const mentor = rel(c, wp.mentor);
  if (mentor && !(wp.beats ?? []).includes("mentor")) opts.push({ kind: "wkMentor", weight: 4 });
  if (rel(c, wp.rival) && !wp.contest && rung < top && (j.perf ?? 55) >= 55) opts.push({ kind: "wkRival", weight: 1.0 });
  if (kids.length || (mate && ageOf(c, mate) >= 18)) {
    const k = kids.length ? pick(kids) : undefined;
    opts.push({ kind: "wkClash", weight: 0.35 + Math.max(0, hrs - 44) * 0.07, data: k ? { kid: k.id } : undefined });
  }
  if (j.company && j.company.size !== "Small business") opts.push({ kind: "wkReorg", weight: 0.4, data: { kind: boss && random() < 0.55 ? "newboss" : "survivors" } });
  if (j.review && j.review.perf >= 78 && !(wp.beats ?? []).some((b) => b.startsWith("rv") && c.age - Number(b.slice(2)) < 3)) opts.push({ kind: "wkReview", weight: 1.4 });
  if (wp.looking !== undefined) opts.push({ kind: "wkOffer", weight: 2.2 });
  else if (w.rep >= 58 && (j.perf ?? 55) >= 62 && rung >= 1) opts.push({ kind: "wkOffer", weight: 0.6 });
  if (!opts.length) return;
  // not every year has a story
  const total = opts.reduce((s, o) => s + o.weight, 0);
  if (random() > Math.min(0.55, 0.16 + total * 0.07)) return;
  let r = random() * total;
  let chosen = opts[0];
  for (const o of opts) { r -= o.weight; if (r <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind, data: chosen.data });
  wp.qAge = c.age;
  if (chosen.kind === "wkBoss") wp.beats = [...(wp.beats ?? []), `bs${c.age}`];
  void world;
}
