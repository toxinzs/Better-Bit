import type { Character, EventChoice, LifeEvent, Relationship, WorldState, Youth } from "../types";
import { clamp, randomInt } from "./util";
import { random } from "./rng";
import { changeStat } from "./stats";
import { ageOf, uid } from "./people";
import { registerDecision, finishDecision, queueDecision } from "./decisionQueue";
import { remember } from "./memory";
import { first, sum } from "./friends";
import { use as useSubstance, quit as quitSubstance, addictionOf, isHooked } from "./addiction";
import { traitMod } from "./character";
import { tragicFight } from "./murder";

// Growing up, from the inside. Between three and seventeen you are not a stat block that school happens to: you are a
// child who tells the truth or doesn't, shares or grabs, goes along or stands up, and whose parents either trust you
// or learn not to. Three things move underneath: how far you push (rebel), how much you look out for people (kind), and
// how far your parents trust you (trust), plus the things you're hiding from them (secrets). The scenes (yl*) are the
// moments a childhood hands you, and each one is gated by age so that the serious things only arrive when a person is
// old enough to meet them: sharing and fibs at four, dares at eight, a stranger online at eleven, a vape or a shop-lift
// at thirteen, a party with drink at fifteen, a car at sixteen. What you pick leaves a mark that later scenes read:
// a secret can be found, a good deed becomes a reference, the person you were by seventeen shapes who you are at 18.
// At most one a year. Nothing here is romantic or sexual, and nothing instructs: it's the choice and what follows.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const lv = (r: Relationship | undefined, n: number) => { if (r) r.level = clamp(r.level + n); };
const he = (r?: Relationship) => (!r ? "they" : r.gender === "male" ? "he" : r.gender === "female" ? "she" : "they");
const him = (r?: Relationship) => (!r ? "them" : r.gender === "male" ? "him" : r.gender === "female" ? "her" : "them");
const his = (r?: Relationship) => (!r ? "their" : r.gender === "male" ? "his" : r.gender === "female" ? "her" : "their");

// ------------------------------------------------------------------ who you are so far

export function ensureYouth(c: Character): Youth {
  return (c.youth ??= { rebel: 28, kind: 50, trust: 72, secrets: [], beats: [] });
}

export const rebelWord = (n: number): string => (n >= 75 ? "Wild" : n >= 55 ? "Pushing it" : n >= 38 ? "Testing the edges" : n >= 22 ? "Mostly by the book" : "A rule-follower");
export const kindWord = (n: number): string => (n >= 75 ? "Looks after everyone" : n >= 58 ? "Kind" : n >= 42 ? "Fair" : n >= 28 ? "Looks after yourself" : "Hard on people");
export const trustWord = (n: number): string => (n >= 80 ? "They trust you completely" : n >= 62 ? "They trust you" : n >= 44 ? "They keep half an eye on you" : n >= 26 ? "They check up on you" : "They don't believe you");

export function youthLabel(y: Youth): string {
  if (y.rebel >= 62 && y.kind < 46) return "the troublemaker";
  if (y.rebel >= 62) return "the rebel with a heart";
  if (y.rebel < 36 && y.kind >= 58) return "the good kid";
  if (y.rebel < 36) return "the quiet one";
  if (y.kind >= 60) return "the one who looked after people";
  return "an ordinary kid, mostly";
}

// ------------------------------------------------------------------ the people in a scene

type X = { c: Character; y: Youth; a: number; peer?: Relationship; par?: Relationship; sib?: Relationship; next?: LifeEvent };

const parentsOf = (c: Character) => c.relationships.filter((r) => r.alive && (r.type === "mother" || r.type === "father"));
const closerParent = (c: Character) => [...parentsOf(c)].sort((a, b) => b.level - a.level)[0];
const peerOf = (c: Character): Relationship | undefined =>
  c.relationships
    .filter((r) => r.alive && (r.type === "friend" || r.type === "classmate") && Math.abs(ageOf(c, r) - c.age) <= 3)
    .sort((a, b) => b.level - a.level)[0];
const sibOf = (c: Character): Relationship | undefined => c.relationships.find((r) => r.alive && r.type === "sibling" && Math.abs(ageOf(c, r) - c.age) <= 10);
const parWord = (x: X) => (x.par ? (x.par.type === "mother" ? "your mother" : "your father") : "your family");
const parTitle = (x: X) => (x.par ? (x.par.type === "mother" ? "Mum" : "Dad") : "them");
const peerName = (x: X) => (x.peer ? first(x.peer) : "a kid from school");
const sibName = (x: X) => (x.sib ? first(x.sib) : "your brother");

const upbringing = (c: Character) => c.upbringing ?? "nurturing";

// ------------------------------------------------------------------ what a choice does

const hap = (x: X, n: number, why: string) => changeStat(x.c, "happiness", n, why);
const stress = (x: X, n: number) => { x.c.stress = clamp((x.c.stress ?? 25) + n); };
const pop = (x: X, n: number) => { x.c.popularity = clamp((x.c.popularity ?? 50) + n); };
const conduct = (x: X, n: number) => { x.c.conduct = clamp((x.c.conduct ?? 80) + n); };
const trust = (x: X, n: number) => { x.y.trust = clamp(x.y.trust + n); };
const rebelUp = (x: X, n: number) => { x.y.rebel = clamp(x.y.rebel + n); conduct(x, -n * 1.3); };
const kindUp = (x: X, n: number) => { x.y.kind = clamp(x.y.kind + n); if (n > 0) { x.y.good = (x.y.good ?? 0) + 1; conduct(x, n * 0.7); } };
const hide = (x: X, key: string, sev: 1 | 2 | 3, text: string) => { if (!x.y.secrets.some((s) => s.key === key)) x.y.secrets.push({ key, age: x.a, sev, text }); };
const mem = (x: X, kind: string, text: string, cat: "Trouble" | "Family" | "School" | "Love" | "Health" = "Trouble") => { remember(x.c, kind, text, cat, { unique: true }); };
/** Parents react to a thing they've learned. Strict homes ground you for longer; nurturing ones sit you down. */
function punish(x: X, sev: 1 | 2 | 3, ownedUp: boolean): string {
  const up = upbringing(x.c);
  const y = x.y;
  const hard = up === "strict" ? 1 : up === "nurturing" ? -1 : up === "neglectful" ? -2 : 0;
  const yrs = Math.max(0, Math.min(2, Math.round((sev - 1) * 0.8 + hard * 0.6 + (ownedUp ? -1 : 0.4))));
  trust(x, ownedUp ? -sev * 3 : -sev * 7);
  lv(x.par, ownedUp ? -sev * 1.5 : -sev * 3.5);
  if (yrs > 0) { y.grounded = Math.max(y.grounded ?? 0, yrs); hap(x, -3, "Being grounded"); return yrs >= 2 ? ` You're grounded for a long time.` : ` You're grounded.`; }
  return up === "neglectful" ? " Nobody really followed it up, which was its own kind of message." : " There was a long talk, and no grounding.";
}

