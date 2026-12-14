import type { Character, EventChoice, LifeEvent, Relationship, WorldState } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { personaOf } from "./persona";
import { uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { tell, noteHistory } from "./personMemory";
import { partnerNow, ensureUnion, addIssue, easeIssue, issueLabel } from "./union";
import { addWin, ensureWork, fullTime, weeklyHours } from "./workplace";
import { traitMod } from "./character";
import {
  ensureCircle, ensurePal, first, freeTime, groupsOf, isPal, isSolid, lifeOf, newFriend, newFriendLine, pals, roleOfFriend, scaleOf, solid,
  standingOf, sum, tickFriends, distantPals, ORIGIN, type FriendRole,
} from "./friends";

// The scenes a circle of friends puts in front of you, and the two things you can do about it
// yourself (host people, go and meet people). Who a friend is decides how they bring it; what is
// going on in your own life (hours, kids, a partner, money, a job to refer them to) decides what
// each answer costs. At most one a year, so a friend's wedding lands as a wedding and not as noise.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const rel = (c: Character, id?: string): Relationship | undefined => (id ? c.relationships.find((x) => x.id === id && x.alive) : undefined);
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const lv = (r: Relationship, n: number) => { r.level = clamp(r.level + n); };
const pay = (c: Character, n: number) => { c.money -= Math.min(Math.max(0, c.money), n); };
const stressUp = (c: Character, n: number) => { c.stress = clamp((c.stress ?? 25) + n); };
const touch = (c: Character, r: Relationship, key = "visit") => { r.yr = { age: c.age, n: { ...(r.yr && r.yr.age === c.age ? r.yr.n : {}), [key]: 1 } }; ensurePal(c, r).last = c.age; };

// what you both come away remembering (written to both histories, and to yours when it counts)
function mem(c: Character, r: Relationship, kind: string, text: string, w: number): void {
  tell(r, c.age, kind, text, w);
  noteHistory(r, c.age, text, w < 0 ? "alert-circle" : "heart");
  if (Math.abs(w) >= 2) remember(c, kind, text, "Love", { who: r.name, unique: false });
  ensurePal(c, r).last = c.age;
}

type Opt = { label: string; sublabel?: string; tone?: EventChoice["tone"]; disabled?: boolean; run: (c: Character) => string | void };
function ask(id: string, who: Relationship, text: string, result: { text: string }, d: { id: string }, opts: Opt[]): LifeEvent {
  const choices: EventChoice[] = opts.map((o) => ({
    label: o.label, sublabel: o.sublabel, tone: o.tone, disabled: o.disabled,
    effect: (cc) => { finishDecision(cc, d.id); const t = o.run(cc); if (t) result.text = t; },
    resultText: () => result.text,
  }));
  return { id: uid(id), minAge: 0, maxAge: 999, who: who.id, logText: () => "", text: () => text, choices };
}

const hasPartner = (c: Character) => { const p = partnerNow(c); return p && ensureUnion(c, p) ? p : undefined; };
const bring = (c: Character): string => {
  const p = hasPartner(c);
  if (!p) return "";
  ensureUnion(c, p)!.close = clamp(ensureUnion(c, p)!.close + 2);
  return ` ${first(p)} came too, and was good company, which you'd half forgotten.`;
};
const daysOff = (c: Character): string => {
  if (!fullTime(c) || weeklyHours(c) < 54) return "";
  if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 2);
  return " Getting the days off was a fight.";
};

// ============================================================ the big days in a friend's life

const OPENER: Record<FriendRole, (n: string) => string> = {
  rock: (n) => `${n} asks you the way ${n} asks for everything: plainly. "I don't need a speech. I need you in the room."`,
  spark: (n) => `${n} announces it in the group chat with eleven exclamation marks and a date that is, somehow, in six weeks.`,
  striver: (n) => `${n} sends a save-the-date with a spreadsheet attached and a note: "Budget's tight, but you're non-negotiable."`,
  confidant: (n) => `${n} tells you in person first. "I wanted you to hear it from me before anyone else."`,
  drifter: (n) => `${n} turns up unannounced, tanned and a bit thinner, holding an envelope. "I'm getting married. In a field. You're coming."`,
  drama: (n) => `${n} rings at midnight, crying with happiness, the venue has fallen through twice already. "You have to come. You're the only sane one I know."`,
};

registerDecision("frWedding", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const role = roleOfFriend(r);
  const pal = ensurePal(c, r);
  const away = !!lifeOf(c, r).away;
  const best = c.circle?.best === r.id;
  const travel = away ? sum(c, 260) : 0;
  const standCost = sum(c, 320) + travel;
  const guestCost = sum(c, 140) + travel;
  const result = { text: "" };
  const canStand = r.level >= 65;
  const e = c.personality?.e ?? 50;
  return ask("frwedding", r, `${OPENER[role](n)}${best ? ` You're not just a guest. You're the person they want beside them.` : ""}`, result, d, [
    { label: canStand ? "Stand up with them" : "Go, all in", sublabel: `${money(standCost)} · the suit, the weekend, the speech`, tone: "good", disabled: c.money < standCost || !canStand,
      run: (cc) => {
        pay(cc, standCost); pal.stood = true; stressUp(cc, 3);
        const good = random() < clamp(0.6 + (e - 50) / 200, 0.35, 0.85);
        const wk = daysOff(cc);
        if (good) { lv(r, 14); changeStat(cc, "happiness", 5, `${n}'s wedding`); mem(cc, r, "stood_up", `You stood up with them on the biggest day of their life, and made the room cry in the right way.`, 4); return `You stood next to ${n} and gave a speech you'd written four times. It was short and it was true, and ${n} held your face afterwards and said nothing at all.${bring(cc)}${wk}`; }
        lv(r, 9); changeStat(cc, "happiness", 3, `${n}'s wedding`); mem(cc, r, "stood_up", `You stood up with them, and your speech has been quoted at every party since, for the wrong reasons.`, 3);
        return `The speech had a joke in it. About four seconds in, you could see the joke was a mistake. ${n}'s family will be telling that story for years. ${n} laughed so hard they had to sit down, which is the only reason it wasn't a disaster.${bring(cc)}${wk}`;
      } },
    { label: "Go as a guest", sublabel: `${money(guestCost)} · the gift, the travel`, disabled: c.money < guestCost,
      run: (cc) => { pay(cc, guestCost); lv(r, 6); changeStat(cc, "happiness", 3, `${n}'s wedding`); touch(cc, r); mem(cc, r, "came_to_wedding", "You came to their wedding.", 1); return `You danced badly and meant it. ${n} found you near the end of the night and said "you came" as if it had been in doubt.${bring(cc)}${daysOff(cc)}`; } },
    { label: "Send a gift and your love", sublabel: money(sum(c, 70)), disabled: c.money < sum(c, 70),
      run: (cc) => { pay(cc, sum(c, 70)); lv(r, best ? -10 : -3); if (best) mem(cc, r, "missed_wedding", "You weren't at their wedding. They asked, and you sent a gift.", -3); return best ? `${n} said it was fine. In that voice. You were the one person they'd asked to stand beside them, and you sent a toaster.` : `${n} sent a lovely message back. You both know it was the minimum.`; } },
    { label: "Skip it", tone: "danger",
      run: (cc) => { lv(r, best ? -24 : canStand ? -14 : -8); mem(cc, r, "missed_wedding", "You didn't come to their wedding.", best ? -4 : -2); changeStat(cc, "happiness", -2, "Missing it"); return best ? `${n} didn't call to ask why. That was how you knew how much it had cost.` : `Someone sent you the photos. You looked at them for longer than you meant to.`; } },
  ]);
});

