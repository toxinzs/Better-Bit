import { Character, LifeEvent, Memory } from "../../types";
import { clamp } from "../../engine/util";
import { loseJob } from "../../engine/career";
import { changeStat } from "../../engine/stats";
import { costScale, ensureSocial, revScale } from "../../engine/creatorCore";
import { ageOf } from "../../engine/people";
import { ago, fresh, has, recall, remember } from "../../engine/memory";

import { random } from "../../engine/rng";
// Consequences. Each of these waits for something you did years ago (see engine/memory.ts), then
// comes back: the diploma you skipped, the loan nobody repaid, the partner you cheated on, the
// bridge you burned. Their ids start with "ripple-" so the engine can give them a nudge: a due
// consequence gets drawn ahead of the ordinary pool some of the time.

const spend = (c: Character, base: number) => Math.round(base * costScale(c));
const earn = (c: Character, base: number) => Math.round(base * revScale(c));
const employed = (c: Character) => !!c.job && c.job.kind === "fulltime" && !c.inJail;
const partner = (c: Character) => c.relationships.find((r) => r.type === "partner" && r.alive);
const byName = (c: Character, name?: string) => (name ? c.relationships.find((r) => r.alive && r.name === name) : undefined);
const stress = (c: Character, n: number) => {
  c.stress = clamp((c.stress ?? 25) + n);
};
const bond = (r: { level: number } | undefined, n: number) => {
  if (r) r.level = clamp(r.level + n);
};
// the memory this event is about; marks it used so it only comes back once
const take = (c: Character, kind: string, min: number, max = 80): Memory | undefined => {
  const m = fresh(c, kind, min, max);
  if (m) m.used = true;
  return m;
};
// the result is a memory too, tied back to the thing that caused it
const echo = (c: Character, cause: Memory | undefined, kind: string, text: string, cat: Memory["cat"], who?: string) => {
  remember(c, `echo-${kind}`, text, cat, { cause: cause?.id, echo: true, who, unique: false });
};
const yrs = (c: Character, m?: Memory) => (m ? c.age - m.age : 0);
const when = (m?: Memory) => (m ? `at ${m.age}` : "years ago");