// ------------------------------------------------------------------ the scenes

type O = { label: string; sub?: string; tone?: EventChoice["tone"]; off?: string | false; run: (x: X) => string };
type Scene = {
  id: string;
  min: number;
  max: number;
  w: (x: X) => number;
  text: (x: X) => string;
  opts: (x: X) => O[];
  out?: boolean; // you have to be allowed out for it
  strong?: boolean; // it jumps the queue
  cool?: number; // years before it can come again; default never
};
const SCENES: Scene[] = [];
const scene = (s: Scene) => SCENES.push(s);
const done = (y: Youth, id: string) => y.beats.some((b) => b === id || b.startsWith(id + "@"));
const recent = (y: Youth, id: string, yrs: number, age: number) => y.beats.some((b) => b.startsWith(id + "@") && age - Number(b.split("@")[1]) < yrs);
const never = (x: X, id: string) => !done(x.y, id);
const clique = (x: X) => x.c.clique;
const inSchool = (x: X) => x.a >= 5;

// ---- little (3-5)

scene({ id: "Share", min: 3, max: 5, w: () => 1.2,
  text: (x) => `At nursery there is one red truck, and ${peerName(x)} has it. You want it more than you have ever wanted anything.`,
  opts: () => [
    { label: "Grab it", run: (x) => { rebelUp(x, 2); lv(x.peer, -4); hap(x, 2, "Getting the truck"); return `You got the truck for nearly a minute. Then a teacher got you, and ${peerName(x)} cried loud enough for the whole room, and it stopped being the best truck.`; } },
    { label: "Ask for a turn", tone: "good", run: (x) => { kindUp(x, 3); lv(x.peer, 5); return `${peerName(x)} looked at you for a long time, and then held it out. You took turns. It was, by some distance, the best truck.`; } },
    { label: "Find another toy", run: (x) => { stress(x, -1); return `You found a bucket and decided it was a hat. It worked, mostly.`; } },
  ] });

scene({ id: "Fib", min: 4, max: 7, w: () => 1.3,
  text: (x) => `The good mug is in pieces on the kitchen floor, and ${parWord(x)} is standing in the doorway. "Who did this?"`,
  opts: (x) => [
    { label: "Say it was you", tone: "good", run: (x2) => { kindUp(x2, 3); trust(x2, 5); lv(x2.par, 3); return `Your lip wobbled. ${parTitle(x2)} sat down on the floor with you among the pieces and said that mugs were less important than telling the truth, and that you'd just done the hard part.`; } },
    ...(x.sib ? [{ label: `Blame ${sibName(x)}`, run: (x2: X) => { rebelUp(x2, 3); lv(x2.sib, -8); hide(x2, "fibsib", 1, `blamed ${sibName(x2)} for the mug`); return `${sibName(x2)} got told off, and looked at you across the table in a way that said exactly what ${he(x2.sib)} thought of you.`; } }] : [{ label: "Blame the dog", run: (x2: X) => { rebelUp(x2, 2); hide(x2, "fibdog", 1, "blamed the dog for the mug"); return `The dog took the blame and a sausage as compensation, which seemed unfair on everyone.`; } }]),
    { label: "Say you don't know", run: (x2) => { rebelUp(x2, 1); trust(x2, -2); return `Nobody believed you, and nobody pushed it. You spent the afternoon with a stone in your stomach.`; } },
  ] });

scene({ id: "Dark", min: 3, max: 6, w: () => 0.9,
  text: () => `There is something in the corner of your room. It is a coat on a chair, in daylight. At night it is something else.`,
  opts: (x) => [
    { label: "Call for a parent", tone: "good", run: (x2) => { lv(x2.par, 4); trust(x2, 1); return `${parTitle(x2)} came, turned the light on, and put the coat in the hall without making a thing of it. You slept.`; } },
    { label: "Pull the covers over your head and wait it out", run: (x2) => { stress(x2, 2); x2.c.stats.smarts = clamp(x2.c.stats.smarts + 0); return `It took hours. By morning you were fairly sure you'd won something.`; } },
    { label: "Sneak into their bed", run: (x2) => { lv(x2.par, 2); return `A foot found your face at about three. You slept better than anyone.`; } },
  ] });

scene({ id: "Lost", min: 4, max: 8, w: () => 0.9,
  text: () => `The shop is enormous, and the legs around you are the wrong legs. You've lost your parent.`,
  opts: () => [
    { label: "Stay exactly where you are and shout", tone: "good", run: (x) => { kindUp(x, 1); lv(x.par, 3); return `A woman in a uniform crouched down and asked your name. Four minutes later ${parWord(x)} came round the corner at a run, and held you hard enough to hurt.`; } },
    { label: "Go looking", run: (x) => { stress(x, 3); lv(x.par, 2); return `You walked three aisles the wrong way and found the toys. Someone found you there, which was lucky. You were told, with great force, never to do that.`; } },
    { label: "Ask the nearest adult", tone: "good", run: (x) => { lv(x.par, 3); return `You picked a grandmother with a trolley, mostly because of her cardigan. Good call: she walked you to the desk and gave you a mint.`; } },
  ] });

// ---- kid (6-9)

scene({ id: "Candy", min: 6, max: 10, w: (x) => (inSchool(x) ? 1.2 : 0),
  text: (x) => `The corner shop has sweets at exactly your height, and ${peerName(x)} is looking at the counter. Nobody is looking at you.`,
  opts: () => [
    { label: "Take one", run: (x) => { rebelUp(x, 4); hide(x, "candy", 1, "took sweets from the corner shop"); hap(x, 2, "A sweet"); return `It tasted of a lot less than you'd hoped, and of rather more guilt. You ate it in four seconds and spent the afternoon sure someone knew.`; } },
    { label: "Put it back", tone: "good", run: (x) => { kindUp(x, 2); trust(x, 1); return `You put it back, slowly, as if it might go off. ${peerName(x)} did the same. Neither of you said anything.`; } },
    { label: "Tell your friend not to", tone: "good", run: (x) => { kindUp(x, 3); lv(x.peer, -2); return `${peerName(x)} said you were being a baby, and put the sweet back anyway, and was a bit off with you until Thursday.`; } },
  ] });