registerDecision("frBaby", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const role = roleOfFriend(r);
  const pal = ensurePal(c, r);
  const result = { text: "" };
  const ask_ = r.level >= 65 && !pal.godchild;
  const line = role === "rock" ? `${n} texts a photo with no caption, which for ${n} is practically a speech.` : role === "spark" ? `${n} has posted forty-one photos and is already planning the party.` : role === "drama" ? `${n} rings from the hospital, mid-labour-ish, mostly to tell you how brave ${n} is being.` : role === "striver" ? `${n} sends a photo and the child's whole five-year plan.` : role === "drifter" ? `${n} has a baby now. You found out from a mutual friend, then a card with a postmark from three countries ago.` : `${n} comes to your door with the baby in a sling. "Come and meet them. Nobody else has yet."`;
  return ask("frbaby", r, `${line}${ask_ ? ` Then, quieter: "Would you be their godparent?"` : ""}`, result, d, [
    ...(ask_ ? [{ label: "Say yes", sublabel: "A lifelong job", tone: "good" as const, run: (cc: Character) => { pal.godchild = true; lv(r, 12); changeStat(cc, "happiness", 4, "A godchild"); mem(cc, r, "godparent", "You said yes to being their child's godparent without a second's pause.", 4); return `You said yes before the sentence was finished. The baby grabbed your finger with a grip like a bailiff. ${n} looked at the two of you and had to look away.`; } }] : []),
    { label: "Visit, with something for the baby", sublabel: money(sum(c, 55)), disabled: c.money < sum(c, 55),
      run: (cc) => { pay(cc, sum(c, 55)); lv(r, 7); touch(cc, r); changeStat(cc, "happiness", 2, "A new baby"); return `You held the baby for exactly as long as ${n} would let you, which was a long time, then a short time, then they took the baby back and you both laughed at how quickly that happened.`; } },
    ...(ask_ ? [{ label: "Say you're honoured, but no", sublabel: "Honest, and it'll sting", run: (cc: Character) => { lv(r, -4); mem(cc, r, "turned_godparent", "You said no to being their child's godparent, as kindly as it can be said.", -1); return `You told ${n} you'd be there for the baby, and to birthdays, and to every school thing, but that the job should go to someone who'd do it properly. ${n} nodded, and understood more than they were happy about.`; } }] : []),
    { label: "Send a card", sublabel: "The minimum", run: (cc) => { lv(r, -1); return `You sent the card. It was a nice card. ${n} put it on the fridge with the others.`; } },
  ]);
});

registerDecision("frDivorce", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const role = roleOfFriend(r);
  const L = lifeOf(c, r);
  const pal = ensurePal(c, r);
  const p = hasPartner(c);
  const result = { text: "" };
  const text = role === "confidant" ? `${n} tells you it's over, clearly and in order, like a person who has rehearsed it in the car. "I just needed someone to know."` : role === "drama" ? `${n} turns up at 11pm with a bag, a bottle and the whole story, starting from the middle.` : role === "rock" ? `${n} says it in two sentences and then asks how work's going, which is how you know it's bad.` : role === "spark" ? `${n} is laughing about it, loudly, in a way that isn't laughing.` : role === "striver" ? `${n} is already talking about "restructuring" and "next chapter" and hasn't once said the word divorce.` : `${n} is somewhere else, and phones from there to say it's over.`;
  return ask("frdivorce", r, text, result, d, [
    { label: "Let them stay with you a while", sublabel: p ? `${first(p)} will have views` : "The sofa's free", tone: "good",
      run: (cc) => {
        pal.staying = cc.age; lv(r, 15); stressUp(cc, 5); L.mate = "divorced";
        mem(cc, r, "took_in", "You took them in when their marriage fell apart, and didn't ask for anything.", 4);
        let t = `${n} stayed on your sofa for what became some weeks. You learned how they take their tea, and how long they can stay in the shower. It cost you some sleep and some patience, and you'd do it again.`;
        if (p) { const u = ensureUnion(cc, p)!; u.close = clamp(u.close - 3); if (personaOf(p).values.includes("family") || personaOf(p).values.includes("loyalty")) { u.close = clamp(u.close + 4); t += ` ${first(p)} made up the bed without being asked, which you noted.`; } else { addIssue(p, "tight", cc.age, 1); t += ` ${first(p)} was gracious to your face. Later, less.`; } }
        return t;
      } },
    { label: "Take them out, and listen", sublabel: money(sum(c, 70)), disabled: c.money < sum(c, 70), run: (cc) => { pay(cc, sum(c, 70)); lv(r, 9); L.mate = "divorced"; touch(cc, r); mem(cc, r, "listened", "You sat with them through the worst night and let them say all of it.", 3); return `Four hours, two dinners that went cold. You said very little, and it was exactly the right amount.`; } },
    { label: "Help them with money", sublabel: money(sum(c, 400)), disabled: c.money < sum(c, 400), run: (cc) => { const a = sum(cc, 400); pay(cc, a); r.ledger = (r.ledger ?? 0) + a; lv(r, 7); return `You sent ${money(a)} with no note. ${n} called, and couldn't say anything, and then said thank you five times. They said they'd pay it back, and you said that was fine, and meant it.`; } },
    { label: "Stay out of it", sublabel: "Hear them out, don't take sides", run: (cc) => { lv(r, 1); return `You listened and said "that sounds hard" in several different ways. ${n} said they appreciated it. It wasn't what they'd come for.`; } },
    { label: "Keep your distance", tone: "danger", run: (cc) => { lv(r, -12); mem(cc, r, "went_quiet", "When their marriage ended you went quiet.", -2); return `Other people's collapses are catching. ${n} noticed that you didn't pick up, and noticed it for a long time.`; } },
  ]);
});

