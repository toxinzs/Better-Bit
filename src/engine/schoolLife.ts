import type { Character, EventChoice, LifeEvent, Relationship, SchoolLife, TalentKey, WorldState } from "../types";
import { clamp } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { ageOf, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { first, sum } from "./friends";
import { effortLevel, inK12, teacherList } from "./education";
import { eduSystem } from "../data/education";

// The school year as something you steer. Grades alone were a number that happened to you; here you choose how heavy
// your classes are (light / standard / heavy), what you're drawn to (a favourite subject that grows), what you put
// yourself forward for (projects, contests, a mock exam), which teacher takes an interest in you, and where it all
// points (the plan at seventeen, the last year). Those choices feed back into the real machinery: course load moves
// every subject score and your stress, the favourite subject lifts the matching classes, projects and contests build a
// profile that admissions read, and a teacher who believes in you writes the letter that matters. College has its own
// moments: finding your people, finals, a professor's offer, and the money. None of it is romantic or sexual.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const lv = (r: Relationship | undefined, n: number) => { if (r) r.level = clamp(r.level + n); };
const nameOf = (r?: Relationship) => (r ? r.name : "a teacher");
const firstOf = (r?: Relationship) => (r ? first(r) : "your teacher");

export function ensureSchoolLife(c: Character): SchoolLife {
  return (c.schoolLife ??= { load: "standard", awards: 0, profile: 0, beats: [] });
}

export const LOAD_LABEL: Record<SchoolLife["load"], { title: string; blurb: string }> = {
  light: { title: "Light", blurb: "Easier classes, more room for life. Lower scores and a thinner application." },
  standard: { title: "Standard", blurb: "The usual mix. No surprises." },
  heavy: { title: "Heavy", blurb: "Honours and advanced classes. Better marks per effort and a stronger application, but real stress." },
};

export const FOCUS_LABEL: Partial<Record<TalentKey, string>> = {
  academic: "Numbers and logic", artistic: "Art and design", athletic: "Sport and movement", musical: "Music", social: "People and languages", technical: "Science and building things", business: "Money and business", verbal: "Words and stories",
};

// ------------------------------------------------------------------ the context a scene reads

type X = { c: Character; s: SchoolLife; a: number; stage: string; teacher?: Relationship; peer?: Relationship; par?: Relationship; exam: string };

const inCollege = (c: Character) => !!c.inCollege || c.educationStage === "college";

const peerOf = (c: Character) =>
  c.relationships.filter((r) => r.alive && (r.type === "classmate" || r.type === "friend") && Math.abs(ageOf(c, r) - c.age) <= 4).sort((a, b) => b.level - a.level)[0];
const parentOf = (c: Character) => c.relationships.filter((r) => r.alive && (r.type === "mother" || r.type === "father")).sort((a, b) => b.level - a.level)[0];
const parTitle = (r?: Relationship) => (!r ? "your family" : r.type === "mother" ? "Mum" : "Dad");

function ctx(c: Character): X {
  const t = teacherList(c);
  const s = ensureSchoolLife(c);
  const mentor = s.mentor ? t.find((r) => r.id === s.mentor) : undefined;
  return { c, s, a: c.age, stage: c.educationStage, teacher: mentor ?? [...t].sort((a, b) => b.level - a.level)[0], peer: peerOf(c), par: parentOf(c), exam: eduSystem(c.originRegion).exams[0] ?? "the exams" };
}

// ------------------------------------------------------------------ what a choice does

const hap = (x: X, n: number, why: string) => changeStat(x.c, "happiness", n, why);
const stress = (x: X, n: number) => { x.c.stress = clamp((x.c.stress ?? 25) + n); };
const help = (x: X, n: number) => { x.c.helpBonus = Math.max(x.c.helpBonus ?? 0, n); };
const smart = (x: X, n: number) => changeStat(x.c, "smarts", n, "School");
const profile = (x: X, n: number) => { x.s.profile = clamp(x.s.profile + n); };
const mem = (x: X, kind: string, text: string) => { remember(x.c, kind, text, "School", { unique: true }); };
const talent = (x: X, k: TalentKey, n: number) => { if (x.c.talents) x.c.talents[k] = clamp((x.c.talents[k] ?? 50) + n); };
const pTalent = (x: X): number => ((x.c.talents?.[x.s.focus ?? "academic"] ?? 50) + x.c.stats.smarts) / 2;

type O = { label: string; sub?: string; tone?: EventChoice["tone"]; run: (x: X) => string };
type Scene = {
  id: string;
  min: number;
  max: number;
  where: "school" | "college";
  w: (x: X) => number;
  text: (x: X) => string;
  opts: (x: X) => O[];
  cool?: number; // years before it can come back; default once ever
};
const SCENES: Scene[] = [];
const scene = (s: Scene) => SCENES.push(s);
const seen = (s: SchoolLife, id: string) => s.beats.some((b) => b === id || b.startsWith(id + "@"));
const recent = (s: SchoolLife, id: string, yrs: number, age: number) => s.beats.some((b) => b.startsWith(id + "@") && age - Number(b.split("@")[1]) < yrs);
const soonest = (c: Character) => (c.gpa ?? 3);

// ---- primary

scene({ id: "Reading", min: 5, max: 9, where: "school", w: (x) => (x.stage === "elementary" ? 1.1 : 0),
  text: (x) => `It's your turn to read aloud, and the whole class goes quiet. ${firstOf(x.teacher)} holds out the book and waits.`,
  opts: () => [
    { label: "Stand up and read it properly", tone: "good", run: (x) => { x.c.talents && talent(x, "verbal", 3); hap(x, 3, "Reading aloud"); lv(x.teacher, 3); return `Your voice shook on the first line and steadied by the third. When you sat down someone said "that was really good", and for once you believed it.`; } },
    { label: "Mumble it", run: (x) => { stress(x, 2); return `You raced through it in a whisper and sat down with hot ears. Nobody remembered it by lunch, which you were grateful for.`; } },
    { label: "Ask if someone else can go first", run: (x) => { lv(x.teacher, 1); return `${firstOf(x.teacher)} nodded and moved on. You listened carefully to the next reader, and next time it was less scary.`; } },
  ] });

scene({ id: "Homework", min: 6, max: 13, where: "school", cool: 3, w: (x) => (inK12(x.c) ? 1.2 : 0),
  text: (x) => `It's Sunday night and the homework is still in your bag. There's a worksheet, a page of reading, and a project plan due tomorrow.`,
  opts: (x) => [
    { label: "Do it properly", tone: "good", sub: "An evening gone", run: (x2) => { help(x2, 2); x2.c.stress = clamp((x2.c.stress ?? 25) + 2); smart(x2, 1); return `You finished at eight, tired and a bit proud. The teacher wrote "thoughtful" in the margin, which is a better thing to have than a sticker.`; } },
    { label: "Rush it", run: (x2) => { help(x2, 0); return `It was done in twenty minutes and looked like it. A B-minus, which is no one's idea of a disaster.`; } },
    { label: `Ask ${parTitle(x.par)} for help`, run: (x2) => { help(x2, 1); if (x2.par) x2.par.level = clamp(x2.par.level + 3); return `${parTitle(x2.par)} sat next to you at the kitchen table and mostly asked questions. It took twice as long and you understood it properly.`; } },
    { label: "Copy a friend's", sub: "Risky", run: (x2) => { x2.c.conduct = clamp((x2.c.conduct ?? 80) - 6); if (random() < 0.4) { help(x2, -2); return `Two identical answers, two identical wrong spellings. The teacher kept you behind for a very quiet chat.`; } return `It worked, and you felt strange about it for the rest of the week.`; } },
  ] });

scene({ id: "Praise", min: 6, max: 16, where: "school", cool: 3, w: (x) => (inK12(x.c) && soonest(x.c) >= 3.5 ? 1.2 : 0),
  text: (x) => `${firstOf(x.teacher)} has pinned your piece of work to the wall, at the front, where everyone coming in can see it.`,
  opts: () => [
    { label: "Quietly enjoy it", tone: "good", run: (x) => { hap(x, 4, "Being noticed"); lv(x.teacher, 3); return `You walked past it four times that day, pretending you were going somewhere else.`; } },
    { label: "Make sure everyone saw", run: (x) => { x.c.popularity = clamp((x.c.popularity ?? 50) - 2); hap(x, 2, "Showing off"); return `You pointed it out to six people. By the fourth, you could feel it wearing thin.`; } },
    { label: "Ask them to take it down", run: (x) => { stress(x, 2); return `${firstOf(x.teacher)} smiled and left it up. By Friday you'd stopped minding.`; } },
  ] });

// ---- the load and the favourite subject

scene({ id: "Load", min: 11, max: 17, where: "school", cool: 3, w: (x) => (!inK12(x.c) ? 0 : !seen(x.s, "Load") && x.a >= 12 ? 4.5 : !seen(x.s, "Load") ? 2.2 : 0.5),
  text: (x) => `It's time to choose your classes for next year. ${x.a >= 14 ? `The advanced options are open, and the guidance sheet says they "look very good" to universities.` : `You can take the standard mix, go for the extra challenge, or ease off a bit.`}`,
  opts: () => [
    { label: "A heavy load", sub: "Advanced classes. Real stress.", tone: "good", run: (x) => { x.s.load = "heavy"; x.s.loadAge = x.a; stress(x, 5); hap(x, -2, "A heavy timetable"); return `The timetable has no gaps in it. You'll be good at this, and tired, and a little bit proud of both.`; } },
    { label: "The standard mix", run: (x) => { x.s.load = "standard"; x.s.loadAge = x.a; return `A normal year, with a normal amount of free time.`; } },
    { label: "Keep it light", sub: "More time for life", run: (x) => { x.s.load = "light"; x.s.loadAge = x.a; hap(x, 3, "Easier classes"); stress(x, -3); return `You took the easier options and kept your evenings. It'll show in the marks. It'll also show in how you feel.`; } },
  ] });

scene({ id: "Focus", min: 11, max: 15, where: "school", w: (x) => (inK12(x.c) && !x.s.focus ? 3.5 : 0),
  text: () => `A subject has started pulling at you. It's the one you stay late for, the one you look up on your own. What is it?`,
  opts: (x) => {
    const t = x.c.talents ?? ({} as Record<TalentKey, number>);
    const keys = (Object.keys(FOCUS_LABEL) as TalentKey[]).sort((a, b) => (t[b] ?? 50) - (t[a] ?? 50));
    const rest = keys.slice(2).sort(() => random() - 0.5).slice(0, 2);
    return [...keys.slice(0, 2), ...rest].map((k) => ({
      label: FOCUS_LABEL[k] ?? k, sub: (t[k] ?? 50) >= 65 ? "Comes naturally" : undefined, tone: (t[k] ?? 50) >= 65 ? ("good" as const) : undefined,
      run: (x2: X) => { x2.s.focus = k; talent(x2, k, 6); hap(x2, 3, "Finding your thing"); mem(x2, "school_focus", `You found what you cared about at school: ${(FOCUS_LABEL[k] ?? k).toLowerCase()}.`); return `It wasn't a decision so much as a direction. From then on, the classes that matched were the ones you never skipped.`; },
    }));
  } });

// ---- projects, contests, exams

scene({ id: "Project", min: 11, max: 16, where: "school", cool: 2, w: (x) => (inK12(x.c) ? 2 : 0),
  text: (x) => `There's a school-wide ${x.s.focus === "artistic" ? "art show" : x.s.focus === "verbal" ? "writing prize" : x.s.focus === "musical" ? "showcase evening" : "science fair"} in six weeks. ${firstOf(x.teacher)} has suggested you enter.`,
  opts: () => [
    { label: "Go all in", sub: "Real effort, real stress", tone: "good", run: (x) => { stress(x, 5); smart(x, 1); const win = random() < 0.15 + pTalent(x) / 180; if (win) { x.s.awards += 1; profile(x, 7); hap(x, 7, "Winning"); mem(x, "school_won", "You won a school prize for a project you poured yourself into.");  return `Six weeks of evenings, and then your name read out in the hall. It's a small trophy and a very large feeling. The judges wrote that it showed "real originality".`; } profile(x, 3); hap(x, 2, "Doing your best"); return `You didn't win, but the judges stopped at your table for a long time, and one asked if you'd thought about studying it. You had.`; } },
    { label: "Do a decent job", run: (x) => { profile(x, 1); return `It was fine. It sat on a table with forty others and got a polite look. Somebody's got to be fine.`; } },
    { label: "Skip it", run: (x) => { stress(x, -2); return `You spent the six weeks doing other things. You'll never know how it would have gone, which is a small, specific kind of weight.`; } },
  ] });

scene({ id: "Contest", min: 14, max: 17, where: "school", cool: 2, w: (x) => (inK12(x.c) ? (pTalent(x) >= 58 ? 1.3 : 0.4) : 0),
  text: (x) => `A regional ${x.s.focus === "verbal" ? "debating" : x.s.focus === "technical" || x.s.focus === "academic" ? "olympiad" : x.s.focus === "business" ? "enterprise challenge" : "competition"} is looking for a school team. There are three places and a lot of keen people.`,
  opts: () => [
    { label: "Train properly and try out", tone: "good", run: (x) => { stress(x, 4); const made = random() < 0.35 + pTalent(x) / 160; if (!made) { profile(x, 1); return `You missed the cut by a place. The coach wrote, "next year", and underlined it twice.`; } const win = random() < 0.2 + pTalent(x) / 220; profile(x, win ? 9 : 4); if (win) { x.s.awards += 1; hap(x, 7, "Winning"); mem(x, "school_regional", "Your school team won a regional contest."); return `You went three rounds deeper than anyone had expected, and came home with a medal and a school email in your honour.`; } hap(x, 3, "Competing"); return `You didn't win, but you were in the room, and you learned what the standard looks like. That's most of what you needed.`; } },
    { label: "Wing it", run: (x) => { const made = random() < 0.2 + pTalent(x) / 260; profile(x, made ? 2 : 0); return made ? `Somehow you got in on talent and nerve, and lost in round one. It was fun anyway.` : `It was clear within ten minutes who'd done the work and who hadn't.`; } },
    { label: "Let someone else have the place", run: (x) => { stress(x, -1); return `You told yourself it was generosity. Mostly it was a quiet evening.`; } },
  ] });

scene({ id: "Mock", min: 15, max: 17, where: "school", cool: 1, w: (x) => (inK12(x.c) ? 3 : 0),
  text: (x) => `The ${x.exam} mock results are on the board. ${effortLevel(x.c) >= 60 ? "It's not as bad as you'd feared." : "You find your name quickly, and then wish you hadn't."} The real thing is not far off.`,
  opts: () => [
    { label: "Make a proper revision plan", tone: "good", run: (x) => { help(x, 3); stress(x, 4); smart(x, 1); x.s.mock = Math.round(effortLevel(x.c)); return `A colour-coded timetable on the bedroom wall, and an agreement with yourself about weekends. It'll hurt. It'll also help.`; } },
    { label: "Cram close to the date", run: (x) => { help(x, 1); stress(x, 7); return `You left it until the last fortnight and ran on tea and panic. It will probably be fine. Probably.`; } },
    { label: "Shrug it off", run: (x) => { hap(x, 2, "Not worrying"); help(x, 0); return `You told yourself the mocks don't count. Technically that's true.`; } },
  ] });

// ---- teachers

scene({ id: "Mentor", min: 9, max: 17, where: "school", w: (x) => (inK12(x.c) && !x.s.mentor && x.teacher && x.teacher.level >= 45 ? 1.6 : 0),
  text: (x) => `${nameOf(x.teacher)} asks you to stay behind after class. "I've noticed you. I think you could do more than you're letting yourself, and I'd like to help, if you'll have me."`,
  opts: () => [
    { label: "Say yes", tone: "good", run: (x) => { if (x.teacher) { x.s.mentor = x.teacher.id; lv(x.teacher, 12); } help(x, 3); hap(x, 5, "Someone believing in you"); mem(x, "school_mentor", `${nameOf(x.teacher)} took an interest in you, and it made a difference.`); return `It was a quiet arrangement: a book recommended, a hard question handed back, a standing slot after school. By summer you were standing differently.`; } },
    { label: "Thank them, but keep your distance", run: (x) => { lv(x.teacher, 2); return `${firstOf(x.teacher)} said the door was open. You didn't use it, but it was good to know it was there.`; } },
  ] });

scene({ id: "BadTeacher", min: 7, max: 17, where: "school", cool: 3, w: (x) => (inK12(x.c) ? 1 : 0),
  text: () => `One teacher is plainly not good at the job: unfair marking, a sarcastic edge, a class that dreads the bell. Your grade in it is slipping.`,
  opts: (x) => [
    { label: `Tell ${parTitle(x.par)}`, run: (x2) => { if (x2.par) x2.par.level = clamp(x2.par.level + 2); help(x2, 2); return `${parTitle(x2.par)} wrote an email that was very polite and very firm. Nothing dramatic, but the marking got fairer.`; } },
    { label: "Ask to change class", run: (x2) => { help(x2, 1); stress(x2, -2); return `The office said it might be possible. It was, in the end, after four weeks and a very awkward conversation.`; } },
    { label: "Work harder to out-grade them", tone: "good", run: (x2) => { stress(x2, 4); smart(x2, 1); help(x2, 2); return `You decided they weren't going to decide how you finished. You did your best work of the year in that class, out of spite, and it counted.`; } },
    { label: "Switch off", run: (x2) => { help(x2, -2); x2.c.conduct = clamp((x2.c.conduct ?? 80) - 3); return `You stopped trying in that room. It was easier, and it cost you.`; } },
  ] });

scene({ id: "Tutor", min: 9, max: 17, where: "school", cool: 3, w: (x) => (inK12(x.c) && soonest(x.c) < 2.5 ? 1.8 : 0),
  text: (x) => `Your grades have been slipping. ${firstOf(x.teacher)} mentions that the school runs a free tutoring session on Thursdays, if you want it.`,
  opts: () => [
    { label: "Go every week", tone: "good", run: (x) => { help(x, 3); smart(x, 1); return `It was a small room with a kettle and an older student who explained things in a way that made sense. Within a term, you could see the difference.`; } },
    { label: "Go once and see", run: (x) => { help(x, 1); return `It helped a bit. You'd have to go back to make it count, and you didn't.`; } },
    { label: "Say you'll manage", run: (x) => { stress(x, 2); return `You said it with more confidence than you felt. The grade didn't care.`; } },
  ] });

scene({ id: "Buddy", min: 12, max: 17, where: "school", cool: 3, w: (x) => (inK12(x.c) && x.peer ? 1 : 0),
  text: (x) => `${x.peer ? first(x.peer) : "A classmate"} asks if you want to revise together before the next big test. They're a bit behind, and also a bit funnier than the textbook.`,
  opts: () => [
    { label: "Yes, and teach them what you know", tone: "good", run: (x) => { lv(x.peer, 8); help(x, 2); smart(x, 1); return `Explaining it to someone else turned out to be the best revision you'd ever done. You both passed, and one of you did it with more jokes.`; } },
    { label: "Say you work better alone", run: (x) => { lv(x.peer, -2); return `They said fine, and you meant it kindly. It came out the other way.`; } },
  ] });

// ---- where it's all heading

scene({ id: "Plan", min: 15, max: 17, where: "school", w: (x) => (inK12(x.c) && !x.c.track ? (x.a >= 16 ? 6 : 4.5) : 0),
  text: (x) => `Everyone seems to know what they're doing next. Your ${x.exam} results are only months away, and the application deadlines are closing in. Where is this all pointing?`,
  opts: (x) => [
    { label: "University", sub: x.c.stats.smarts >= 60 ? "You've got the marks for it" : undefined, tone: x.c.stats.smarts >= 60 ? ("good" as const) : undefined, run: (x2) => { x2.c.track = "college"; help(x2, 2); return `You started reading prospectuses at night and pretending to hate it.`; } },
    { label: "A trade or apprenticeship", run: (x2) => { x2.c.track = "trade"; help(x2, 1); return `It's a proper plan, with real money in it, and no one at the dinner table could argue with it for long.`; } },
    { label: "Something creative", run: (x2) => { x2.c.track = "arts"; hap(x2, 3, "Choosing your path"); return `You said the word "portfolio" out loud, and it felt like it belonged to you.`; } },
    { label: "Straight into work", run: (x2) => { x2.c.track = "work"; return `You want a paycheque and a door of your own. It's a reason as good as any.`; } },
  ] });

scene({ id: "Senior", min: 17, max: 18, where: "school", w: (x) => (inK12(x.c) ? 4.5 : 0),
  text: () => `It's your last year at school. Everyone says it's both the most important and the least important year of your life.`,
  opts: () => [
    { label: "All in", sub: "Give it everything", tone: "good", run: (x) => { help(x, 4); stress(x, 6); hap(x, -2, "Last-year pressure"); smart(x, 1); return `You gave up half your weekends and most of your excuses. It was the hardest year you'd had.`; } },
    { label: "Work hard, keep a life", run: (x) => { help(x, 2); stress(x, 2); return `A steady last year, with a few too many late nights and just enough sleep.`; } },
    { label: "Coast", sub: "Senioritis", run: (x) => { help(x, -2); hap(x, 5, "A relaxed last year"); x.c.conduct = clamp((x.c.conduct ?? 80) - 3); return `It was the best social year you'd ever had, and a couple of teachers made a point of mentioning it in their comments.`; } },
  ] });

scene({ id: "Burnout", min: 12, max: 40, where: "school", cool: 3, w: (x) => ((inK12(x.c) && ((x.s.load === "heavy" && (x.c.stress ?? 25) >= 65) || (x.c.stress ?? 25) >= 82)) || (inCollege(x.c) && (x.c.stress ?? 25) >= 85) ? 5 : 0),
  text: () => `You've been running on empty for weeks. Sleep isn't helping, and you can't remember what you used to enjoy. Something has to give.`,
  opts: () => [
    { label: "Ease off and ask for help", tone: "good", run: (x) => { stress(x, -18); hap(x, 5, "Taking a break"); help(x, 0); if (x.s.load === "heavy") x.s.load = "standard"; return `You told a teacher, and then your family. Nobody said you'd failed. The load came down a notch, and so did the knot in your chest.`; } },
    { label: "Push on", run: (x) => { stress(x, 6); changeStat(x.c, "health", -4, "Burning out"); hap(x, -5, "Burning out"); return `You made it to the end of term, and it cost you. You won't do it that way again.`; } },
    { label: "Throw yourself into something else", run: (x) => { stress(x, -6); hap(x, 2, "A change of pace"); return `A weekend of nothing but walking and bad television helped more than it should have.`; } },
  ] });

// ---- college

scene({ id: "Orient", min: 17, max: 21, where: "college", w: (x) => (inCollege(x.c) && (x.c.higher?.done ?? 0) === 0 ? 6 : 0),
  text: () => `It's the first week at university. A thousand people your age, a campus you can't navigate, and a stack of things to join.`,
  opts: () => [
    { label: "Say yes to everything", run: (x) => { x.c.popularity = clamp((x.c.popularity ?? 50) + 4); stress(x, 4); hap(x, 5, "A big first week"); profile(x, 2); return `Six society sign-ups and a very confusing group chat. By week three you'd dropped half of them, and kept three friends.`; } },
    { label: "Find a few people", tone: "good", run: (x) => { hap(x, 4, "Finding your people"); return `You went to two things, talked to someone at each, and by October had a place to sit in the canteen.`; } },
    { label: "Keep your head down", run: (x) => { help(x, 2); stress(x, 3); hap(x, -2, "Missing out"); return `You were first in the library every morning, and a bit lonely for the whole of term one.`; } },
  ] });

scene({ id: "Finals", min: 18, max: 40, where: "college", cool: 1, w: (x) => (inCollege(x.c) ? 1.5 : 0),
  text: () => `Finals are two weeks away and you have one folder, two textbooks, and a terrifying number of things you haven't read.`,
  opts: () => [
    { label: "A proper plan, a bit every day", tone: "good", run: (x) => { help(x, 3); stress(x, 3); return `Boring, steady, and by far the least dramatic fortnight of your degree. It worked.`; } },
    { label: "A study group", run: (x) => { help(x, 2); hap(x, 2, "Studying together"); return `Four of you in a seminar room with a bag of biscuits. Someone's notes carried the whole group.`; } },
    { label: "An all-nighter", run: (x) => { help(x, 1); stress(x, 8); changeStat(x.c, "health", -3, "Not sleeping"); return `You made it through on coffee and spite. You remember the first exam as an out-of-body experience.`; } },
  ] });

scene({ id: "Prof", min: 19, max: 40, where: "college", w: (x) => (inCollege(x.c) && (x.c.higher?.gpa ?? x.c.gpa ?? 3) >= 3.3 && !seen(x.s, "Prof") ? 2 : 0),
  text: () => `A professor stops you after the seminar. "I've been impressed. I'm looking for a research assistant, and I'd like it to be you. It's not much money. It is a real foot in the door."`,
  opts: () => [
    { label: "Take it", tone: "good", run: (x) => { x.c.network = clamp((x.c.network ?? 0) + 8); x.c.internships = (x.c.internships ?? 0) + 1; stress(x, 3); smart(x, 1); mem(x, "school_ra", "A professor picked you as a research assistant."); return `Eight hours a week in a lab or an archive, and your name on a footnote. Not glamorous, and exactly the kind of thing that gets a second look later.`; } },
    { label: "Say you can't spare the time", run: (x) => { stress(x, -1); return `They nodded and said maybe next year. Maybe was exactly the right word.`; } },
  ] });

scene({ id: "Money", min: 18, max: 40, where: "college", cool: 2, w: (x) => (inCollege(x.c) && x.c.money < sum(x.c, 800) ? 1.7 : 0),
  text: () => `Money is the thing you think about between lectures. The balance is thin, and the next bill isn't.`,
  opts: () => [
    { label: "Take shifts", sub: "Cash now, grades later", run: (x) => { x.c.money += sum(x.c, 2200); help(x, -1); stress(x, 3); return `Evenings behind a counter and weekends on a rota. The bank balance recovered. The reading list did not.`; } },
    { label: "Cut back hard", tone: "good", run: (x) => { x.c.money += sum(x.c, 700); hap(x, -2, "Going without"); return `Own-brand everything, a lot of rice, and a new respect for the free events on campus.`; } },
    { label: "Ask the hardship fund", run: (x) => { const ok = random() < 0.55; if (ok) { x.c.money += sum(x.c, 1200); return `A form, an interview, and a one-off grant of ${money(sum(x.c, 1200))}. It wasn't charity so much as a safety net.`; } return `They said you were close, and to apply again next term.`; } },
  ] });

// ------------------------------------------------------------------ registering

for (const s of SCENES) {
  registerDecision("sl" + s.id, (c, _w, d) => {
    const x = ctx(c);
    const result = { text: "" };
    const choices: EventChoice[] = s.opts(x).map((o) => ({
      label: o.label,
      sublabel: o.sub,
      tone: o.tone,
      effect: (cc: Character) => {
        finishDecision(cc, d.id);
        const x2 = ctx(cc);
        const t = o.run(x2);
        if (t) result.text = t;
        x2.s.beats.push(`${s.id}@${cc.age}`);
        if (x2.s.beats.length > 80) x2.s.beats.shift();
      },
      resultText: () => result.text,
    }));
    return { id: uid("sl" + s.id.toLowerCase()), minAge: 0, maxAge: 999, logText: () => "", text: () => s.text(x), choices } as LifeEvent;
  });
}

// ------------------------------------------------------------------ the yearly step

/** What the school year did to the person who chose it: course load and your favourite subject. */
export function schoolLifeYear(c: Character, _w: WorldState): void {
  if (!(inK12(c) || inCollege(c)) || c.age < 5 || c.inJail) return;
  const s = ensureSchoolLife(c);
  if (inK12(c)) {
    if (s.load === "heavy") { c.stress = clamp((c.stress ?? 25) + 3); if (c.age >= 11) changeStat(c, "smarts", 1, "Hard classes"); }
    else if (s.load === "light") c.stress = clamp((c.stress ?? 25) - 2);
    if (s.focus && c.talents) c.talents[s.focus] = clamp((c.talents[s.focus] ?? 50) + 1);
  }
  // no more than one at a time, and not in the same year the childhood scenes already took
  const q = c.decisions ?? [];
  if (s.qAge === c.age || q.some((d) => d.kind.startsWith("sl"))) return;
  const x = ctx(c);
  const scope = inCollege(c) ? "college" : "school";
  const list: { s: Scene; w: number }[] = [];
  for (const sc of SCENES) {
    if (sc.where !== scope && !(sc.id === "Burnout")) continue;
    if (c.age < sc.min || c.age > sc.max) continue;
    if (seen(s, sc.id) && !(sc.cool && !recent(s, sc.id, sc.cool, c.age))) continue;
    const w = sc.w(x);
    if (w > 0) list.push({ s: sc, w });
  }
  if (!list.length) return;
  const strong = list.filter((o) => o.w >= 5);
  const dueList = list.filter((o) => o.w >= 4);
  const pool = strong.length ? strong : dueList.length ? dueList : list;
  // an ordinary year of school gives way to a childhood scene that's already queued; a set-age moment never does
  // a moment that's due (weight 4+) usually lands, but not the first year it could: it spreads over two or three years, so a quiet year can still happen between the set-age ones
  const due = list.some((o) => o.w >= 4);
  if (!strong.length && !due && (c.youth?.qAge === c.age || random() > 0.55)) return;
  const total = pool.reduce((t, o) => t + o.w, 0);
  let r = random() * total, chosen = pool[0];
  for (const o of pool) { r -= o.w; if (r <= 0) { chosen = o; break; } }
  if (!strong.length && chosen.w >= 4 && random() > (c.age < chosen.s.min + (chosen.s.id === "Load" ? 2 : 1) ? 0.45 : 0.85)) return;
  queueDecision(c, { kind: "sl" + chosen.s.id });
  s.qAge = c.age;
}

export function setCourseLoad(c: Character, load: SchoolLife["load"]): void {
  const s = ensureSchoolLife(c);
  if (!inK12(c) || c.age < 11) { c.yearLog.push("Classes aren't something you choose yet."); return; }
  if (s.load === load) return;
  s.load = load;
  s.loadAge = c.age;
  c.yearLog.push(load === "heavy" ? "You took on a heavier load of classes." : load === "light" ? "You eased your classes down to a lighter load." : "You went back to a standard timetable.");
}

export const SCHOOL_KINDS_SL = SCENES.map((s) => "sl" + s.id);