scene({ id: "Dare", min: 7, max: 11, w: (x) => (inSchool(x) ? 1.3 : 0), cool: 3, out: true,
  text: (x) => `${peerName(x)} points at the top of the old climbing frame, the one with the sign. "Bet you can't."`,
  opts: (x) => [
    { label: "Do it", sub: "A real chance of a fall", run: (x2) => { rebelUp(x2, 3); pop(x2, 3); if (random() < 0.28) { x2.c.stats.health = clamp(x2.c.stats.health - 6); hide(x2, "fall", 1, "fell off the climbing frame"); return `You got to the top, you looked down, you waved. Then your foot went. A broken wrist and a lot of explaining.`; } return `You got to the top. The whole playground looked up. It was the best twelve seconds of the year, and you got down shaking.`; } },
    { label: "Say no", run: (x2) => { pop(x2, -2); kindUp(x2, 1); return `${peerName(x2)} said "chicken" a few times and then found something else to do. It stopped mattering within a week.`; } },
    { label: "Dare them to a race instead", tone: "good", run: (x2) => { pop(x2, 2); lv(x2.peer, 3); return `Somehow it ended up a race. ${peerName(x2)} won. You both came back with grass stains and the sign was still where it had been.`; } },
  ] });

scene({ id: "NewKid", min: 6, max: 11, w: (x) => (inSchool(x) ? 1.1 : 0),
  text: () => `There's a new kid, and no one's sitting with them at lunch. A couple of others are muttering about their accent.`,
  opts: () => [
    { label: "Sit with them", tone: "good", run: (x) => { kindUp(x, 4); pop(x, -1); hap(x, 3, "A new friend"); mem(x, "youth_newkid", "You sat with the new kid on their first day, when nobody else did.", "School"); return `You asked what they liked. It turned out to be most of the same things as you. They've been near you at lunch ever since, and nobody mutters any more.`; } },
    { label: "Say nothing and eat", run: (x) => { stress(x, 1); return `You told yourself it wasn't your business. It sat with you for the afternoon.`; } },
    { label: "Join in", run: (x) => { rebelUp(x, 5); kindUp(x, -4); pop(x, 3); conduct(x, -2); return `It was funny for about a minute. Then you saw their face and it wasn't, and by then it was done.`; } },
  ] });

scene({ id: "Secret", min: 7, max: 12, w: (x) => (inSchool(x) && x.peer ? 1 : 0),
  text: (x) => `${peerName(x)} tells you something at the back of the bus: ${he(x.peer)} has stopped eating lunch, because of something at home. "Don't tell. Promise."`,
  opts: (x) => [
    { label: "Tell a teacher you trust", tone: "good", sub: "They might be cross, but they'll be fed", run: (x2) => { kindUp(x2, 4); lv(x2.peer, -6); mem(x2, "youth_told", `You told a teacher about ${peerName(x2)} when you were worried.`, "School"); return `${peerName(x2)} didn't speak to you for a month. Then there was a free breakfast club and a counsellor, and ${he(x2.peer)} looked less thin, and eventually said thank you without using any of the words.`; } },
    { label: "Keep the promise, and share your own lunch", run: (x2) => { kindUp(x2, 3); lv(x2.peer, 8); return `You split your sandwiches in half every day for a term. It wasn't a plan. It was the thing you could do.`; } },
    { label: "Try not to think about it", run: (x2) => { stress(x2, 3); kindUp(x2, -2); return `You did your best. It was a terrible best.`; } },
  ] });

scene({ id: "SibFight", min: 6, max: 13, w: (x) => (x.sib ? 1.3 : 0), cool: 3,
  text: (x) => `${sibName(x)} has broken the thing you were proudest of. You find it in two pieces on the bedroom floor.`,
  opts: (x) => [
    { label: "Go for them", run: (x2) => { rebelUp(x2, 2); lv(x2.sib, -8); lv(x2.par, -3); stress(x2, 2); return `A very loud fight, a very red face, a parent in the doorway demanding to know which one of you started it. Both of you said "them".`; } },
    { label: "Tell a parent", run: (x2) => { lv(x2.sib, -5); lv(x2.par, 1); return `${sibName(x2)} had to say sorry. It was extremely grudging and you enjoyed it more than you should have.`; } },
    { label: "Take a breath, then talk to them", tone: "good", run: (x2) => { kindUp(x2, 3); lv(x2.sib, 6); return `You asked why. ${sibName(x2)} went red and said they'd been trying to fix it. The fix was glue. It was held on with a lot of love and a bit of tape, and you kept it for years.`; } },
  ] });

// ---- preteen (10-12)

scene({ id: "Phone", min: 10, max: 14, w: (x) => (x.a >= 10 ? 1.4 : 0),
  text: () => `Someone you don't know has messaged you in a game chat. They're friendly, and they want to know your real name, what school you go to, and whether you'd like to move to a different app.`,
  opts: () => [
    { label: "Block them and show a parent", tone: "good", run: (x) => { kindUp(x, 2); trust(x, 5); lv(x.par, 3); mem(x, "youth_online", "You told a parent about a stranger online, straight away.", "Family"); return `${parWord(x)} said they were proud of you, and spent the evening locking things down. It was embarrassing and also a relief.`; } },
    { label: "Just block them", run: (x) => { trust(x, -1); return `You blocked them and never mentioned it. It's probably fine, and you were careful.`; } },
    { label: "Answer a bit", sub: "They seem nice", run: (x) => { rebelUp(x, 3); hide(x, "stranger", 2, "talked to a stranger online"); stress(x, 5); return `You told them your first name and your town. Then they asked which school, and for the first time it felt wrong. You shut the app, shaking. You haven't told anyone.`; } },
  ] });