registerDecision("frJobLoss", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const role = roleOfFriend(r);
  const L = lifeOf(c, r);
  const w = ensureWork(c);
  const result = { text: "" };
  const canVouch = fullTime(c) && !!c.job;
  const risky = role === "spark" || role === "drama" || role === "drifter";
  return ask("frjob", r, `${n} was let go on Friday. They're being very casual about it, which is how you can tell it isn't. "Honestly it's fine. Something'll come up."`, result, d, [
    { label: "Put in a word where you work", sublabel: canVouch ? `Your name, on the line${risky ? " (they're not the steadiest)" : ""}` : "You'd need a job to vouch from", disabled: !canVouch,
      run: (cc) => {
        const p = clamp(0.35 + (w.rep - 50) / 150 + (cc.job?.perf ?? 55) / 400, 0.2, 0.8);
        if (random() > p) { lv(r, 5); return `You tried. They didn't have anything open, or at least nothing they'd say. ${n} thanked you for trying, and meant it.`; }
        L.struggle = undefined;
        if (risky && random() < 0.35) { lv(r, -4); w.rep = clamp(w.rep - 4); mem(cc, r, "bad_referral", "You vouched for them and it went wrong.", -2); return `They got it. They lasted five weeks. "Someone you recommended" is now a sentence people at work say about you.`; }
        lv(r, 16); w.rep = clamp(w.rep + 2); addWin(cc, `Got ${n} a job through your name`); mem(cc, r, "got_me_job", "You put your name behind them and got them a job.", 4);
        return `You walked ${n}'s details over to the right person and said the right thing. ${n} started on the first of the month and sent you a very embarrassing amount of thanks.`;
      } },
    { label: "Lend them something to get through", sublabel: money(sum(c, 300)), disabled: c.money < sum(c, 300), run: (cc) => { const a = sum(cc, 300); pay(cc, a); r.ledger = (r.ledger ?? 0) + a; lv(r, 8); return `${n} said no twice and then said yes. "Three months, tops."`; } },
    { label: "Sit down and do the CV with them", sublabel: "An evening", tone: "good", run: (cc) => { lv(r, 7); touch(cc, r); if (random() < 0.3) { L.struggle = undefined; return `By eleven the CV was a different document. Two weeks later ${n} had an interview, and a week after that, a job.`; } return `It took the whole evening, a lot of crossing out, and a plate of toast. At the end ${n} said they felt like a person with options.`; } },
    { label: "Say you're sure it'll work out", sublabel: "Say nothing useful", run: (cc) => { lv(r, -5); return `It was the wrong thing to say, and you knew it as it left your mouth. ${n} nodded.`; } },
  ]);
});

registerDecision("frCrisis", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const L = lifeOf(c, r);
  const p = personaOf(r);
  const result = { text: "" };
  const drink = L.struggle === "drink";
  const text = drink ? `${n}'s name lights up your phone at 2:10 a.m. Third try. When you answer there's music, and a voice that has had too much: "Can you come and get me? I don't want to go home."` : `${n} hasn't answered in nine days. Then a text: "Don't worry. Just tired." You know that kind of tired. ${p.conflict === "withdraws" ? `${n} is the sort who disappears when it's bad.` : `${n} is not usually this quiet.`}`;
  const partner = hasPartner(c);
  return ask("frcrisis", r, text, result, d, [
    { label: drink ? "Go and get them. Now." : "Go round, and sit with them", sublabel: "You won't sleep much", tone: "good",
      run: (cc) => { lv(r, 12); stressUp(cc, 4); touch(cc, r); mem(cc, r, "showed_up", drink ? "You came and got them at 2 a.m. and never mentioned it after." : "You turned up when they'd gone quiet.", 4); if (partner) { const u = ensureUnion(cc, partner)!; u.close = clamp(u.close + (personaOf(partner).temper === "generous" ? 2 : -1)); } return drink ? `You found ${n} on a step outside, shoes in hand. You drove them home and put water by the bed. In the morning they didn't mention it, and neither did you, but there was a text at noon: "thank you."` : `The curtains were closed at three in the afternoon. You made tea and opened a window. You didn't fix anything, and ${n} asked, once, if you'd come back tomorrow.`; } },
    { label: "Stay on the phone", sublabel: "Until it's morning", run: (cc) => { lv(r, 7); stressUp(cc, 2); touch(cc, r, "call"); return `You talked about nothing, and then something, until the sky went grey. ${n} said, "I'm all right now." You didn't totally believe it, and you didn't say so.`; } },
    { label: "Tell them they need help, and mean it", sublabel: "Honest, and it could land badly", tone: "danger",
      run: (cc) => {
        const ok = random() < clamp(0.45 + (p.values.includes("honesty") ? 0.15 : 0) + (r.level - 50) / 200 - (p.temper === "proud" ? 0.2 : 0), 0.15, 0.8);
        if (ok) { lv(r, 10); L.struggle = undefined; mem(cc, r, "said_it", "You told them the truth when it mattered, and it changed something.", 4); return `${n} was quiet for a long time. Then: "I know." Two weeks later you got a text with an appointment time in it, and nothing else. That was the whole message.`; }
        lv(r, -8); mem(cc, r, "said_it", "You told them they needed help and they didn't want to hear it.", -1); return `${n} hung up. A week of silence. It wasn't the wrong thing to say, but it was the wrong night.`;
      } },
    { label: "Not tonight", tone: "danger", run: (cc) => { lv(r, -12); changeStat(cc, "happiness", -3, "Guilt"); mem(cc, r, "didnt_come", "They needed you and you didn't come.", -3); return drink ? `You let it ring. In the morning there were two more missed calls and a text that said "forget it." You didn't forget it.` : `You said you'd call tomorrow. Tomorrow went by like the others.`; } },
  ]);
});

registerDecision("frMove", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const result = { text: "" };
  return ask("frmove", r, `${n} is moving a long way off: a job, a person, or a feeling that this place has done what it can. "It's not that far," ${n} says. It is.`, result, d, [
    { label: "Throw them a proper send-off", sublabel: money(sum(c, 90)), disabled: c.money < sum(c, 90), tone: "good", run: (cc) => { pay(cc, sum(c, 90)); lv(r, 9); touch(cc, r); mem(cc, r, "sendoff", "You made their last night here a good one.", 2); return `Twelve people in a pub that closed around them. ${n} made a speech that no one remembers, because everyone was crying properly.`; } },
    { label: "Help them pack", sublabel: "A Saturday and your back", run: (cc) => { lv(r, 7); touch(cc, r); stressUp(cc, 1); return `Boxes, a van, a clash with the landlord about the deposit. You found a photo of the two of you from years ago in a drawer. ${n} let you keep it.`; } },
    { label: "Book a visit for the spring", sublabel: money(sum(c, 260)), disabled: c.money < sum(c, 260), run: (cc) => { pay(cc, sum(c, 260)); lv(r, 8); touch(cc, r); return `A date in the calendar is the difference between "keep in touch" and keeping in touch. You booked it before ${n} got on the train.`; } },
    { label: "Say goodbye, and mean 'keep in touch'", run: (cc) => { lv(r, 1); return `You both said it, and both knew how often it happens.`; } },
  ]);
});