export const RIPPLE_EVENTS: LifeEvent[] = [
  // ------------------------------------------------------------------ school
  {
    id: "ripple-diploma-door",
    minAge: 22, maxAge: 62, weight: 3,
    condition: (c) => c.diploma === "none" && (!!fresh(c, "dropped_out", 6) || !!fresh(c, "no_diploma", 6) || !!fresh(c, "expelled", 6)),
    text: (c) => {
      const m = fresh(c, "dropped_out", 6) ?? fresh(c, "no_diploma", 6) ?? fresh(c, "expelled", 6);
      return `A job you really want asks for a high school diploma. You left school ${when(m)}, and after ${yrs(c, m)} years it's finally in the way.`;
    },
    choices: [
      { label: "Take the equivalency exam", sublabel: "Costs money and a lot of evenings", effect: (c) => { const m = take(c, "dropped_out", 6) ?? take(c, "no_diploma", 6) ?? take(c, "expelled", 6); c.money -= spend(c, 400); if (random() < 0.55 + (c.stats.smarts - 50) / 250) { c.diploma = "ged"; changeStat(c, "smarts", 1, "Finally finishing"); changeStat(c, "happiness", 6, "A long-overdue win"); echo(c, m, "ged", "Finally earned your diploma, years late.", "School"); c.yearLog.push("You passed. It took a decade, and it felt amazing."); } else { stress(c, 4); c.yearLog.push("You failed the exam by a few points. You can try again."); } }, resultText: () => "Evenings of study, an exam hall full of strangers." },
      { label: "Talk your way past it", effect: (c) => { const m = take(c, "dropped_out", 6) ?? take(c, "no_diploma", 6) ?? take(c, "expelled", 6); if (random() < 0.35 + ((c.talents?.social ?? 50) - 50) / 200) { c.network = clamp((c.network ?? 0) + 4); echo(c, m, "diploma-charm", "Talked your way past a diploma requirement.", "School"); c.yearLog.push("Your charm did what a certificate couldn't. They hired you anyway."); } else { changeStat(c, "happiness", -4, "Not good enough on paper"); echo(c, m, "diploma-charm", "Lost out on a job for lacking a diploma.", "School"); c.yearLog.push("They were polite about it. They still said no."); } }, resultText: () => "" },
      { label: "Let it go", effect: (c) => { take(c, "dropped_out", 6); take(c, "no_diploma", 6); take(c, "expelled", 6); changeStat(c, "happiness", -2, "A door that stayed shut"); }, resultText: () => "Some doors stay shut. You told yourself you didn't want it anyway." },
    ],
  },
  {
    id: "ripple-dropout-classmate",
    minAge: 26, maxAge: 60, weight: 2,
    condition: (c) => !!fresh(c, "dropped_out", 9) || !!fresh(c, "flunked_out", 9),
    text: (c) => {
      const m = fresh(c, "dropped_out", 9) ?? fresh(c, "flunked_out", 9);
      return `You run into someone from your old class, the one you left ${when(m)}. They're doing very well. They remember you fondly, which somehow makes it harder.`;
    },
    choices: [
      { label: "Be genuinely pleased for them", effect: (c) => { const m = take(c, "dropped_out", 9) ?? take(c, "flunked_out", 9); changeStat(c, "happiness", 3, "A good old friend"); c.network = clamp((c.network ?? 0) + 3); echo(c, m, "classmate", "Bumped into a classmate who'd done well, and was glad for them.", "School"); }, resultText: () => "You had a coffee. It turned out they'd struggled too." },
      { label: "Quietly compare yourself", effect: (c) => { const m = take(c, "dropped_out", 9) ?? take(c, "flunked_out", 9); changeStat(c, "happiness", -4, "What might have been"); echo(c, m, "classmate", "Met a classmate who'd made it. It stung.", "School"); }, resultText: () => "You smiled until you were out of sight." },
      { label: "Ask how they did it", effect: (c) => { const m = take(c, "dropped_out", 9) ?? take(c, "flunked_out", 9); changeStat(c, "smarts", 1, "Learning from someone"); echo(c, m, "classmate", "A classmate shared how they'd got where they were.", "School"); }, resultText: () => "It wasn't magic. It was just a decade of showing up." },
    ],
  },
  {
    id: "ripple-expelled-apology",
    minAge: 24, maxAge: 70, weight: 2,
    condition: (c) => !!fresh(c, "expelled", 8),
    text: (c) => `A letter arrives from the school you were expelled from ${when(recall(c, "expelled"))}. The old head teacher has retired, and they'd like to say something.`,
    choices: [
      { label: "Read it properly", effect: (c) => { const m = take(c, "expelled", 8); changeStat(c, "happiness", 5, "Closure"); echo(c, m, "expelled", "An old head teacher wrote to say they'd judged you too harshly.", "School"); }, resultText: () => "It was short, and it said what you'd waited years to hear." },
      { label: "Bin it", effect: (c) => { take(c, "expelled", 8); stress(c, -1); }, resultText: () => "Some things are better left behind." },
    ],
  },
  // ------------------------------------------------------------------ work
  {
    id: "ripple-fired-boss",
    minAge: 24, maxAge: 65, weight: 2.4,
    condition: (c) => employed(c) && !!fresh(c, "fired", 4),
    text: (c) => `You find out your new manager used to work with the boss who fired you ${when(recall(c, "fired"))}. They've called to ask what you were like.`,
    choices: [
      { label: "Tell them it was a bad fit, and own your part", effect: (c) => { const m = take(c, "fired", 4); if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) + 6); echo(c, m, "fired", "Owned being fired when it came up years later, and it helped.", "Work"); }, resultText: () => "Honesty did more for you than spin would have." },
      { label: "Get in first and blame the old boss", effect: (c) => { const m = take(c, "fired", 4); if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 6); echo(c, m, "fired", "Blamed an old boss and it came back to bite.", "Work"); }, resultText: () => "Your manager wrote something down and said nothing." },
      { label: "Hope it doesn't come up", effect: (c) => { take(c, "fired", 4); stress(c, 4); }, resultText: () => "It came up. Awkwardly." },
    ],
  },
  {
    id: "ripple-laidoff-call",
    minAge: 26, maxAge: 62, weight: 2,
    condition: (c) => !!fresh(c, "laid_off", 3) && c.age >= 28,
    text: (c) => `An old colleague from the company that laid you off ${when(recall(c, "laid_off"))} has started their own firm, and they remember how hard you worked. They want you.`,
    choices: [
      { label: "Take the job", effect: (c) => { const m = take(c, "laid_off", 3); if (c.job) c.job.salary = Math.round(c.job.salary * 1.12); c.network = clamp((c.network ?? 0) + 6); changeStat(c, "happiness", 5, "Being wanted"); echo(c, m, "laidoff-call", "An old colleague hired you, years after you were laid off.", "Work"); }, resultText: () => "Being let go turned out to be the start of something." },
      { label: "Stay where you are", effect: (c) => { take(c, "laid_off", 3); c.network = clamp((c.network ?? 0) + 2); }, resultText: () => "You thanked them, and kept the door ajar." },
    ],
  },
  {
    id: "ripple-quit-bridge",
    minAge: 26, maxAge: 62, weight: 1.8,
    condition: (c) => !!fresh(c, "quit_job", 6) && employed(c),
    text: () => "A recruiter calls about a role at the firm you walked out on years ago. The person who runs it now was there when you left.",
    choices: [
      { label: "Go to the interview", effect: (c) => { const m = take(c, "quit_job", 6); if (random() < 0.5) { if (c.job) c.job.salary = Math.round(c.job.salary * 1.15); changeStat(c, "happiness", 4, "A second chance"); echo(c, m, "quit-bridge", "Went back to a firm you'd walked out on, and they were glad.", "Work"); c.yearLog.push("They'd forgiven you long ago. You took the better-paid job."); } else { stress(c, 3); c.yearLog.push("It was civil, and it went nowhere."); } }, resultText: () => "" },
      { label: "Politely decline", effect: (c) => { take(c, "quit_job", 6); }, resultText: () => "Some bridges are better left as they are." },
    ],
  },
  {
    id: "ripple-business-investor",
    minAge: 28, maxAge: 66, weight: 2,
    condition: (c) => !!fresh(c, "business_failed", 4) && !c.business,
    text: (c) => `Someone who invested in the business that went under ${when(recall(c, "business_failed"))} is back. They don't blame you. They want to back your next idea.`,
    choices: [
      { label: "Take the money and try again", sublabel: "A fresh start, with strings", effect: (c) => { const m = take(c, "business_failed", 4); c.money += earn(c, 20000); stress(c, 6); changeStat(c, "happiness", 3, "A second shot"); echo(c, m, "second-shot", "An investor gave you a second chance after your business failed.", "Work"); }, resultText: () => "They wired the money that week. The clock started." },
      { label: "Turn it down, you've learned your lesson", effect: (c) => { take(c, "business_failed", 4); changeStat(c, "smarts", 1, "Knowing your limits"); }, resultText: () => "They respected that, and shook your hand." },
    ],
  },
  {
    id: "ripple-first-boss",
    minAge: 32, maxAge: 75, weight: 1.4,
    condition: (c) => !!fresh(c, "first_job", 14),
    text: (c) => `Your very first boss, from when you started out at ${recall(c, "first_job")?.age ?? 18}, sends a message: "I saw how well you've done. I always knew you would."`,
    choices: [
      { label: "Call and say thank you", effect: (c) => { const m = take(c, "first_job", 14); changeStat(c, "happiness", 5, "Gratitude"); c.network = clamp((c.network ?? 0) + 3); echo(c, m, "first-boss", "Thanked your first boss for believing in you.", "Work"); }, resultText: () => "You talked for an hour. Neither of you wanted to hang up." },
      { label: "Send a quick reply", effect: (c) => { take(c, "first_job", 14); changeStat(c, "happiness", 1, "A kind message"); }, resultText: () => "It was nice. You meant to call, and you didn't." },
    ],
  },
  // ------------------------------------------------------------------ the law
  {
    id: "ripple-record-check",
    minAge: 20, maxAge: 64, weight: 3,
    condition: (c) => employed(c) && (!!fresh(c, "criminal_record", 4) || !!fresh(c, "served_time", 4)) && c.criminalRecord === true,
    text: (c) => `A routine background check at work has turned up your record from ${when(recall(c, "criminal_record") ?? recall(c, "served_time"))}. HR would like a word.`,
    choices: [
      { label: "Be honest and own it", effect: (c) => { const m = take(c, "criminal_record", 4) ?? take(c, "served_time", 4); if (random() < 0.7) { if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) + 4); changeStat(c, "happiness", 2, "Being honest"); echo(c, m, "record-check", "Told your employer about your record and they stood by you.", "Trouble"); c.yearLog.push("They said they respected you for telling them yourself."); } else { stress(c, 8); echo(c, m, "record-check", "Your old record cost you a job.", "Trouble"); c.yearLog.push("They let you go 'to protect the company'."); loseJob(c, "fired"); } }, resultText: () => "" },
      { label: "Say it was a long time ago", effect: (c) => { const m = take(c, "criminal_record", 4) ?? take(c, "served_time", 4); if (c.job) c.job.rapport = clamp((c.job.rapport ?? 50) - 3); echo(c, m, "record-check", "Brushed off your record at work. It sat badly.", "Trouble"); stress(c, 4); }, resultText: () => "HR nodded, and made a note in your file." },
      { label: "Quit before they decide", effect: (c) => { const m = take(c, "criminal_record", 4) ?? take(c, "served_time", 4); c.job = null; stress(c, 6); echo(c, m, "record-check", "Quit a job rather than face questions about your record.", "Trouble"); }, resultText: () => "You cleared your desk before lunch." },
    ],
  },
  {
    id: "ripple-record-mentor",
    minAge: 26, maxAge: 75, weight: 2.2,
    condition: (c) => !!fresh(c, "served_time", 8) && !c.inJail,
    text: (c) => `A youth programme asks you to talk to teenagers about prison. You served your time ${when(recall(c, "served_time"))}, and they think your story could stop someone.`,
    choices: [
      { label: "Tell your story", effect: (c) => { const m = take(c, "served_time", 8); changeStat(c, "happiness", 7, "Making it count"); c.network = clamp((c.network ?? 0) + 4); echo(c, m, "mentor", "Turned your time inside into something good by mentoring teenagers.", "Trouble"); }, resultText: () => "A boy in the back row stayed behind to ask one question. You'll remember it for life." },
      { label: "Not ready to relive it", effect: (c) => { take(c, "served_time", 8); stress(c, 2); }, resultText: () => "Maybe one day." },
    ],
  },
  {
    id: "ripple-prison-friend",
    minAge: 22, maxAge: 60, weight: 1.8,
    condition: (c) => !!fresh(c, "served_time", 2, 25) && !c.inJail,
    text: () => "Someone you knew inside has found you. They've got 'a straightforward bit of business' and they remember who looked out for them.",
    choices: [
      { label: "Hear them out", sublabel: "Easy money, and you know how this goes", effect: (c) => { const m = take(c, "served_time", 2, 25); c.money += earn(c, 6000); c.criminalRecord = true; stress(c, 9); changeStat(c, "happiness", -4, "Back in old company"); echo(c, m, "prison-friend", "Got pulled back into old company after prison.", "Trouble"); }, resultText: () => "The money was real. So was the feeling that you'd made a mistake." , tone: "danger" },
      { label: "Walk away", effect: (c) => { const m = take(c, "served_time", 2, 25); changeStat(c, "happiness", 3, "Staying clear"); echo(c, m, "prison-friend", "Turned down an old friend's dodgy offer.", "Trouble"); }, resultText: () => "It was one of the harder conversations you've had.", tone: "good" },
    ],
  },
  // ------------------------------------------------------------------ money
  {
    id: "ripple-bankrupt-credit",
    minAge: 28, maxAge: 80, weight: 2.4,
    condition: (c) => !!fresh(c, "bankruptcy", 7),
    text: (c) => `Seven years on, your bankruptcy ${when(recall(c, "bankruptcy"))} finally drops off your credit file. A letter congratulates you on a fresh start.`,
    choices: [
      { label: "Apply for a proper loan to prove it", effect: (c) => { const m = take(c, "bankruptcy", 7); c.creditScore = clamp((c.creditScore ?? 600) + 60, 300, 850); changeStat(c, "happiness", 4, "A clean file"); echo(c, m, "credit", "Your credit recovered after bankruptcy.", "Money"); }, resultText: () => "The first 'approved' in years." },
      { label: "Never borrow again", effect: (c) => { const m = take(c, "bankruptcy", 7); c.creditScore = clamp((c.creditScore ?? 600) + 30, 300, 850); stress(c, -3); echo(c, m, "credit", "Swore off borrowing after bankruptcy.", "Money"); }, resultText: () => "A rule you've kept, and slept better for." },
    ],
  },
  {
    id: "ripple-bankrupt-ghost",
    minAge: 24, maxAge: 80, weight: 1.6,
    condition: (c) => !!fresh(c, "bankruptcy", 3, 15),
    text: () => "A collections agency is on the phone about a debt from before your bankruptcy. They sound very sure. It's the kind of call that makes your stomach drop.",
    choices: [
      { label: "Ask for it in writing", effect: (c) => { const m = take(c, "bankruptcy", 3, 15); changeStat(c, "smarts", 1, "Knowing your rights"); echo(c, m, "ghost-debt", "Stood up to a collector over a wiped debt.", "Money"); }, resultText: () => "The debt was wiped years ago. They hung up first." },
      { label: "Pay them to make it stop", effect: (c) => { const m = take(c, "bankruptcy", 3, 15); c.money -= spend(c, 600); echo(c, m, "ghost-debt", "Paid a debt that had already been wiped.", "Money"); }, resultText: () => "You found out later you never owed it." , tone: "danger" },
    ],
  },
  {
    id: "ripple-lent-repaid",
    minAge: 18, maxAge: 90, weight: 3,
    condition: (c) => { const m = fresh(c, "lent_money", 2); return !!m && !!byName(c, m.who); },
    text: (c) => { const m = fresh(c, "lent_money", 2)!; return `${m.who} turns up. It's been ${yrs(c, m)} years since you lent them money, and neither of you has mentioned it since.`; },
    choices: [
      { label: "Ask for it back", effect: (c) => { const m = take(c, "lent_money", 2)!; const r = byName(c, m.who); if (random() < (r ? r.level / 130 : 0.2) + 0.15) { c.money += earn(c, 700); bond(r, 2); echo(c, m, "lent", `${m.who} paid back what you lent them.`, "Money", m.who); c.yearLog.push(`${m.who} paid you back in full, and apologised for the wait.`); } else { bond(r, -10); echo(c, m, "lent", `${m.who} never paid you back, and it came between you.`, "Money", m.who); c.yearLog.push(`${m.who} got defensive. You didn't see a penny, and the friendship cooled.`); } }, resultText: () => "" },
      { label: "Forgive it", effect: (c) => { const m = take(c, "lent_money", 2)!; const r = byName(c, m.who); bond(r, 8); changeStat(c, "happiness", 3, "Letting it go"); echo(c, m, "lent", `You forgave ${m.who}'s debt, and it brought you closer.`, "Money", m.who); }, resultText: () => "They cried. You hadn't expected that." },
    ],
  },
  {
    id: "ripple-lottery-hangers",
    minAge: 20, maxAge: 85, weight: 2.6,
    condition: (c) => !!fresh(c, "lottery", 1, 6),
    text: () => "Since you won the lottery, people you haven't heard from in decades have started getting in touch. A cousin is the latest. It's an emergency, apparently.",
    choices: [
      { label: "Help generously", effect: (c) => { const m = take(c, "lottery", 1, 6); c.money -= earn(c, 4000); const f = c.relationships.find((r) => r.alive && r.type !== "classmate" && r.type !== "teacher"); bond(f, 4); echo(c, m, "windfall", "Shared your lottery win, and got a lot of new 'friends'.", "Money"); }, resultText: () => "It helped them. Then the next cousin called." },
      { label: "Hold the line", effect: (c) => { const m = take(c, "lottery", 1, 6); changeStat(c, "happiness", -2, "Feeling guarded"); echo(c, m, "windfall", "Said no to people who only wanted your lottery money.", "Money"); }, resultText: () => "You got a reputation for being tight. You can live with it." },
    ],
  },
  {
    id: "ripple-lottery-regret",
    minAge: 24, maxAge: 90, weight: 1.6,
    condition: (c) => !!fresh(c, "lottery", 7),
    text: (c) => (c.money > 120000 * revScale(c) ? "A magazine asks about your lottery win from years back. You still have most of it, and you're quietly proud of that." : "A magazine asks about your lottery win from years back. You find yourself hoping they never ask where it all went."),
    choices: [
      { label: "Do the interview", effect: (c) => { const m = take(c, "lottery", 7); const kept = c.money > 120000 * revScale(c); changeStat(c, "happiness", kept ? 5 : -4, "Looking back"); echo(c, m, "lottery-after", kept ? "Looked back on your lottery win with pride." : "Looked back on your lottery win with regret.", "Money"); }, resultText: () => "" },
      { label: "Say no", effect: (c) => { take(c, "lottery", 7); }, resultText: () => "That chapter is closed." },
    ],
  },
  // ------------------------------------------------------------------ love and family
  {
    id: "ripple-cheat-secret",
    minAge: 22, maxAge: 85, weight: 3,
    condition: (c) => (!!fresh(c, "cheated_free", 3) || !!fresh(c, "cheated_caught", 5)) && !!partner(c),
    text: (c) => `${partner(c)!.name} found something old: messages from ${when(recall(c, "cheated_free") ?? recall(c, "cheated_caught"))}. They haven't said a word. They're just sitting very still.`,
    choices: [
      { label: "Tell the whole truth", effect: (c) => { const m = take(c, "cheated_free", 3) ?? take(c, "cheated_caught", 5); const p = partner(c); bond(p, -14); changeStat(c, "happiness", -6, "Coming clean"); echo(c, m, "cheat-secret", `Told ${p?.name} the truth about the past.`, "Love", p?.name); }, resultText: () => "It was the worst night of the relationship. It might also be the start of a better one." },
      { label: "Insist it meant nothing", effect: (c) => { const m = take(c, "cheated_free", 3) ?? take(c, "cheated_caught", 5); const p = partner(c); if (random() < 0.35) { bond(p, -4); } else { bond(p, -22); } echo(c, m, "cheat-secret", `${p?.name} found out about your past and didn't believe you.`, "Love", p?.name); stress(c, 6); }, resultText: () => "They looked at you for a long time." },
      { label: "Blame them for snooping", effect: (c) => { const m = take(c, "cheated_free", 3) ?? take(c, "cheated_caught", 5); const p = partner(c); bond(p, -26); echo(c, m, "cheat-secret", "Blamed your partner for finding out about your past.", "Love", p?.name); stress(c, 5); }, resultText: () => "That did not help.", tone: "danger" },
    ],
  },
  {
    id: "ripple-divorce-child",
    minAge: 28, maxAge: 85, weight: 2.4,
    condition: (c) => !!fresh(c, "divorced", 3) && c.relationships.some((r) => r.type === "child" && r.alive && r.status !== "placed" && ageOf(c, r) >= 11),
    text: (c) => { const m = recall(c, "divorced"); return `Your child asks, out of nowhere, why you and ${m?.who ?? "their other parent"} split up. They've clearly been thinking about it for a while.`; },
    choices: [
      { label: "Be honest, gently", effect: (c) => { const m = take(c, "divorced", 3); const k = c.relationships.find((r) => r.type === "child" && r.alive); bond(k, 6); echo(c, m, "divorce-child", "Explained the divorce honestly to your child.", "Family"); }, resultText: () => "They listened. Then they hugged you." },
      { label: "Put the blame on the other parent", effect: (c) => { const m = take(c, "divorced", 3); const k = c.relationships.find((r) => r.type === "child" && r.alive); bond(k, -9); echo(c, m, "divorce-child", "Blamed the other parent in front of your child.", "Family"); }, resultText: () => "They went quiet in a way you recognised.", tone: "danger" },
      { label: "Change the subject", effect: (c) => { take(c, "divorced", 3); stress(c, 2); }, resultText: () => "The question didn't go away." },
    ],
  },
  {
    id: "ripple-wedding-anniversary",
    minAge: 30, maxAge: 95, weight: 2.4,
    condition: (c) => !!fresh(c, "married", 10) && !!partner(c)?.married,
    text: (c) => { const n = yrs(c, recall(c, "married")); return `It's your ${n >= 25 ? "twenty-fifth" : "tenth"} wedding anniversary. ${partner(c)!.name} hasn't mentioned it. You can't tell if that's a hint.`; },
    choices: [
      { label: "Plan something big", sublabel: "A trip, a dinner, a speech", effect: (c) => { const m = take(c, "married", 10); const p = partner(c); c.money -= spend(c, 1800); bond(p, 12); changeStat(c, "happiness", 7, "An anniversary to remember"); echo(c, m, "anniversary", `Celebrated your anniversary with ${p?.name}.`, "Love", p?.name); }, resultText: () => "You cried at dinner. So did they.", tone: "good" },
      { label: "A quiet night in", effect: (c) => { const m = take(c, "married", 10); const p = partner(c); bond(p, 5); changeStat(c, "happiness", 3, "Being together"); echo(c, m, "anniversary", `Spent a quiet anniversary with ${p?.name}.`, "Love", p?.name); }, resultText: () => "Takeaway, the old album, a long chat." },
      { label: "Forget about it", effect: (c) => { const m = take(c, "married", 10); const p = partner(c); bond(p, -11); echo(c, m, "anniversary", `Forgot your anniversary with ${p?.name}.`, "Love", p?.name); }, resultText: () => "It was noticed.", tone: "danger" },
    ],
  },
  {
    id: "ripple-young-parent",
    minAge: 36, maxAge: 70, weight: 2.6,
    condition: (c) => !!fresh(c, "young_parent", 16) && c.relationships.some((r) => r.type === "child" && r.alive && ageOf(c, r) >= 17 && ageOf(c, r) <= 22),
    text: (c) => `Your child is graduating. You were ${recall(c, "young_parent")?.age ?? 19} when they were born, and nobody thought you'd manage. You did.`,
    choices: [
      { label: "Make a speech at the party", effect: (c) => { const m = take(c, "young_parent", 16); const k = c.relationships.find((r) => r.type === "child" && r.alive); bond(k, 10); changeStat(c, "happiness", 9, "Watching them graduate"); echo(c, m, "young-parent", "Watched your child graduate, after having them so young.", "Family"); }, resultText: () => "You got through about four lines before your voice went.", tone: "good" },
      { label: "Watch proudly from the back", effect: (c) => { const m = take(c, "young_parent", 16); changeStat(c, "happiness", 6, "Watching them graduate"); echo(c, m, "young-parent", "Watched your child graduate, after having them so young.", "Family"); }, resultText: () => "They found you in the crowd and waved." },
    ],
  },
  // ------------------------------------------------------------------ the body and the mind
  {
    id: "ripple-recovered-sponsor",
    minAge: 22, maxAge: 85, weight: 2.4,
    condition: (c) => !!fresh(c, "recovered", 3),
    text: () => "Someone you met at a meeting years ago is struggling, and they've asked if you'd be their sponsor. You know what that asks of you.",
    choices: [
      { label: "Say yes", effect: (c) => { const m = take(c, "recovered", 3); changeStat(c, "happiness", 5, "Helping someone through it"); c.stress = clamp((c.stress ?? 25) + 3); echo(c, m, "sponsor", "Became a sponsor for someone who was struggling, like you once were.", "Health"); }, resultText: () => "Some nights it was hard. It was always worth it.", tone: "good" },
      { label: "You're not strong enough yet", effect: (c) => { take(c, "recovered", 3); stress(c, 2); }, resultText: () => "You pointed them to someone else, and felt guilty anyway." },
    ],
  },
  {
    id: "ripple-addicted-trigger",
    minAge: 18, maxAge: 85, weight: 2,
    condition: (c) => !!fresh(c, "addicted", 1, 12) && !has(c, "recovered"),
    text: () => "An old friend from the worst of it turns up with an easy grin and an invitation. \"Just one night, like old times.\"",
    choices: [
      { label: "Go along", effect: (c) => { const m = take(c, "addicted", 1, 12); stress(c, 8); changeStat(c, "health", -3, "Old habits"); changeStat(c, "happiness", -3, "Old habits"); echo(c, m, "trigger", "Slipped back into old habits with an old friend.", "Health"); }, resultText: () => "It felt like coming home, and then it felt like losing something.", tone: "danger" },
      { label: "Say no and leave", effect: (c) => { const m = take(c, "addicted", 1, 12); changeStat(c, "happiness", 3, "Holding the line"); echo(c, m, "trigger", "Turned down an old friend rather than slip back.", "Health"); }, resultText: () => "Your hands shook all the way home. You were proud of them anyway.", tone: "good" },
    ],
  },
  {
    id: "ripple-overdose-anniversary",
    minAge: 20, maxAge: 85, weight: 2,
    condition: (c) => !!fresh(c, "overdose", 5) && has(c, "recovered"),
    text: (c) => `It's been ${yrs(c, recall(c, "overdose"))} years since the night you woke up in hospital. You didn't plan to mark it, but you've been awake since dawn thinking about it.`,
    choices: [
      { label: "Call someone who sat with you", effect: (c) => { const m = take(c, "overdose", 5); const r = c.relationships.find((x) => x.alive && (x.type === "mother" || x.type === "father" || x.type === "partner" || x.type === "sibling")); bond(r, 8); changeStat(c, "happiness", 5, "Gratitude"); echo(c, m, "overdose-after", "Thanked the person who sat with you after your overdose.", "Health"); }, resultText: () => "Neither of you said much. You didn't need to." },
      { label: "Spend the day alone", effect: (c) => { take(c, "overdose", 5); changeStat(c, "happiness", 2, "Reflection"); }, resultText: () => "A long walk. A lot of quiet." },
    ],
  },
  // ------------------------------------------------------------------ fame, and the wider world
  {
    id: "ripple-scandal-old",
    minAge: 20, maxAge: 85, weight: 2.4,
    condition: (c) => !!fresh(c, "scandal", 6) && (c.social?.fame ?? 0) >= 15,
    text: () => "Someone has dug up the thing you posted years ago, the one that blew up. It's back, with a new caption, in front of people who weren't online the first time.",
    choices: [
      { label: "Address it directly", effect: (c) => { const m = take(c, "scandal", 6); const s = ensureSocial(c); if (s) s.image = clamp(s.image + (random() < 0.65 ? 4 : -4), -100, 100); echo(c, m, "scandal", "Faced an old scandal when it resurfaced.", "Fame"); stress(c, 4); }, resultText: () => "You said what you'd learned. Most people accepted it." },
      { label: "Say nothing", effect: (c) => { const m = take(c, "scandal", 6); const s = ensureSocial(c); if (s) s.image = clamp(s.image - 5, -100, 100); echo(c, m, "scandal", "An old scandal came back and you said nothing.", "Fame"); }, resultText: () => "It faded again, slower this time." },
    ],
  },
  {
    id: "ripple-deported-letter",
    minAge: 24, maxAge: 85, weight: 1.6,
    condition: (c) => !!fresh(c, "deported", 8),
    text: () => "A letter from the country that deported you years ago says the ban has run out. You could apply to go back, if you still wanted to.",
    choices: [
      { label: "Think about it seriously", effect: (c) => { const m = take(c, "deported", 8); changeStat(c, "happiness", 3, "A door reopening"); c.network = clamp((c.network ?? 0) + 2); echo(c, m, "deported", "The ban from the country that deported you finally ended.", "World"); }, resultText: () => "You kept the letter in a drawer. You take it out sometimes." },
      { label: "That chapter is over", effect: (c) => { take(c, "deported", 8); stress(c, -2); }, resultText: () => "You put it in the bin and felt lighter." },
    ],
  },
  {
    id: "ripple-expunged-fresh",
    minAge: 22, maxAge: 85, weight: 2,
    condition: (c) => !!fresh(c, "expunged", 4),
    text: () => "You catch yourself filling in a form and ticking 'No' to the question about criminal records. A few years ago you couldn't have done that.",
    choices: [
      { label: "Let yourself feel it", effect: (c) => { const m = take(c, "expunged", 4); changeStat(c, "happiness", 6, "A clean slate"); echo(c, m, "expunged-after", "Realised the clean slate was really yours.", "Trouble"); }, resultText: () => "A small box on a form, and it meant the world." },
    ],
  },
];