scene({ id: "Chat", min: 10, max: 15, w: () => 1.4, cool: 3,
  text: (x) => `The group chat has turned on ${peerName(x)}: a photo, a joke, then forty people piling on. It's your turn to say something.`,
  opts: (x) => [
    { label: "Add a joke", run: (x2) => { rebelUp(x2, 4); kindUp(x2, -4); pop(x2, 3); lv(x2.peer, -10); hap(x2, -2, "Hurting someone"); return `You got three laughing faces, and the next day ${peerName(x2)} wasn't at school. Nobody said who'd started it. You knew.`; } },
    { label: "Say nothing", run: (x2) => { stress(x2, 2); kindUp(x2, -1); return `You watched it scroll. You told yourself it was only a chat. It wasn't.`; } },
    { label: "Say it's not funny", tone: "good", sub: "The chat might turn on you", run: (x2) => { kindUp(x2, 5); pop(x2, -3); lv(x2.peer, 9); stress(x2, 3); return `A long, cold silence. Then someone else wrote "yeah, chill" and the whole thing stalled. ${peerName(x2)} messaged you privately: "thanks".`; } },
    { label: "Screenshot it for a teacher", tone: "good", run: (x2) => { kindUp(x2, 4); conduct(x2, 2); pop(x2, -2); return `The school took it seriously. Names were called in. Nobody ever found out who'd sent the screenshot, and you enjoyed that too, quietly.`; } },
  ] });

scene({ id: "ShopDare", min: 11, max: 15, w: (x) => (inSchool(x) ? 1.3 : 0), out: true,
  text: (x) => `At the shopping centre, ${peerName(x)} nods at the display of phone cases and says, "go on, it'd take two seconds. Everyone does it."`,
  opts: (x) => [
    { label: "Do it", sub: "Security cameras exist", run: (x2) => { rebelUp(x2, 6); pop(x2, 3); const caught = random() < 0.35 + x2.y.rebel / 400; if (caught) { x2.c.criminalRecord = x2.c.criminalRecord || false; hide(x2, "caught", 2, "got caught shoplifting"); return `A hand on your shoulder, a back room, a phone call you've never wanted more not to be made. They didn't press charges. ${parWord(x2)} was told.${punish(x2, 2, false)}`; } hide(x2, "shoplift", 2, "shoplifted a phone case"); return `Nobody noticed. The case was a bit rubbish and you'll never use it. It took up a lot of room in your head for months.`; } },
    { label: "Say you won't", tone: "good", run: (x2) => { kindUp(x2, 2); pop(x2, -2); return `"Wow, okay," ${peerName(x2)} said. It was a bit awkward for twenty minutes, and then they wanted to go for chips.`; } },
    { label: "Pay for it yourself", sub: money(25), run: (x2) => { x2.c.money -= Math.min(Math.max(0, x2.c.money), 25); kindUp(x2, 1); pop(x2, 1); return `You bought it with your pocket money and handed it over. ${peerName(x2)} was baffled and didn't dare again.`; } },
  ] });

scene({ id: "FightWatch", min: 11, max: 16, w: (x) => (inSchool(x) ? 1.1 : 0), cool: 3,
  text: () => `A fight breaks out behind the sports hall, and a circle of kids forms. Someone's holding up a phone. One of the two is smaller than the other.`,
  opts: () => [
    { label: "Film it", run: (x) => { rebelUp(x, 3); pop(x, 2); kindUp(x, -3); return `It went round the school by evening. The smaller kid saw it, and so did a teacher, and for a week you had a bad feeling in your stomach.`; } },
    { label: "Run for a teacher", tone: "good", run: (x) => { kindUp(x, 4); conduct(x, 2); pop(x, -1); return `You found a teacher in forty seconds. It was over by the time you got back, and nobody was badly hurt, which was worth the looks.`; } },
    { label: "Step in", sub: "Risky", run: (x) => { kindUp(x, 3); rebelUp(x, 2); x.c.stats.health = clamp(x.c.stats.health - 3); return `You got an elbow in the cheek, and a hand on each arm, and you both got to the office. You were told off, and also thanked, quietly, by someone in the corridor.`; } },
    { label: "Walk away", run: (x) => { stress(x, 1); return `You told yourself it was none of your business. It stayed a bit of your business for a while.`; } },
  ] });

// ---- teen (13-15)

scene({ id: "Curfew", min: 13, max: 17, w: (x) => (x.a >= 13 ? 1.4 : 0), cool: 2,
  text: (x) => `Everyone's going to the lake on Saturday night, and ${parWord(x)} said ten o'clock at the latest. It starts at ten.`,
  opts: () => [
    { label: "Ask for a later time, honestly", tone: "good", run: (x) => { const ok = x.y.trust >= 55 || random() < 0.35; if (ok) { trust(x, 3); lv(x.par, 2); return `${parTitle(x)} thought for a long moment and said eleven, and that you'd text on the hour. You did, every hour. It was a good night.`; } trust(x, 1); return `${parTitle(x)} said ten. You grumbled and came home at ten. You heard about it for a week from the others, and you were fine.`; } },
    { label: "Sneak out", sub: "If you're caught...", run: (x) => { rebelUp(x, 5); pop(x, 3); hide(x, "sneak", 2, "sneaked out to the lake"); hap(x, 5, "A big night"); return pick([`You climbed out of the window and ran the whole way. It was cold and loud and everyone was there, and for a night you were someone else. You were back at one, and nobody knew.`, `It was a good night until a car's headlights came across the water and everyone ran. You got home at two with wet shoes and your heart in your ears.`]); } },
    { label: "Stay in", run: (x) => { hap(x, -2, "Missing out"); trust(x, 1); return `You watched the pictures arrive in the group chat from your bedroom. Maybe next time.`; } },
  ] });

scene({ id: "Vape", min: 13, max: 17, w: (x) => (x.a >= 13 ? 0.8 + x.y.rebel / 80 + (clique(x) === "Popular" || clique(x) === "Loners" ? 0.4 : 0) : 0), out: true,
  text: (x) => `Behind the gym, someone has a vape that smells like candy. ${peerName(x)} takes a go, passes it. "Come on. It's nothing."`,
  opts: () => [
    { label: "Have a go", sub: "It isn't nothing", run: (x) => { rebelUp(x, 4); pop(x, 3); hide(x, "vape", 2, "vaped behind the gym"); useSubstance(x.c, "nicotine", true); x.c.stats.health = clamp(x.c.stats.health - 1); return `It made your head swim, and you coughed for a full minute. Everyone laughed, kindly. The thing you notice later is that you can still taste it.`; } },
    { label: "Say no thanks", tone: "good", run: (x) => { pop(x, -1); kindUp(x, 1); trust(x, 1); return `"No thanks" turned out to be a complete sentence. They shrugged and moved on, and you didn't die.`; } },
    { label: "Say no, and tell a teacher", run: (x) => { kindUp(x, 1); pop(x, -5); lv(x.peer, -8); conduct(x, 2); return `It was the right call. It was also, for a term, a very lonely one.`; } },
  ] });