// ============================================================ the ordinary run of a friendship

registerDecision("frFlake", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  return ask("frflake", r, `That's the fourth time this year ${n} has cancelled. This time it was forty minutes before, a gif and a promise to "make it up to you." You don't doubt ${n} loves you. You do wonder who makes the effort.`, result, d, [
    { label: "Say it plainly", sublabel: "You're tired of being the one who tries", tone: "good", run: (cc) => { const ok = random() < clamp(0.5 + (p.values.includes("loyalty") ? 0.2 : 0) - (p.temper === "proud" ? 0.2 : 0), 0.2, 0.8); if (ok) { lv(r, 6); mem(cc, r, "said_it", "You told them you were tired of making all the effort, and they listened.", 3); return `${n} went quiet, then said "that's fair" in a voice that cost them something. The next two plans actually happened.`; } lv(r, -7); return `${n} got defensive, then hurt, then busy. It took a month for the texts to start again, and they were more careful.`; } },
    { label: "Stop making the plans", sublabel: "Let it find its level", run: (cc) => { lv(r, -8); return `You stopped. Nothing happened for a long time, which was its own answer.`; } },
    { label: "Keep carrying it", sublabel: "It's who they are", run: (cc) => { lv(r, 2); changeStat(cc, "happiness", -1, "Always the one"); return `You kept texting first. Some people are a lot of work and worth it, and you're mostly sure ${n} is one.`; } },
    { label: "Meet them where they are", sublabel: "Last-minute and low-stakes", run: (cc) => { lv(r, 4); touch(cc, r); return `You stopped booking tables and started saying "I'm free, are you?" at six. It works about half the time, and half is more than nothing.`; } },
  ]);
});

registerDecision("frEnvy", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const ahead = d.data?.kind === "ahead";
  if (ahead) {
    return ask("frenvy", r, `${n} has done very well. The new place, the car, a holiday they mention as if it's a weekend. You're happy for them. You also looked at your bank account on the way home and didn't enjoy it.`, result, d, [
      { label: "Be glad for them, and mean it", tone: "good", run: (cc) => { lv(r, 6); changeStat(cc, "happiness", 1, "Gladness"); return `You said it, and by the end of dinner you meant it. They deserved some of it.`; } },
      { label: "Ask how they did it", sublabel: "Learn something", run: (cc) => { lv(r, 4); cc.network = clamp((cc.network ?? 0) + 4); return `${n} laid it out with a candour that surprised you: luck, a mentor, a bad year that paid off later. You took notes on a napkin.`; } },
      { label: "Quietly compare yourself", run: (cc) => { changeStat(cc, "happiness", -3, "Comparison"); stressUp(cc, 2); return `You smiled through three courses. At home you did the maths, and the maths wasn't kind.`; } },
      { label: "Pull back a little", tone: "danger", run: (cc) => { lv(r, -8); return `It's easier not to hear about it. You got busy. ${n} noticed, and stopped telling you things.`; } },
    ]);
  }
  const bill = sum(c, 110);
  return ask("frenvy", r, `${n} has said no to the last three things you suggested, all of them politely, all of them with a reason that wasn't the real one. You think you know the real one: you can afford your life, and ${n} is working very hard to keep up.`, result, d, [
    { label: "Pick up the bill, quietly", sublabel: money(bill), tone: "good", disabled: c.money < bill, run: (cc) => { pay(cc, bill); lv(r, p.temper === "proud" ? 3 : 8); touch(cc, r); return p.temper === "proud" ? `${n} noticed. They said nothing, and also didn't order dessert. You'll be more careful next time.` : `You went to the loo and paid on the way back. ${n} found out, and punched your arm, and was a bit emotional.`; } },
    { label: "Suggest cheaper things", sublabel: "The park, the cheap place", run: (cc) => { lv(r, 6); touch(cc, r); return `Turns out nobody minds a bench and a flask. ${n} laughed more than they had in a long time.`; } },
    { label: "Offer to help, outright", sublabel: money(sum(c, 500)), disabled: c.money < sum(c, 500), run: (cc) => { if (p.temper === "proud") { lv(r, -6); return `${n}'s face closed like a door. You'd said it kindly and it was the wrong thing, and it will take a while to fix.`; } const a = sum(cc, 500); pay(cc, a); r.ledger = (r.ledger ?? 0) + a; lv(r, 5); return `${n} took it with a look you won't forget. "I'll pay you back every penny." You believed them.`; } },
    { label: "Carry on as before", tone: "danger", run: (cc) => { lv(r, -8); return `The invitations kept coming and ${n} kept finding reasons. At some point you stopped asking.`; } },
  ]);
});

registerDecision("frSide", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  const p = hasPartner(c);
  if (!r || !p) return null;
  const n = first(r);
  const pn = first(p);
  const u = ensureUnion(c, p)!;
  const role = roleOfFriend(r);
  const result = { text: "" };
  const gripe = role === "spark" ? `says ${n} is a bad influence` : role === "drama" ? `says every conversation with ${n} ends up being about ${n}` : role === "drifter" ? `says ${n} only calls when ${n} needs something` : `says you spend more time with ${n} than with ${fillThem(p)}`;
  return ask("frside", r, `${pn} ${gripe}. It isn't said as a fight. It's said as a tired fact over washing-up. And you can see exactly why, and you can see exactly why you love ${n}.`, result, d, [
    { label: `See less of ${n}`, sublabel: `${pn} will notice`, run: (cc) => { u.close = clamp(u.close + 4); easeIssue(p, "unheard", 1); lv(r, -9); return `You cut it down to the odd coffee. ${pn} was visibly relieved, and a bit guilty about it. ${n} asked once what had changed, and you said "life."`; } },
    { label: `Stand up for ${n}`, tone: "danger", run: (cc) => { u.close = clamp(u.close - 3); addIssue(p, "unheard", cc.age, 1); lv(r, 5); return `"They're my friend." You said it more sharply than you meant to. ${pn} didn't say anything for the rest of the night, and that was louder.`; } },
    { label: "Get the three of you in one room", sublabel: "It could go either way", tone: "good",
      run: (cc) => { const p2 = personaOf(r); const ok = random() < clamp(0.45 + (p2.conflict === "smooths" ? 0.2 : 0) + (p2.temper === "volatile" ? -0.2 : 0) + (u.close - 50) / 300, 0.15, 0.8); if (ok) { u.close = clamp(u.close + 3); lv(r, 4); return `Dinner at yours. It was stiff for twenty minutes, then ${n} said something genuinely funny at ${pn}'s expense and ${pn} laughed. After that it was fine, mostly.`; } u.close = clamp(u.close - 2); lv(r, -3); return `Dinner at yours. Polite, careful, miserable. They were nice to each other in a way that was worse than a row.`; } },
    { label: "Keep them separate, quietly", run: (cc) => { stressUp(cc, 3); return `You see ${n} in the gaps, and ${pn} in the rest. It works. It also takes a certain amount of managing.`; } },
  ]);
});
const fillThem = (r: Relationship) => (r.gender === "male" ? "him" : r.gender === "female" ? "her" : "them");