scene({ id: "Drinks", min: 14, max: 17, w: (x) => (x.a >= 14 ? 0.9 + x.y.rebel / 90 : 0), out: true, cool: 2,
  text: () => `The party is in a house with no parents, and there are bottles on the kitchen table. It's nearly midnight.`,
  opts: () => [
    { label: "Have a few", run: (x) => { rebelUp(x, 4); pop(x, 3); hide(x, "drinks", 2, "drank at a party"); useSubstance(x.c, "alcohol", true); if (random() < 0.4) { x.c.stats.health = clamp(x.c.stats.health - 3); hap(x, -4, "A bad night"); return `Three drinks became six. You were sick in someone's garden and carried upstairs by someone you hardly knew. The next morning was one of the worst of your life, and you're in no hurry to repeat it.`; } return `It was warm and funny and everyone was your best friend. You were home by one, and being quiet on the stairs took all your concentration.`; } },
    { label: "Stay sober and look after your friends", tone: "good", run: (x) => { kindUp(x, 5); trust(x, 2); lv(x.peer, 7); mem(x, "youth_sober", "You stayed sober at a party and got your friends home safe.", "Family"); return `You held back hair, got a friend a glass of water, and sent someone home in a taxi. It wasn't glamorous. A week later three people told you thanks.`; } },
    { label: "Leave and ring a parent for a lift", tone: "good", sub: "No questions asked, if it's the truth", run: (x) => { trust(x, 6); lv(x.par, 5); pop(x, -2); return `${parTitle(x)} turned up in pyjamas and a coat and said nothing for the whole drive. At the end, they said, "Thank you for ringing." That was all.`; } },
  ] });

scene({ id: "Pills", min: 16, max: 17, w: (x) => (x.y.rebel >= 40 && x.a >= 16 ? 0.6 + x.y.rebel / 40 : 0), out: true, cool: 3,
  text: () => `At a house party, someone you don't know is passing round something in a small bag. "Just to loosen up." You've no idea what it is.`,
  opts: () => [
    { label: "No, and go home", tone: "good", run: (x) => { kindUp(x, 2); trust(x, 2); return `You walked home in the dark and weren't scared. It was a good decision, and you knew it as you made it.`; } },
    { label: "No, but stay", run: (x) => { stress(x, 3); return `Staying turned out to be harder than leaving. By one, the party had stopped being fun and started being scary.`; } },
    { label: "Take one", sub: "You don't know what it is", run: (x) => { rebelUp(x, 6); hide(x, "pill", 3, "took something at a party"); useSubstance(x.c, "drugs", true); return `For an hour it was wonderful, and then it wasn't. You came to in a stranger's bathroom, with someone saying your name. Nobody should have to learn that it's a gamble, and you did.`; } },
  ] });

scene({ id: "Cheat", min: 14, max: 17, w: (x) => (inSchool(x) && x.a >= 14 ? 1.1 : 0), cool: 3,
  text: (x) => `${peerName(x)} has photos of the maths paper. The exam is first thing tomorrow, and the questions are right there in your hand.`,
  opts: () => [
    { label: "Look", run: (x) => { rebelUp(x, 4); x.c.stats.smarts = clamp(x.c.stats.smarts - 1); hide(x, "cheated", 3, "cheated in an exam"); if (random() < 0.28) { x.c.gpa = Math.max(0, (x.c.gpa ?? 3) - 0.5); conduct(x, -10); return `A sharp-eyed teacher noticed the same wrong answer on four papers. Zeros all round, a letter home, and a place on a list.${punish(x, 3, false)}`; } return `You got a great grade. It didn't feel as good as the last one you'd earned.`; } },
    { label: "Don't look", tone: "good", run: (x) => { kindUp(x, 2); x.c.stats.smarts = clamp(x.c.stats.smarts + 1); return `You studied the old-fashioned way, and got a B. It was your B.`; } },
    { label: "Tell your friend to delete it", tone: "good", run: (x) => { kindUp(x, 3); lv(x.peer, -3); return `${peerName(x)} said you were no fun and deleted it anyway. Neither of you was caught.`; } },
  ] });

scene({ id: "Forged", min: 11, max: 17, w: (x) => (inSchool(x) && (x.c.gpa ?? 3) < 2.4 ? 1.6 : 0), cool: 3,
  text: () => `The report card is bad, properly bad. It's supposed to go home signed. Your parents' signature isn't very hard to copy.`,
  opts: () => [
    { label: "Sign it yourself", run: (x) => { rebelUp(x, 5); hide(x, "forged", 3, "forged a signature on a report card"); return `The teacher didn't look closely. It was out of your hands, and the card sat in a drawer with the guilt.`; } },
    { label: "Show them, and say you'll do better", tone: "good", run: (x) => { trust(x, 4); lv(x.par, 2); x.c.helpBonus = Math.max(x.c.helpBonus ?? 0, 2); return `${parTitle(x)} read it in silence, put it down, and asked what you thought would help. It was the worst fifteen minutes of the term, and the start of getting better.`; } },
    { label: "Ask a teacher for help first", tone: "good", run: (x) => { kindUp(x, 1); x.c.helpBonus = Math.max(x.c.helpBonus ?? 0, 3); return `The teacher stayed behind twice a week after that. It was embarrassing and it worked.`; } },
  ] });

scene({ id: "SkipDay", min: 13, max: 17, w: (x) => (inSchool(x) && x.a >= 13 ? 0.8 + x.y.rebel / 90 : 0), out: true, cool: 2,
  text: (x) => `${peerName(x)} says they're skipping the afternoon: the beach, the arcade, nobody will notice. The bell goes in two minutes.`,
  opts: () => [
    { label: "Go with them", run: (x) => { rebelUp(x, 3); hide(x, "skipped", 1, "skipped school"); hap(x, 4, "A free afternoon"); if (random() < 0.4) { return `The school rang home before you'd got to the beach.${punish(x, 1, false)}`; } return `A perfect afternoon: chips, the sea, a long quiet hour on a wall. Nobody asked where you'd been.`; } },
    { label: "Go to class", tone: "good", run: (x) => { x.c.stats.smarts = clamp(x.c.stats.smarts + 1); return `It was a dull afternoon. You got some great notes. You're pretty sure it'll never matter, which is how most of the good decisions feel.`; } },
  ] });

scene({ id: "Fight", min: 12, max: 17, w: (x) => (x.a >= 12 ? 0.8 + x.y.rebel / 100 : 0), cool: 3,
  text: (x) => `Someone has said something about your family in front of everyone. ${peerName(x)} is watching to see what you do.`,
  opts: () => [
    { label: "Hit them", run: (x) => { rebelUp(x, 6); pop(x, 4); x.c.stats.health = clamp(x.c.stats.health - 3); const foe = x.c.relationships.find((r) => r.alive && r.type === "classmate" && r.id !== x.par?.id); x.next = tragicFight(x.c, foe); if (random() < 0.6) { x.c.suspensions = (x.c.suspensions ?? 0) + 1; return `It was a short, ugly fight. You were both sent to the head. You were suspended for three days, and it didn't feel like winning.${punish(x, 2, false)}`; } return `A short, ugly fight. A teacher broke it up and everyone agreed to forget it. Your hand hurt for days.`; } },
    { label: "Walk away", tone: "good", run: (x) => { pop(x, -2); kindUp(x, 2); return `The silence afterwards was horrible. You walked the long way home and by the time you got there you felt strangely lighter.`; } },
    { label: "Tell them calmly that you're not doing this", run: (x) => { pop(x, 1); kindUp(x, 1); return `It took an enormous effort. It worked, mostly because the other kid hadn't expected it.`; } },
  ] });

scene({ id: "Joyride", min: 16, max: 17, w: (x) => (x.a >= 16 && x.y.rebel >= 50 ? 0.6 + x.y.rebel / 40 : 0), out: true,
  text: (x) => `${parWord(x)} left the car keys on the side. It's one in the morning, and ${peerName(x)} is texting you.`,
  opts: () => [
    { label: "Take the car", sub: "A really bad idea", run: (x) => { rebelUp(x, 6); hide(x, "joyride", 3, "took the family car at night"); if (random() < 0.22) { x.c.stats.health = clamp(x.c.stats.health - 8); x.c.money -= Math.min(Math.max(0, x.c.money), sum(x.c, 2500)); return `You clipped a wall a mile from home. Nobody was hurt, and the car was a mess. Police, parents, a lot of silence.${punish(x, 3, false)}`; } return `It was glorious for twenty minutes and terrifying for ten. You were back in your bed by three with the key in the same place, and your heart wouldn't slow down until dawn.`; } },
    { label: "Leave the keys where they are", tone: "good", run: (x) => { trust(x, 1); return `You put your phone under the pillow. The texts kept coming, then stopped.`; } },
    { label: "Ask for a lesson in the day instead", tone: "good", run: (x) => { kindUp(x, 1); lv(x.par, 3); return `${parTitle(x)} took you to the empty car park on Sunday, and for an hour the car was yours. You did it properly.`; } },
  ] });

scene({ id: "Away", min: 13, max: 17, w: (x) => (x.y.trust < 42 && x.y.rebel >= 50 ? 1.6 : 0), out: false, cool: 3,
  text: (x) => `There's been another row, and it ended with a door slam. ${parWord(x)} said something you can't forgive. Your bag is half packed.`,
  opts: (x) => [
    { label: "Go to a friend's for the night", run: (x2) => { rebelUp(x2, 3); trust(x2, -4); lv(x2.par, -3); stress(x2, 3); return `${peerName(x2)}'s mum made up a camp bed and didn't ask anything. In the morning your phone had forty missed calls. You went home. Nobody spoke for a day, then everybody did.`; } },
    { label: "Walk it off, then come home", tone: "good", run: (x2) => { trust(x2, 1); lv(x2.par, 1); return `You walked for two hours with your jaw clenched, and the streets did what they do. You came back in, and ${parTitle(x2)} was at the table. "I'm sorry," you both said.`; } },
    { label: "Write it all down, then tear it up", run: (x2) => { stress(x2, -3); x2.c.stats.smarts = clamp(x2.c.stats.smarts + 1); return `Four pages of rage. The paper took it, and by the end you were calmer.`; } },
  ] });

scene({ id: "Low", min: 12, max: 17, w: (x) => ((x.c.stats.happiness < 38 || (x.c.stress ?? 25) >= 70) ? 3 : 0), strong: true, cool: 2,
  text: () => `Things have felt grey for a while now. Getting out of bed takes everything you've got, and nothing seems worth the effort.`,
  opts: (x) => [
    { label: "Tell a parent", tone: "good", run: (x2) => { trust(x2, 5); lv(x2.par, 6); x2.c.stress = clamp((x2.c.stress ?? 25) - 12); hap(x2, 8, "Being heard"); return `It came out in pieces. ${parTitle(x2)} listened, held you, and rang the doctor in the morning. It wasn't instant. It was the first thing that helped.`; } },
    { label: "See the school counsellor", tone: "good", run: (x2) => { x2.c.stress = clamp((x2.c.stress ?? 25) - 8); hap(x2, 5, "Talking it through"); return `The counsellor's office had a lamp and a box of tissues and a way of asking that didn't need you to be clever. You went back every week.`; } },
    { label: "Keep it to yourself", run: (x2) => { x2.c.stress = clamp((x2.c.stress ?? 25) + 6); hap(x2, -6, "Carrying it alone"); return `You put on your normal face. It worked, which was the worst part. It didn't get any better.`; } },
    { label: "Throw yourself into something", sub: "A club, a team, a project", run: (x2) => { x2.c.stress = clamp((x2.c.stress ?? 25) - 4); hap(x2, 3, "Having something to do"); x2.c.stats.smarts = clamp(x2.c.stats.smarts + 1); return `It didn't fix it, but there was somewhere to be at four o'clock, and it was a start.`; } },
  ] });

// ---- the good ones

scene({ id: "Volunteer", min: 13, max: 17, w: (x) => (x.y.kind >= 48 || x.c.stats.smarts >= 60 ? 1.2 : 0.5), cool: 4,
  text: () => `A notice in the corridor: helpers wanted on Saturdays at the animal shelter, the food bank, and the reading programme for younger kids. It takes a whole weekend morning.`,
  opts: () => [
    { label: "Sign up for the term", tone: "good", sub: "A real commitment", run: (x) => { kindUp(x, 6); hap(x, 4, "Being useful"); x.c.stats.smarts = clamp(x.c.stats.smarts + 1); x.y.good = (x.y.good ?? 0) + 2; mem(x, "youth_volunteer", "You gave your Saturdays to volunteering when you were a teenager.", "School"); return `Early mornings, cold hands, and a younger kid who now says your name like it's a title. It's not on a CV yet, but it will be.`; } },
    { label: "Do one Saturday", run: (x) => { kindUp(x, 2); hap(x, 2, "A good morning"); return `You went once, and it was good, and then it was Friday and you had other things.`; } },
    { label: "Not for you", run: (x) => { stress(x, -1); return `You took the weekend for yourself, and you needed it.`; } },
  ] });