registerDecision("frWarn", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  const p = hasPartner(c);
  if (!r || !p) return null;
  const n = first(r);
  const pn = first(p);
  const u = ensureUnion(c, p)!;
  const worst = [...u.issues].sort((a, b) => b.w - a.w)[0];
  const result = { text: "" };
  return ask("frwarn", r, `${n} takes you aside, which ${n} doesn't do. "I'm going to say something, and I want you to know it's because I love you. You seem smaller since you've been with ${pn}. I don't know if that's anything."`, result, d, [
    { label: "Hear them out", tone: "good", run: (cc) => { lv(r, 6); changeStat(cc, "happiness", -1, "Hard to hear"); u.spark = clamp(u.spark + 1); return `You listened to the whole thing without arguing, and then you went for a long walk. It's not that ${n} was right, exactly. It's that nobody had said it.`; } },
    { label: "Ask what they've actually seen", sublabel: "Get specifics", run: (cc) => { lv(r, 4); const t = worst ? `${n} listed it: the way you check your phone when it rings, how you stopped mentioning ${worst.key === "money" ? "the money" : worst.key === "hours" ? "your hours" : "what you used to"}. Mostly, it was ${issueLabel(worst.key).toLowerCase()}.` : `${n} didn't have a single incident. It was a feeling: you're quieter, you apologise more.`; return t; } },
    { label: `Defend ${pn}`, run: (cc) => { lv(r, -5); u.close = clamp(u.close + 2); return `"You don't know what it's like from the inside." ${n} said "okay," and put it away. It will come back out if it has to.`; } },
    { label: "Tell them to mind their own business", tone: "danger", run: (cc) => { lv(r, -14); mem(cc, r, "told_off", "They said the hard thing and you told them to stay out of it.", -2); return `${n} didn't argue. ${n} just stepped back. It was the quiet that told you what you'd done.`; } },
  ]);
});

registerDecision("frCover", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  return ask("frcover", r, `${n} corners you after a night out. "If anyone asks, I was with you on Saturday. All evening. Please don't ask me why."`, result, d, [
    { label: "Cover for them", sublabel: "You owe nobody an explanation. They owe you.", run: (cc) => { lv(r, 8); ensurePal(cc, r).beats = [...(ensurePal(cc, r).beats ?? []), "cover"]; r.favor = clamp((r.favor ?? 50) + 8); if (random() < 0.35) { lv(r, -5); cc.stress = clamp((cc.stress ?? 25) + 4); mem(cc, r, "covered", "You lied for them and it came out.", -2); return `It came out three weeks later. The way it came out meant the first anyone heard of it was your name. ${n}'s partner has not been warm to you since, and ${n} has been strangely quiet.`; } return `You said what they asked. Nobody asked. You're not sure what you covered for, and you've decided that's the arrangement.`; } },
    { label: "Ask what it's about first", sublabel: "Know what you're getting into", run: (cc) => { if (random() < 0.3) { lv(r, 5); return `It was a surprise for ${n}'s partner. A trip. You felt like an idiot for the face you made, and then felt like a fantastic friend.`; } lv(r, -2); return `${n} wouldn't say. That was an answer, and not a good one. You told them you'd think about it.`; } },
    { label: "Refuse, and say why", sublabel: "Honest", tone: "good", run: (cc) => { lv(r, p.values.includes("honesty") ? 2 : -7); mem(cc, r, "wouldnt_cover", "You wouldn't lie for them.", p.values.includes("honesty") ? 1 : -1); return p.values.includes("honesty") ? `${n} breathed out. "You're right. I shouldn't have asked." The weirdest thing was that it made you closer.` : `${n} said it was fine in a tone that meant it wasn't. You'd done the right thing, and it felt like losing something.`; } },
    { label: "Tell them to tell the truth themselves", run: (cc) => { lv(r, -3); if (random() < 0.5) { const L = lifeOf(cc, r); if (L.mate === "married" || L.mate === "partnered") L.mate = random() < 0.5 ? "divorced" : L.mate; return `A fortnight later, ${n} did. It was bad, and loud, and over a long time. They have never said whether they thank you.`; } return `${n} said they would. They haven't, so far as you know.`; } },
  ]);
});

// ============================================================ the group

registerDecision("frReunion", (c, _w, d) => {
  const key = d.data?.key as string;
  const g = groupsOf(c).find((x) => x.key === key);
  if (!g) return null;
  const soc = ensureCircle(c);
  const who = g.members[0];
  const result = { text: "" };
  const full = sum(c, 420), quick = sum(c, 130);
  const hrs = fullTime(c) ? weeklyHours(c) : 0;
  const names = g.members.slice(0, 3).map(first).join(", ");
  const last = soc.met?.[key];
  const text = `The group chat has been going for weeks. ${names} and the rest of ${g.name.toLowerCase()} are planning a weekend, and the thread has gone from "we should" to a booked house. ${last !== undefined ? `It's been ${c.age - last} years since you were all in one place.` : `You've never actually all been in the same room.`}`;
  return ask("frreunion", who, text, result, d, [
    { label: "Go, the whole weekend", sublabel: `${money(full)}${hrs >= 52 ? " · hard to get the days" : ""}`, tone: "good", disabled: c.money < full,
      run: (cc) => { pay(cc, full); soc.met![key] = cc.age; for (const m of g.members) { lv(m, 6); touch(cc, m, "group"); } c_stats(cc, -5, 5, "The weekend"); const wk = daysOff(cc); if (g.members.length >= 4 && random() < 0.4) { const a = g.members[1], b = g.members[2]; lv(a, 2); lv(b, 2); } return `It rained, the house had one working shower and someone burned the lasagne. At two in the morning everyone was on the floor in blankets, and the oldest story in the group got told again, longer than ever.${bring(cc)}${wk}`; } },
    { label: "Come for one night", sublabel: money(quick), disabled: c.money < quick, run: (cc) => { pay(cc, quick); soc.met![key] = cc.age; for (const m of g.members) { lv(m, 2); touch(cc, m, "group"); } c_stats(cc, -2, 2, "A night with them"); return `You drove up, ate with everyone and drove back in the dark. It wasn't the weekend, and you were glad you came.`; } },
    { label: "Can't make it", sublabel: "Send love", run: (cc) => { for (const m of g.members) lv(m, -3); return `They sent you photos. You looked at them on the train, which didn't help.`; } },
  ]);
});
function c_stats(c: Character, stress: number, happy: number, why: string): void { c.stress = clamp((c.stress ?? 25) + stress); changeStat(c, "happiness", happy, why); }

registerDecision("frSplit", (c, _w, d) => {
  const key = d.data?.key as string;
  const g = groupsOf(c).find((x) => x.key === key);
  const a = rel(c, d.data?.a as string), b = rel(c, d.data?.b as string);
  if (!g || !a || !b) return null;
  const an = first(a), bn = first(b);
  const result = { text: "" };
  return ask("frsplit", a, `${an} and ${bn}, who've known each other since before you knew either, have fallen out over something that started small: a comment, a missed message, who said what at someone's birthday. Now there are two group chats, and you're in both.`, result, d, [
    { label: "Try to get them talking", sublabel: "It's your whole group at stake", tone: "good", run: (cc) => { const ok = random() < 0.5; if (ok) { lv(a, 5); lv(b, 5); mem(cc, a, "peacemaker", `You got ${an} and ${bn} in the same room when nobody else could.`, 3); return `It took three tries and one long phone call to each. Then they met on neutral ground and it came out in about ten minutes. You were the one who had to keep from crying.`; } lv(a, -1); lv(b, -1); stressUp(cc, 3); return `It didn't take. They were polite, and it was clear that neither would move first. You can't carry both of them for ever.`; } },
    { label: `Side with ${an}`, run: (cc) => { lv(a, 8); lv(b, -9); mem(cc, b, "took_side", `You sided with ${an} against ${bn}.`, -2); return `You told ${an} they had a point. ${bn} found out within the week, the way these things get found out.`; } },
    { label: `Side with ${bn}`, run: (cc) => { lv(b, 8); lv(a, -9); mem(cc, a, "took_side", `You sided with ${bn} against ${an}.`, -2); return `You told ${bn} they had a point. ${an} found out within the week, the way these things get found out.`; } },
    { label: "Stay out of it", sublabel: "Both are your friends", run: (cc) => { lv(a, -2); lv(b, -2); return `You muted both chats. The group has not been the same since: there are two corners, and you're in neither.`; } },
  ]);
});

// ============================================================ when it's thin

registerDecision("frLonely", (c, _w, d) => {
  const soc = ensureCircle(c);
  const e = c.personality?.e ?? 50;
  const result = { text: "" };
  const who = distantPals(c)[0] ?? c.relationships.find((r) => r.type === "friend" && r.alive) ?? c.relationships.find((r) => r.alive);
  if (!who) return null;
  const text = e <= 35 ? `You can count the people you spoke to this week, and it's a short count. Quiet suits you, mostly. Lately it's less like peace and more like a room you can't leave.` : `The weekend was long and the phone didn't ring. You scrolled through a hundred names and couldn't find the one you wanted to say "are you free" to.`;
  const hasOld = distantPals(c).length > 0;
  const old = distantPals(c)[0];
  return ask("frlonely", who, text, result, d, [
    { label: "Join something", sublabel: `${money(sum(c, 130))} · a class, a club, a team`, tone: "good", disabled: c.money < sum(c, 130), run: (cc) => { pay(cc, sum(cc, 130)); const f = newFriend(cc, "hobby", randomInt(34, 48)); soc.made = cc.age; if (f) { mem(cc, f, "met_hobby", "You met in the second week and it stuck.", 1); return `You went four times before you spoke to anyone. Then ${first(f)} ${newFriendLine("hobby")}. It turns out that's all it takes.`; } return `You went along. Nobody talked to you, and you kept going anyway.`; } },
    { label: hasOld ? `Message ${first(old)}` : "Message someone from before", sublabel: "It's been too long", disabled: !hasOld, run: (cc) => { if (!old) return; old.status = "active"; old.lowYears = 0; lv(old, 14); touch(cc, old, "call"); mem(cc, old, "reached_out", "You reached out after years of nothing.", 2); return `You typed it four times and sent the shortest one. ${first(old)} replied inside a minute: "I was literally just thinking about you."`; } },
    { label: "Go where people are", sublabel: "A quiz night, a cafe, a market", run: (cc) => { if (random() < 0.45 + (e - 50) / 200) { const f = newFriend(cc, "chance", randomInt(30, 42)); soc.made = cc.age; if (f) return `You went on your own, which felt ridiculous, and ${first(f)} ${newFriendLine("chance")}. You swapped numbers in the end, like people do.`; } stressUp(cc, 1); return `You sat in a room full of people, said about six words, and went home. You'll try again.`; } },
    { label: "Sit with it", sublabel: e <= 35 ? "You recharge best alone" : "You'd rather not", run: (cc) => { if (e <= 35) { cc.stress = clamp((cc.stress ?? 25) - 3); return `You let the quiet be what it was. It's not forever, and you don't need a crowd. You're all right.`; } stressUp(cc, 3); changeStat(cc, "happiness", -2, "Another quiet weekend"); return `You let it pass. The phone didn't ring. Another Sunday.`; } },
  ]);
});

registerDecision("frReconnect", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const pal = ensurePal(c, r);
  const result = { text: "" };
  const years = Math.max(2, c.age - (pal.last ?? c.age - 4));
  return ask("frreconnect", r, `A message from ${n}. You haven't spoken in years. "Hey. This is random. I found something of yours and it made me think of you. Hope you're all right."`, result, d, [
    { label: "Write back properly, and suggest a coffee", sublabel: money(sum(c, 40)), tone: "good", disabled: c.money < sum(c, 40), run: (cc) => { pay(cc, sum(c, 40)); r.status = "active"; r.lowYears = 0; lv(r, 18); touch(cc, r); mem(cc, r, "reconnected", `You picked it back up after ${years} years like it was last week.`, 3); return `You met in a cafe neither of you knew. The first five minutes were all "so what do you do now?", and then you were arguing about a thing from school that nobody else would remember.`; } },
    { label: "A short, friendly reply", run: (cc) => { r.status = "active"; lv(r, 6); return `You sent something warm and brief. ${n} sent a thumbs-up. It's a thread, at least.`; } },
    { label: "Leave it on read", tone: "danger", run: (cc) => { lv(r, -4); return `You meant to answer. It's been three weeks.`; } },
  ]);
});