scene({ id: "Junior", min: 14, max: 17, w: (x) => (x.y.kind >= 52 ? 1.2 : 0), cool: 4,
  text: () => `A younger kid in the year below keeps ending up where you are: at lunch, at the bus stop, at the end of practice. They're struggling, and they've decided you're the person to ask.`,
  opts: () => [
    { label: "Take them under your wing", tone: "good", run: (x) => { kindUp(x, 5); hap(x, 3, "Looking out for someone"); x.y.good = (x.y.good ?? 0) + 1; mem(x, "youth_helped_by", "You looked after a younger kid at school who needed someone.", "School"); return `You showed them where things were, who to avoid, which teacher was a softie. By the end of the year they were holding their own. They gave you a card with a drawing on the front.`; } },
    { label: "Be nice, but keep your distance", run: (x) => { kindUp(x, 1); return `You were friendly and left it there. They found someone else eventually.`; } },
    { label: "Tell them to leave you alone", run: (x) => { kindUp(x, -3); stress(x, 1); return `You wanted to say it more kindly than it came out. They didn't ask again.`; } },
  ] });

scene({ id: "Honour", min: 15, max: 17, w: (x) => ((x.y.good ?? 0) >= 4 && x.y.kind >= 58 ? 4 : 0), strong: true,
  text: () => `You're called to the head's office, and for once it isn't because you're in trouble. A teacher has put your name forward for the school's service award, and they want to write you a real reference.`,
  opts: () => [
    { label: "Accept, and thank them", tone: "good", run: (x) => { kindUp(x, 2); hap(x, 6, "Being recognised"); x.c.helpBonus = Math.max(x.c.helpBonus ?? 0, 3); x.c.network = clamp((x.c.network ?? 0) + 4); mem(x, "youth_honour", "You won the school's service award, and a teacher wrote you a glowing reference.", "School"); return `You walked across the hall to a lot of clapping, and tried to find a place to put your hands. The reference is going to open some doors.`; } },
    { label: "Say you don't need the attention", run: (x) => { kindUp(x, 1); x.c.network = clamp((x.c.network ?? 0) + 2); return `They wrote the reference anyway, which was kind, and meant you didn't have to stand up.`; } },
  ] });

scene({ id: "Cross", min: 15, max: 17, w: (x) => (x.y.rebel >= 62 && x.y.kind < 55 ? 4 : 0), strong: true,
  text: (x) => `A coach, a teacher and ${parWord(x)} have all been looking at you the same way this term. One of them, the coach, stops you after practice. "I've been where you are. You've got more going for you than you let people see."`,
  opts: () => [
    { label: "Hear them out", tone: "good", run: (x) => { x.y.rebel = clamp(x.y.rebel - 14); kindUp(x, 4); trust(x, 8); lv(x.par, 4); mem(x, "youth_turned", "A coach saw something in you when you were heading the wrong way, and you listened.", "Family"); return `It wasn't a speech. It was a standing invitation to turn up at six, and a way of asking what was actually wrong. You started turning up. It was the beginning of the next part of your life.`; } },
    { label: "Brush it off", run: (x) => { x.y.rebel = clamp(x.y.rebel + 4); stress(x, 3); return `You said you were fine, and walked out. They didn't push. It was the last time anyone offered.`; } },
    { label: "Say they don't know anything about you", run: (x) => { rebelUp(x, 3); trust(x, -3); return `It came out harder than you meant. The coach nodded slowly. "Fair enough," he said, and left the door open.`; } },
  ] });

// ---- found out

scene({ id: "Confess", min: 9, max: 17, w: (x) => (x.y.secrets.length > 0 && x.y.kind >= 52 && x.y.trust >= 50 ? 2 : 0), strong: true,
  text: (x) => `It has been months, and it hasn't stopped weighing on you: ${x.y.secrets[0]?.text ?? "what you did"}. ${parWord(x)} has just asked, kindly, whether you're all right.`,
  opts: (x) => [
    { label: "Tell them the truth", tone: "good", run: (x2) => { const s = x2.y.secrets[0]; x2.y.secrets = x2.y.secrets.slice(1); trust(x2, 4); kindUp(x2, 3); lv(x2.par, 4); return `It took four tries to start. When you'd finished, ${parTitle(x2)} was quiet for a long while and then said they were angry, and that they were proud you'd said it, both at once.${s && s.sev >= 2 ? punish(x2, s.sev, true) : ""}`; } },
    { label: "Say you're fine", run: (x2) => { stress(x2, 3); return `You said it, and it came out almost believable.`; } },
  ] });

scene({ id: "Found", min: 5, max: 17, w: () => 0, strong: true,
  text: (x) => `${parWord(x)} comes into your room with something in their hand. They've found out: you ${x.y.secrets[0]?.text ?? "did something"}. "I want you to tell me what happened."`,
  opts: (x) => {
    const s = x.y.secrets[0];
    const drop = () => { x.y.secrets = x.y.secrets.slice(1); };
    return [
      { label: "Own up", tone: "good", run: (x2) => { drop(); kindUp(x2, 2); return `You told them all of it, even the parts that made you look worse. They were furious, in a quiet way, and then something changed in their face.${punish(x2, s?.sev ?? 1, true)}`; } },
      { label: "Make it sound smaller", run: (x2) => { drop(); return `You said it was nothing, everyone did it, you were going to stop anyway. They didn't buy all of it.${punish(x2, s?.sev ?? 1, false)}`; } },
      { label: "Deny it", sub: "If they've got proof, it gets worse", run: (x2) => { const proof = random() < 0.65; drop(); if (proof) { trust(x2, -8); rebelUp(x2, 2); return `They put the evidence on the bed. The lie was now the worse thing, and everyone knew it.${punish(x2, Math.min(3, (s?.sev ?? 1) + 1) as 1 | 2 | 3, false)}`; } return `They weren't sure. They let it go, and you've been waiting for it to come back ever since.`; } },
    ];
  } });

// ---- quit

scene({ id: "Quit", min: 14, max: 17, w: (x) => (isHooked(x.c, "nicotine") && x.a >= 14 ? 3 : 0), strong: true,
  text: () => `You've noticed it: the way you check your pocket, the way a long lesson makes your hands restless. You're not just trying it any more.`,
  opts: (x) => [
    { label: "Quit, with a parent's help", tone: "good", run: (x2) => { quitSubstance(x2.c, "nicotine", "group"); trust(x2, 3); lv(x2.par, 4); return `${parTitle(x2)} didn't shout. They sat with you and made a plan, and the plan had someone in it.`; } },
    { label: "Quit on your own", run: (x2) => { quitSubstance(x2.c, "nicotine", "cold"); return `You threw it in a bin on the way to school and went home angry for a week.`; } },
    { label: "Carry on", run: (x2) => { rebelUp(x2, 1); return `You'll stop soon. It's just that soon keeps moving.`; } },
  ] });