registerDecision("frLifeline", (c, _w, d) => {
  const r = rel(c, d.data?.id as string);
  if (!r) return null;
  const n = first(r);
  const p = personaOf(r);
  const result = { text: "" };
  const amount = sum(c, 500 + Math.round((r.wealth ?? 50) * 12));
  const sofa = sum(c, 350);
  const rough = c.residence?.housing === "homeless";
  soc_off(c);
  return ask("frlifeline", r, `${n} heard you were having a bad time before you said anything. Hard to hide, evidently. "Don't say you're fine. I can hear it. What do you need?"`, result, d, [
    { label: "Take the loan", sublabel: `${money(amount)}, to pay back`, tone: "good", run: (cc) => { cc.money += amount; r.ledger = (r.ledger ?? 0) - amount; lv(r, 5); stressUp(cc, -5); mem(cc, r, "lent_me", "They lent you money when you were at the bottom, without being asked twice.", 3); return `${n} sent ${money(amount)} before you'd finished saying thank you. "Pay me back when you can. Not before." You wrote it down anyway, in a notebook, with the date.`; } },
    { label: rough ? "Take the sofa" : "Stay a few weeks", sublabel: `Saves about ${money(sofa)}`, run: (cc) => { cc.money += sofa; lv(r, -2); cc.stress = clamp((cc.stress ?? 25) - 8); changeStat(cc, "happiness", 3, "Somewhere safe"); mem(cc, r, "put_me_up", "They put you up when you had nowhere else.", 3); return `${n} cleared a drawer. The first night you slept for eleven hours. After a fortnight it got a bit tight, and after a month you both knew it was time, and handled it kindly.`; } },
    { label: "Let them take you out and listen", sublabel: "Not money, just company", run: (cc) => { lv(r, 9); cc.stress = clamp((cc.stress ?? 25) - 5); touch(cc, r); return `You talked for three hours, and nothing was solved, and everything felt different anyway.`; } },
    { label: "Say you're fine", sublabel: p.temper === "proud" ? "It's what you'd do" : "Pride", run: (cc) => { lv(r, -3); changeStat(cc, "happiness", -2, "Pride"); return `${n} let it go, which was kind. You walked home with the full weight of your own stubbornness.`; } },
  ]);
});
function soc_off(c: Character): void { ensureCircle(c).offered = c.age; }

// ============================================================ what you do about it

/** Have people round. Costs money and a Saturday; the group leaves knowing each other better, or not. */
export function hostGathering(c: Character): LifeEvent | null {
  const soc = ensureCircle(c);
  const guests = solid(c);
  if (c.age < 18 || guests.length < 2 || soc.host === c.age) return null;
  const cost = sum(c, 90 + guests.length * 25);
  const p = hasPartner(c);
  const result = { text: "" };
  soc.host = c.age;
  const run = (kind: "cook" | "easy" | "party") => (cc: Character): void => {
    const price = kind === "party" ? Math.round(cost * 1.9) : kind === "cook" ? cost : Math.round(cost * 0.6);
    pay(cc, price);
    const boost = kind === "party" ? 5 : kind === "cook" ? 6 : 3;
    for (const g of guests) { lv(g, boost + randomInt(0, 2)); touch(cc, g, "host"); }
    c_stats(cc, kind === "party" ? 4 : -3, kind === "party" ? 4 : 3, "Everyone in your home");
    let t = kind === "cook" ? `You cooked for ${guests.length}. The chicken was a bit dry and nobody said a word. Everyone stayed until midnight, which was the point.` : kind === "easy" ? `Takeaway, a speaker, no fuss. It turns out that what people remember is who showed up, not what was on the plates.` : `A proper party. Someone broke a glass and someone else sang. At 3 a.m. you were washing up with two people you've known for years, and it felt like being a person in a story.`;
    if (p) ensureUnion(cc, p)!.close = clamp(ensureUnion(cc, p)!.close + 1);
    if (guests.length >= 3 && random() < (kind === "party" ? 0.35 : 0.2)) { const [a, b] = [guests[0], guests[guests.length - 1]]; lv(a, -3); lv(b, -3); t += ` Near the end, ${first(a)} and ${first(b)} had a quiet, cold disagreement about something old, which you pretended not to see.`; }
    if (random() < 0.3) { const f = newFriend(cc, "chance", randomInt(30, 42)); if (f) t += ` One of the plus-ones, ${first(f)}, ${newFriendLine("chance")}. You've swapped numbers.`; }
    result.text = t;
  };
  return {
    id: uid("frhost"), minAge: 0, maxAge: 999, logText: () => "",
    text: () => `You're having people round. ${guests.length} of them, the ones who'd come. What kind of night is it?`,
    choices: [
      { label: "Cook for everyone", sublabel: money(cost), disabled: c.money < cost, tone: "good", effect: run("cook"), resultText: () => result.text },
      { label: "Order in, keep it easy", sublabel: money(Math.round(cost * 0.6)), disabled: c.money < Math.round(cost * 0.6), effect: run("easy"), resultText: () => result.text },
      { label: "Make it a proper party", sublabel: money(Math.round(cost * 1.9)), disabled: c.money < Math.round(cost * 1.9), effect: run("party"), resultText: () => result.text },
      { label: "Never mind", effect: () => { soc.host = undefined; result.text = "You decided the washing-up wasn't worth it."; }, resultText: () => result.text },
    ],
  };
}

/** Go and put yourself in rooms with people. A shy person gets less out of it; a bold one meets more. */
export function makeFriends(c: Character): LifeEvent | null {
  const soc = ensureCircle(c);
  if (c.age < 18 || soc.made === c.age) return null;
  const e = c.personality?.e ?? 50;
  const base = clamp(0.4 + (e - 50) / 140, 0.15, 0.8);
  const result = { text: "" };
  const go = (how: "hobby" | "neighbour" | "chance" | "online", price: number, chance: number, line: string, miss: string) => (cc: Character): void => {
    soc.made = cc.age;
    pay(cc, price);
    if (random() < clamp(chance, 0.1, 0.85)) {
      const f = newFriend(cc, how, randomInt(30, 44));
      if (f) { result.text = `${line} ${first(f)} ${newFriendLine(how)}.`; mem(cc, f, `met_${how}`, "You met by chance and it stuck.", 1); return; }
    }
    stressUp(cc, 1); result.text = miss;
  };
  const cheap = sum(c, 60), club = sum(c, 140);
  return {
    id: uid("frmake"), minAge: 0, maxAge: 999, logText: () => "",
    text: () => `You decide it's time to meet new people. ${e <= 35 ? "It's not easy for you, which is exactly why it counts." : "You're good at this, when you actually leave the house."} Where do you go?`,
    choices: [
      { label: "A class or a club", sublabel: money(club), disabled: c.money < club, tone: "good", effect: go("hobby", club, base + 0.2, "You turned up three weeks running.", "Everyone else already seemed to know each other. You went back anyway, and it was a bit better."), resultText: () => result.text },
      { label: "Volunteer somewhere", sublabel: "Free", effect: go("chance", 0, base + 0.05, "You spent a Saturday stacking boxes with strangers.", "You were busy enough that no one talked. You helped, though, which is something."), resultText: () => result.text },
      { label: "Knock on a neighbour's door", sublabel: "Awkward, effective", effect: go("neighbour", cheap, base, "You took round something you'd baked, badly.", "They were polite and in the middle of something. You got a nod on the stairs afterwards, at least."), resultText: () => result.text },
      { label: "A meet-up from an app", sublabel: money(cheap), disabled: c.money < cheap, effect: go("online", cheap, base - 0.1, "You nearly cancelled twice.", "It was mostly people on their phones, waiting for someone else to start."), resultText: () => result.text },
      { label: "Not now", effect: () => { soc.made = undefined; result.text = "Another time."; }, resultText: () => result.text },
    ],
  };
}