// ------------------------------------------------------------------ registering

const rel = (c: Character, id?: string) => (id ? c.relationships.find((x) => x.id === id) : undefined);
function ctx(c: Character): X {
  return { c, y: ensureYouth(c), a: c.age, peer: peerOf(c), par: closerParent(c), sib: sibOf(c) };
}

for (const s of SCENES) {
  registerDecision("yl" + s.id, (c, _w, d) => {
    const x = ctx(c);
    const result = { text: "" };
    const opts = s.opts(x);
    const choices: EventChoice[] = opts.map((o) => ({
      label: o.label,
      sublabel: o.sub,
      tone: o.tone,
      disabled: !!o.off,
      effect: (cc: Character) => {
        finishDecision(cc, d.id);
        const x2 = ctx(cc);
        const t = o.run(x2);
        if (t) result.text = t;
        x2.y.beats.push(`${s.id}@${cc.age}`);
        if (x2.y.beats.length > 120) x2.y.beats.shift();
        return x2.next;
      },
      resultText: () => result.text,
    }));
    return { id: uid("yl" + s.id.toLowerCase()), minAge: 0, maxAge: 999, who: x.peer?.id ?? x.par?.id, logText: () => "", text: () => s.text(x), choices } as LifeEvent;
  });
}
void rel;

// ------------------------------------------------------------------ the yearly step

/** Who you were growing up leaves a mark on who you are: a gentle shift in temperament at 18. */
function settleAt18(c: Character, y: Youth): void {
  y.label = youthLabel(y);
  const p = c.personality;
  if (p) {
    if (y.rebel >= 60) { p.c = clamp(p.c - 4); p.o = clamp(p.o + 3); }
    if (y.rebel < 30) { p.c = clamp(p.c + 3); }
    if (y.kind >= 60) { p.a = clamp(p.a + 4); }
    if (y.kind < 40) { p.a = clamp(p.a - 3); }
  }
  c.yearLog.push(`Looking back, you grew up as ${y.label}.`);
  remember(c, "youth_label", `You grew up as ${y.label}.`, "Family", { unique: true });
}

export function youthYear(c: Character, _w: WorldState): void {
  if (c.age < 3 || c.age > 18 || c.inJail) return;
  const y = ensureYouth(c);
  const a = c.age;
  if (a === 18) { if (!y.label) settleAt18(c, y); return; }

  // how you're pulled this year
  const up = upbringing(c);
  const target =
    28 + (a >= 15 ? 14 : a >= 13 ? 9 : 0) - traitMod(c, "c") * 12 - traitMod(c, "a") * 8 + traitMod(c, "e") * 4 + traitMod(c, "o") * 3
    + (up === "strict" ? (a >= 13 ? 6 : -4) : up === "permissive" ? 8 : up === "neglectful" ? 14 : -6)
    + (c.clique === "Popular" ? 4 : c.clique === "Loners" ? 3 : c.clique === "Jocks" ? 2 : c.clique === "Nerds" ? -6 : 0)
    + (c.bullying?.role === "bully" ? 12 : 0) + (y.trust < 35 ? 6 : 0);
  y.rebel = clamp(Math.round(y.rebel * 0.7 + target * 0.3));
  const kindT = 46 + traitMod(c, "a") * 14 + (up === "nurturing" ? 6 : up === "neglectful" ? -6 : 0) + traitMod(c, "c") * 3 - (y.rebel > 70 ? 8 : 0) + Math.min(12, (y.good ?? 0) * 2);
  y.kind = clamp(Math.round(y.kind * 0.75 + kindT * 0.25));
  const trustT = 72 - y.secrets.length * 7 - (y.rebel / 100) * 15 + (up === "nurturing" ? 4 : up === "neglectful" ? -10 : 0);
  y.trust = clamp(Math.round(y.trust * 0.8 + trustT * 0.2));
  // old, small secrets fade; big ones don't
  y.secrets = y.secrets.filter((s) => s.sev >= 3 || a - s.age < 4);
  if (y.grounded && y.grounded > 0) { hapGrounded(c); y.grounded -= 1; if (y.grounded <= 0) y.grounded = undefined; }

  if (a === 17 && !y.label) y.label = youthLabel(y);

  // being found out
  if (y.secrets.length && closerParent(c) && c.age >= 5 && !(c.decisions ?? []).some((q) => q.kind.startsWith("yl"))) {
    const s0 = y.secrets[0];
    const p = 0.1 + s0.sev * 0.05 + (y.rebel / 100) * 0.08 + (upbringing(c) === "strict" ? 0.05 : upbringing(c) === "neglectful" ? -0.06 : 0);
    if (random() < p && y.qAge !== a) {
      queueDecision(c, { kind: "ylFound" });
      y.qAge = a;
      return;
    }
  }

  if (y.qAge === a || (c.decisions ?? []).some((q) => q.kind.startsWith("yl"))) return;
  const x = ctx(c);
  const grounded = (y.grounded ?? 0) > 0;
  const opts: { s: Scene; w: number }[] = [];
  for (const s of SCENES) {
    if (a < s.min || a > s.max) continue;
    if (grounded && s.out) continue;
    if (s.id === "Found") continue;
    if (done(y, s.id) && !(s.cool && !recent(y, s.id, s.cool, a))) continue;
    const w = s.w(x);
    if (w > 0) opts.push({ s, w });
  }
  if (!opts.length) return;
  const strong = opts.filter((o) => o.s.strong);
  const poolList = strong.length ? strong : opts;
  const total = poolList.reduce((t, o) => t + o.w, 0);
  if (!strong.length && random() > (a < 6 ? 0.4 : 0.62)) return;
  let r = random() * total, chosen = poolList[0];
  for (const o of poolList) { r -= o.w; if (r <= 0) { chosen = o; break; } }
  queueDecision(c, { kind: "yl" + chosen.s.id });
  y.qAge = a;
  void randomInt;
}

function hapGrounded(c: Character): void {
  changeStat(c, "happiness", -2, "Being grounded");
}

export const YOUTH_KINDS = SCENES.map((s) => "yl" + s.id);