// ============================================================ choosing the year's scene

const KINDS = new Set(["frWedding", "frBaby", "frDivorce", "frJobLoss", "frCrisis", "frMove", "frFlake", "frEnvy", "frSide", "frWarn", "frCover", "frReunion", "frSplit", "frLonely", "frReconnect", "frLifeline"]);
const lifeKind: Record<string, string> = { wedding: "frWedding", baby: "frBaby", divorce: "frDivorce", job: "frJobLoss", move: "frMove", crisis: "frCrisis" };

export function friendYear(c: Character, _world: WorldState): void {
  if (c.age < 18) return;
  const soc = ensureCircle(c);
  const triggers = tickFriends(c);
  if (soc.qAge === c.age || (c.decisions ?? []).some((q) => KINDS.has(q.kind))) return;
  if (c.inJail) return;

  // the big days come first: a wedding is a wedding
  if (triggers.length && random() < 0.92) {
    const t = triggers[0];
    queueDecision(c, { kind: lifeKind[t.what], data: { id: t.r.id } });
    soc.qAge = c.age;
    return;
  }

  const opts: { kind: string; weight: number; data?: Record<string, unknown> }[] = [];
  const friends = pals(c);
  const sol = solid(c);
  const p = hasPartner(c);
  const u = p ? ensureUnion(c, p) : undefined;
  const e = c.personality?.e ?? 50;

  // hard times: someone notices
  const broke = (c.unemp && c.unemp.yearsLeft >= 0) || c.money < sum(c, 250) || c.residence?.housing === "homeless";
  const helper = sol.filter((r) => r.level >= 55 && (r.wealth ?? 50) >= 35).sort((a, b) => b.level - a.level)[0];
  if (broke && helper && (soc.offered === undefined || c.age - soc.offered >= 3)) opts.push({ kind: "frLifeline", weight: 6, data: { id: helper.id } });

  if (sol.length < 2 && (soc.lonely >= 1 || sol.length === 0) && (soc.askedLonely === undefined || c.age - soc.askedLonely >= 4)) opts.push({ kind: "frLonely", weight: 1.8 + Math.min(soc.lonely, 3) * 0.3 });
  const old = distantPals(c).filter((r) => r.level >= 10 && c.age - (ensurePal(c, r).last ?? 0) >= 3)[0];
  if (old) opts.push({ kind: "frReconnect", weight: 1.3, data: { id: old.id } });

  const flake = sol.filter((r) => ["spark", "drifter"].includes(roleOfFriend(r)) && r.level >= 40 && c.age - (ensurePal(c, r).last ?? 0) >= 3 && !(ensurePal(c, r).beats ?? []).includes(`fk${Math.floor(c.age / 4)}`))[0];
  if (flake) opts.push({ kind: "frFlake", weight: 1, data: { id: flake.id } });

  const st = standingOf(c);
  const gap = sol.map((r) => ({ r, g: (r.wealth ?? 50) - st })).filter((x) => Math.abs(x.g) >= 26)[0];
  if (gap && c.age - (ensurePal(c, gap.r).last ?? 0) >= 3) opts.push({ kind: "frEnvy", weight: 1.1, data: { id: gap.r.id, kind: gap.g > 0 ? "ahead" : "behind" } });

  if (p && u) {
    const rubbing = sol.filter((r) => r.level >= 50 && !["rock", "confidant"].includes(roleOfFriend(r)))[0];
    if (rubbing && (u.strain >= 40 || freeTime(c) < 45)) opts.push({ kind: "frSide", weight: 0.9, data: { id: rubbing.id } });
    const wise = sol.filter((r) => r.level >= 55 && ["confidant", "rock"].includes(roleOfFriend(r)) && !(ensurePal(c, r).beats ?? []).includes(`wn${Math.floor(c.age / 4)}`))[0];
    if (wise && (u.close < 55 || u.strain >= 48 || (p.trust ?? 100) < 70)) opts.push({ kind: "frWarn", weight: 2.4, data: { id: wise.id } });
  }

  const sly = sol.filter((r) => { const L = ensurePal(c, r).life; return L && (L.mate === "married" || L.mate === "partnered") && ["spark", "drama", "drifter"].includes(roleOfFriend(r)) && r.level >= 50 && ageOfSafe(c, r) >= 24; })[0];
  if (sly && !(ensurePal(c, sly).beats ?? []).includes("cover")) opts.push({ kind: "frCover", weight: 0.35, data: { id: sly.id } });

  for (const g of groupsOf(c)) {
    const last = soc.met?.[g.key];
    if (c.age >= 22 && (last === undefined ? c.age - (g.members[0].met ?? c.age) >= 2 : c.age - last >= 3)) opts.push({ kind: "frReunion", weight: 1.4, data: { key: g.key } });
    if (g.members.length >= 3) { const a = g.members[0], b = g.members[g.members.length - 1]; if (a.id !== b.id) opts.push({ kind: "frSplit", weight: 0.45, data: { key: g.key, a: a.id, b: b.id } }); }
  }
  void friends; void e;
  if (!opts.length) return;
  const total = opts.reduce((s, o) => s + o.weight, 0);
  const strong = opts.some((o) => o.weight >= 5);
  // a year already carrying other decisions is not the year for a friend to want something too
  if (!strong && (c.decisions ?? []).length >= 1) return;
  if (!strong && random() > Math.min(0.45, 0.12 + total * 0.05)) return;
  let r = random() * total;
  let chosen = opts[0];
  for (const o of opts) { r -= o.weight; if (r <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: chosen.kind, data: chosen.data });
  if (chosen.kind === "frLonely") soc.askedLonely = c.age;
  if (chosen.kind === "frWarn") { const f = rel(c, chosen.data?.id as string); if (f) { const pl = ensurePal(c, f); pl.beats = [...(pl.beats ?? []), `wn${Math.floor(c.age / 4)}`]; } }
  if (chosen.kind === "frFlake") { const f = rel(c, chosen.data?.id as string); if (f) { const pl = ensurePal(c, f); pl.beats = [...(pl.beats ?? []), `fk${Math.floor(c.age / 4)}`]; } }
  soc.qAge = c.age;
}
const ageOfSafe = (c: Character, r: Relationship): number => Math.max(0, c.age - (r.bornOffset ?? 0));
void isPal; void isSolid; void scaleOf; void traitMod; void ORIGIN;
