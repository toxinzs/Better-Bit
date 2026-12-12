import "./marriage";
import "./dating";
import "./family";
import type { Character, Relationship } from "../../types";
import { endPartnership as endPartnershipFor } from "../../engine/affair";
import { ensureUnion, addIssue } from "../../engine/union";
import { queueDecision } from "../../engine/decisionQueue";
import { registerArc, arcDoneWith, arcsOf, type ArcCtx, type ArcChoice, type ArcOutcome } from "../../engine/arcs";
import { ageOf } from "../../engine/people";
import { changeStat } from "../../engine/stats";
import { makeRival } from "../../engine/initiative";
import { hasMem } from "../../engine/personMemory";
import { learn } from "../../engine/knowing";
import { random } from "../../engine/rng";
import type { Persona, Value } from "../../engine/persona";

// The relationship arcs (depth phase 2). Six ANCHORS every life gets, two PURSUITS that a deep life
// tends to. Each stage is a short scene whose wording leans on who the person actually is
// (engine/persona.ts) and on what has already happened between you.

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const alive = (c: Character, types: string[]) => c.relationships.filter((r) => r.alive && types.includes(r.type));
const stat = (c: Character, k: "happiness" | "smarts" | "health" | "looks", d: number, why: string) => changeStat(c, k, d, why);
const top = (p: Persona): Value => p.values[0];

// one way to end a partnership everywhere (money, kids, friends, the union itself): engine/affair.ts
function endPartnership(c: Character, r: Relationship): number {
  const before = c.money;
  endPartnershipFor(c, r, false);
  return Math.max(0, before - c.money);
}

const out = (o: ArcOutcome): ArcOutcome => o;
const ch = (label: string, run: (x: ArcCtx) => ArcOutcome, extra: Partial<ArcChoice> = {}): ArcChoice => ({ label, run, ...extra });

// ================================================================== ANCHOR: the best friend

registerArc({
  key: "bestFriend",
  name: "The Best Friend",
  anchor: { from: 6, by: 11 },
  who: (c) => alive(c, ["friend", "classmate"]).filter((r) => ageOf(c, r) <= 14),
  first: "broken",
  stages: {
    broken: {
      text: ({ n, p }) =>
        `You and ${n} were ${p.quirk.startsWith("hum") ? "making a racket" : "mucking about"} in the wrong room when something got broken: a vase, a window, something that mattered to someone. A grown-up is standing there asking who did it. It was ${n}. ${n} isn't looking at you.`,
      choices: ({ n }) => [
        ch(`"It was me."`, () => out({ text: `You said it was you. You lost the weekend, and a lecture. ${n} said nothing, and then, at the school gate, slipped you half a sandwich. It's the nicest thing anyone has done for you all year.`, level: 14, moment: { text: "You took the blame for something they did. They've never forgotten it.", w: 3, kind: "took_blame" }, next: "drift", wait: [5, 7], data: { stance: "took" } }), { sublabel: "You take the punishment", tone: "good" }),
        ch(`"It was ${n}."`, () => out({ text: `You said it was ${n}. It was true, and it came out of your mouth like a stone. ${n} looked at you as if they were deciding something. They didn't say anything.`, level: -16, moment: { text: "You told on them when it counted.", w: -3, kind: "told_on" }, next: "drift", wait: [5, 7], data: { stance: "told" } }), { sublabel: "It's true", tone: "danger" }),
        ch(`"I didn't see."`, () => out({ text: `You said you didn't see. Nobody was punished, and the grown-up didn't believe either of you. ${n} stopped talking about it, which was its own kind of thanks.`, level: 4, next: "drift", wait: [5, 7], data: { stance: "dodged" } }), { sublabel: "Neither of you gets in trouble, quite" }),
      ],
    },
    drift: {
      text: ({ n, a }) => {
        const s = a.data?.stance;
        const h = s === "took" ? `${n} still brings up the vase. It's a joke now, and it isn't.` : s === "told" ? `${n} has never mentioned the broken thing, which is how you know they haven't forgotten.` : `Neither of you ever brought it up again.`;
        return `You're not kids any more. ${n} has other friends now, and a different way of walking into a room. ${h} You're in the same corridor and haven't really talked in months.`;
      },
      choices: ({ n }) => [
        ch(`Go over and sit with ${n}`, () => out({ text: `You sat down like it was nothing. It took ten awkward minutes and then it wasn't awkward at all. Some people you can come back to.`, level: 12, moment: { text: "You went back to them when it would have been easier not to.", w: 2, kind: "came_back" }, next: "return", wait: [8, 12] }), { sublabel: "It might be awkward", tone: "good" }),
        ch("Let it fade", () => out({ text: `You let it fade. Nobody decided; it just did. ${n} is a name you used to know the middle of.`, level: -18, moment: { text: "You let the friendship fade rather than reach out.", w: -1, kind: "let_fade" }, next: "return", wait: [8, 12], data: { faded: true } })),
      ],
    },
    return: {
      text: ({ n, a, p }) => {
        const faded = a.data?.faded;
        if (faded) return `Years on, there's a message from ${n}, out of nowhere. ${p.values[0] === "family" ? "They're getting married in the spring, and they wanted you there; you were there at the start of things." : p.values[0] === "money" ? "They're between places and between jobs, and wondered if you knew anyone." : "They found a photo of the two of you and thought of you."} It's been a long time.`;
        return `Years on, ${n} turns up with news. ${p.values[0] === "family" ? "They're getting married, and you're the first name on the list." : p.values[0] === "money" ? "They're starting something, and they'd like your opinion before they sign anything." : "They're moving away for good, and wanted to say it to your face."} You've been friends for most of your life.`;
      },
      choices: ({ n, a }) => [
        ch("Drop everything and go", ({ n: nn }) => out({ text: `You went. It cost you a day and a bit of money, and you'd do it again. ${nn} introduced you to everyone as "the one who was there at the start".`, level: 14, moment: { text: "You came when they needed you, after all those years.", w: 4, kind: "came_through", cat: "Love" }, outcome: "close", apply: (cc) => { stat(cc, "happiness", 4, `Going back for ${n}`); cc.money -= Math.min(cc.money, 300); } }), { sublabel: "About $300", tone: "good" }),
        ch("Send your love", () => out({ text: `You sent a card and something nice. It was the right amount for someone you used to know and not enough for someone you used to love. ${n} wrote back kindly.`, level: -4, moment: { text: "You sent your love but didn't come.", w: -1, kind: "didnt_come" }, outcome: a.data?.faded ? "faded" : "cooled" })),
      ],
    },
  },
});

// ================================================================== ANCHOR: the talk with a parent

const TALK: Record<Value, { ask: string; listen: string; argue: string }> = {
  ambition: { ask: "sits you down and asks, plainly, what you're going to be", listen: "You said you didn't know yet. They nodded as if that was the first honest answer.", argue: `"It's my life." It came out louder than you meant.` },
  money: { ask: "slides a sheet of paper across the table with everything on it: rent, food, what a year costs", listen: "You read the whole page. It was the first time anyone had shown you what the walls were made of.", argue: `"Why do you always make it about money?" It landed badly.` },
  freedom: { ask: `says, strangely, "Don't end up like me. Whatever you do, go somewhere"`, listen: "You asked where they'd have gone. They told you a city and a year, and they smiled at something you couldn't see.", argue: `"You don't get to say that and stay." You didn't mean it to be that cruel.` },
  family: { ask: "tells you, kindly, that the house will always be yours and that they'd like you nearby", listen: "You said you'd think about it. They looked relieved and a little afraid of the relief.", argue: `"I'm not staying forever." They went very quiet.` },
  honesty: { ask: `asks you straight out whether there's anything you haven't told them`, listen: "You told them the small thing. It was smaller than you thought.", argue: `"Why do you always assume I'm hiding something?" You were, a bit.` },
  loyalty: { ask: "reminds you that family is the one thing that doesn't leave, and asks you to promise it", listen: "You promised. It was easy to say and you felt it for days.", argue: `"I don't want to be owned." You regretted it before you finished the sentence.` },
  fun: { ask: "says, out of nowhere, that they hope you'll have more fun than they did", listen: "You laughed. They laughed. For a minute you were two people, not a parent and a child.", argue: `"You never let me." It wasn't fair, and it was a bit true.` },
  faith: { ask: "tells you what they hope for you, and quietly says they pray about it", listen: "You didn't say anything. You held the quiet with them, which was the right thing.", argue: `"I don't believe that." It was the first time you'd said it out loud.` },
};

registerArc({
  key: "theTalk",
  name: "The Talk",
  anchor: { from: 13, by: 17 },
  who: (c) => alive(c, ["mother", "father"]),
  first: "talk",
  stages: {
    talk: {
      text: ({ n, p }) => `${n} ${TALK[top(p)].ask}. It isn't a lecture. It's a different tone, and you realise that's the part that scares you: they've started to talk to you like someone who'll be gone soon.`,
      choices: ({ p, n }) => [
        ch("Listen properly", () => out({ text: TALK[top(p)].listen, level: 10, moment: { text: "You let them say the thing they'd been rehearsing.", w: 2, kind: "listened_talk" }, next: "echo", wait: [4, 6], data: { stance: "listened" }, apply: (c) => stat(c, "smarts", 1, `Listening to ${n}`) }), { tone: "good" }),
        ch("Argue", () => out({ text: TALK[top(p)].argue, level: -12, moment: { text: "You shouted at them when they tried to talk to you properly.", w: -2, kind: "argued_talk" }, next: "echo", wait: [4, 6], data: { stance: "argued" }, apply: (c) => stat(c, "happiness", -3, "A fight at home") }), { tone: "danger" }),
        ch("Say what they want to hear", () => out({ text: `You said exactly what they wanted to hear. It worked. It was the first lie you told them that was kind, and you'd do it again.`, level: 3, next: "echo", wait: [4, 6], data: { stance: "lied" } })),
      ],
    },
    echo: {
      text: ({ n, a, p }) => {
        const s = a.data?.stance;
        if (s === "listened") return `${n} calls and says they've been thinking about the evening they sat you down. "I think I said it badly. I think I wanted you to have the thing I didn't."`;
        if (s === "argued") return `${n} brings it up out of nowhere, in the car. "That night. You were right about some of it. I'm not going to say which parts."`;
        return `${n} says, out of the blue, that they always knew you hadn't meant it. "That's allowed, you know. You can tell me things I don't want to hear."${top(p) === "honesty" ? " They seem to mean it." : ""}`;
      },
      choices: ({ n }) => [
        ch("Tell them the truth now", () => out({ text: `You told ${n} what you'd actually been thinking back then. They listened without interrupting, which is the rarest kind of generosity.`, level: 14, moment: { text: "You finally told them what you'd really been feeling.", w: 3, kind: "told_truth" }, outcome: "open" }), { tone: "good" }),
        ch("Smile and leave it", () => out({ text: `You smiled and left it. They squeezed your arm. Some things are better, or at least easier, left where they are.`, level: 2, outcome: "unspoken" })),
      ],
    },
  },
});

// ================================================================== ANCHOR: leaving home

registerArc({
  key: "leavingHome",
  name: "Leaving Home",
  anchor: { from: 18, by: 24 },
  who: (c) => alive(c, ["mother", "father"]).concat(alive(c, ["sibling"]).filter((r) => r.level >= 55)),
  first: "goodbye",
  stages: {
    goodbye: {
      text: ({ n, p, r }) =>
        `The boxes are in the hall. ${n} is trying to look like someone who isn't watching you leave. ${p.fear.startsWith("being the last") || p.fear.startsWith("needing") ? `They keep straightening things that are already straight.` : `They keep offering you things you don't need to take.`} ${r.type === "sibling" ? "The room you shared is going to be very quiet." : "The house is about to be a different size."}`,
      choices: ({ n }) => [
        ch("Promise to call every Sunday", () => out({ text: `You promised, and meant it, and watched ${n}'s whole face change. You'll have to actually do it.`, level: 8, moment: { text: "You promised to call every Sunday.", w: 1, kind: "promised_sunday" }, next: "sunday", wait: [2, 3], data: { promised: true } }), { sublabel: "A promise is a promise" }),
        ch("Leave without a fuss", () => out({ text: `You hugged ${n} like it was nothing and went. You cried in the car, where nobody could count it against you.`, level: 2, next: "sunday", wait: [2, 3], data: { promised: false } })),
        ch("Say what you've been holding in", ({ p }) => out({ text: p.conflict === "confronts" ? `You said it. ${n} said theirs. It was loud, and it was the most honest anyone had been in that house in years. You left on better terms than you'd arrived at.` : `You said it. ${n} went very quiet, the way they do. You left with it hanging in the hall, and it followed you for a while.`, level: p.conflict === "confronts" ? 6 : -10, moment: { text: "You told them what you'd been holding in, the day you left.", w: p.conflict === "confronts" ? 2 : -2, kind: "said_it_leaving" }, next: "sunday", wait: [2, 3], data: { promised: false } }), { tone: "danger" }),
      ],
    },
    sunday: {
      text: ({ n, a, r }) => {
        if (a.data?.promised) return r.level >= 55 ? `It's been a couple of years since you promised ${n} you'd call on Sundays. You've kept most of them. ${n} has a phone-shaped patch of the sofa.` : `It's been a couple of years since you promised ${n} you'd call on Sundays. You've missed more than you'd admit. ${n} hasn't said a word, which is how you know.`;
        return `${n} didn't ask you to call. They never do. It's been a couple of years, and you've been a very good guest in your own family.`;
      },
      choices: ({ n, a }) => [
        ch(a.data?.promised ? "Call now and mean it" : "Call them", () => out({ text: `You called. ${n} answered on the second ring, which means they were holding the phone. You talked about nothing for an hour.`, level: 10, moment: { text: "You called, and kept calling.", w: 2, kind: "kept_calling" }, outcome: "close", apply: (c) => stat(c, "happiness", 2, `Calling ${n}`) }), { tone: "good" }),
        ch(a.data?.promised ? "Admit you let it slip" : "Leave it", () => out({ text: a.data?.promised ? `You admitted it. "I know," said ${n}. "I counted. I didn't say." You both laughed, badly, and agreed to try.` : `You left it. The phone stays where it is.`, level: a.data?.promised ? 2 : -6, moment: a.data?.promised ? { text: "You broke the Sunday promise and said so.", w: -1, kind: "broke_sunday" } : undefined, outcome: a.data?.promised ? "slipped" : "distant" })),
      ],
    },
  },
});

// ================================================================== ANCHOR: the real conversation (partner)

const WANTS: Record<Value, { ask: string; yes: (n: string) => string; apply?: (c: Character, r: Relationship) => void }> = {
  family: { ask: "wants to talk about children. Not as a someday, but as a date", yes: (n) => `You said yes, and it was like putting down something heavy. ${n} cried, then laughed at crying.` },
  money: { ask: "wants to put it all on one table: accounts, debts, the lot, so there's nothing either of you hasn't seen", yes: (n) => `You laid it all out. It was less frightening than the secret of it. ${n} said "good" in a voice that meant something else.` },
  freedom: { ask: "has been offered a chance to live somewhere else, and wants you to come, or to say you won't", yes: (n) => `You said you'd go. ${n} looked at you as if you'd given them a country.` },
  ambition: { ask: "has an offer that would change their life, and would change yours too", yes: (n) => `You said you'd back them. ${n} will remember that on the day it matters.` },
  fun: { ask: `says you've both forgotten how to be silly together, and wants it back`, yes: (n) => `You booked something stupid and wonderful. ${n} hasn't stopped telling people about it.` },
  loyalty: { ask: "asks, quietly, whether you're in this for good or just for now", yes: (n) => `You said for good. It surprised you how little you hesitated. ${n} said, "Okay. Okay." three times.` },
  honesty: { ask: "says there's something they've never said, and they'd like you to go first", yes: (n) => `You said yours. They said theirs. It was smaller than both of you thought, and it was better said.` },
  faith: { ask: "asks whether you'll make something permanent, in front of people who matter", yes: (n) => `You said yes. ${n} held your hand so hard it hurt, and neither of you let go.` },
};

registerArc({
  key: "realTalk",
  name: "The Real Conversation",
  anchor: { from: 21, by: 40 },
  who: (c) => alive(c, ["partner"]).filter((r) => r.level >= 35),
  first: "ask",
  stages: {
    ask: {
      text: ({ n, p }) => `${n} ${WANTS[top(p)].ask}. This isn't a fight; it's worse than that. It's the conversation after which things are either the same or aren't. ${p.conflict === "withdraws" ? `${n} has clearly been working up to it for weeks.` : `You can tell it's been on ${n}'s mind for a long time.`}`,
      choices: ({ n, p }) => [
        ch("Say yes", () => out({ text: WANTS[top(p)].yes(n), level: 14, moment: { text: "You said yes when it counted, and meant it.", w: 4, kind: "said_yes" }, outcome: "committed", apply: (c) => stat(c, "happiness", 5, `Saying yes to ${n}`) }), { tone: "good" }),
        ch("Say not yet", () => out({ text: `You said not yet. ${n} nodded in the way people do when they've heard it before. "Okay," they said. "How long's yet?"`, level: -3, moment: { text: "You told them not yet, and left it open.", w: -1, kind: "not_yet" }, next: "again", wait: [2, 3], data: { dodged: true } })),
        ch("Say no", () => out({ text: `You said no. It wasn't cruel; it was clear. ${n} sat with it for a long time. Then they said, "I'd rather know," and neither of you believed that was true.`, level: -15, moment: { text: "You told them no on the thing that mattered most to them.", w: -3, kind: "said_no" }, next: "patch", wait: [1, 2], data: { dodged: false } }), { tone: "danger" }),
      ],
    },
    again: {
      text: ({ n, p }) => `${n} brings it up again, gently, the way someone does who has already thought about what you'll say. ${top(p) === "family" ? "A few years is a long time for this particular question." : "They've waited as long as they said they would."} "I'm not asking to fight," they say. "I'm asking where this goes."`,
      choices: ({ n, p }) => [
        ch("Say yes, finally", () => out({ text: WANTS[top(p)].yes(n) + " They didn't say they'd waited. They didn't have to.", level: 12, moment: { text: "You said yes, in the end.", w: 3, kind: "yes_late" }, outcome: "committed" }), { tone: "good" }),
        ch("Say you can't", () => out({ text: `You said you couldn't. ${n} stood, then sat down again, then said "okay" in a voice that wasn't okay at all.`, level: -18, moment: { text: "You told them you couldn't, after making them wait.", w: -3, kind: "said_no_late" }, next: "patch", wait: [1, 2] }), { tone: "danger" }),
      ],
    },
    patch: {
      text: ({ n }) => `${n} has been quiet for weeks. Not angry, not anything: the particular stillness of someone who's deciding. You can feel a wall where a door used to be.`,
      choices: ({ n, c, r }) => [
        ch("Suggest counselling", () => out({ text: `You suggested counselling. ${n} said yes before you'd finished. Six months of hard Tuesday evenings later you're closer than you've been in years.`, level: 20, moment: { text: "You fought for it instead of letting it go.", w: 4, kind: "counselling", cat: "Love" }, outcome: "repaired", apply: (cc) => { cc.money -= Math.min(cc.money, 1500); } }), { sublabel: "About $1,500", disabled: c.money < 1500, tone: "good" }),
        ch("Let it ride", () => {
          // a marriage doesn't end because a question went unanswered: it takes a wound, and (maybe) a real decision
          const ends = !r.married && (random() < 0.45 || r.level < 40);
          if (r.married) return out({ text: `You let it ride. It didn't end, and it didn't mend. Something between you went quiet, and stayed that way. ${n} stopped asking.`, level: -6, outcome: "limping", apply: (cc, rr) => { const u = ensureUnion(cc, rr); if (u) { u.close = Math.max(0, u.close - 8); addIssue(rr, "unheard", cc.age, 2, true); if (random() < 0.4 && !(cc.decisions ?? []).some((d) => d.kind === "unApart")) queueDecision(cc, { kind: "unApart", relId: rr.id }); } } });
          return ends
            ? out({ text: `You let it ride. It rode. One morning ${n} said the sentence neither of you wanted to hear, and there wasn't much to argue with.`, moment: { text: "You let it ride until it ended.", w: -3, kind: "let_it_end" }, outcome: "ended", apply: (cc, rr) => { endPartnership(cc, rr); stat(cc, "happiness", -9, `The end with ${n}`); } })
            : out({ text: `You let it ride. It didn't break, and it didn't mend. You're still together, which is a different thing from being all right.`, level: -6, outcome: "limping" });
        }),
        ch("End it", () => out({ text: `You ended it. ${n} took it better than you'd feared, which was somehow worse.`, moment: { text: "You ended it rather than keep going.", w: -2, kind: "ended_it" }, outcome: "ended", apply: (cc, rr) => { endPartnership(cc, rr); stat(cc, "happiness", -7, `Ending it with ${n}`); } }), { tone: "danger" }),
      ],
    },
  },
});

// ================================================================== ANCHOR: something unsaid (a parent)

registerArc({
  key: "unsaid",
  name: "Something Unsaid",
  anchor: { from: 26, by: 62 },
  who: (c) => alive(c, ["mother", "father"]).filter((r) => ageOf(c, r) >= 62),
  first: "told",
  stages: {
    told: {
      text: ({ n, p }) => `${n} is slower than they were. You're doing something ordinary (the dishes, the car, nothing at all) when they say, "Can I tell you something?" You can tell it's been waiting. They ${p.temper === "guarded" ? "don't usually say things like this" : "look at you for a long moment first"}.`,
      choices: ({ n, p }) => [
        ch("Stop and listen", () => out({ text: `You turned the tap off. ${n} told you that they ${p.past}. Then, after a while: "I've never said I'm proud of you. I am. It's not complicated."`, level: 14, moment: { text: `They told you something they'd never told anyone: that they ${p.past}.`, w: 4, kind: "unsaid_told" }, outcome: "heard", data: { told: `${n} once told you that they ${p.past}, and that they were proud of you.` }, apply: (c, rr) => { learn(c, rr, "past"); stat(c, "happiness", 4, `What ${n} said`); } }), { tone: "good" }),
        ch("Ask them straight", () => out({ text: `"What is it?" you said. ${n} told you, haltingly: that they ${p.secret}. They didn't ask you to do anything about it. They just needed it out of the room.`, level: 10, moment: { text: `They finally told you: they ${p.secret}.`, w: 3, kind: "unsaid_secret" }, outcome: "heard", data: { told: `${n} told you the thing they'd never said: that they ${p.secret}.` }, apply: (c, rr) => { learn(c, rr, "secret"); } }), { tone: "good" }),
        ch("Change the subject", () => out({ text: `You changed the subject, gently, the way you do. ${n} let you. They never tried again.`, level: -4, moment: { text: "They tried to tell you something and you steered away.", w: -2, kind: "unsaid_dodged", cat: "Family" }, outcome: "dodged" }), { tone: "danger" }),
      ],
    },
  },
});

// ================================================================== ANCHOR: the reckoning

registerArc({
  key: "reckoning",
  name: "The Reckoning",
  anchor: { from: 62, by: 80 },
  who: (c) => c.relationships.filter((r) => r.alive && !r.hidden && ["child", "partner", "sibling", "friend", "grandchild"].includes(r.type) && r.level >= 40),
  first: "visit",
  stages: {
    visit: {
      text: ({ n, c }) => {
        const near = c.relationships.filter((r) => r.alive && !r.hidden && r.level >= 60 && ["child", "partner", "sibling", "friend", "mother", "father", "grandchild"].includes(r.type));
        const gone = c.relationships.filter((r) => r.alive && !r.hidden && r.level < 25 && ["child", "sibling", "friend", "mother", "father"].includes(r.type));
        const names = (l: typeof near) => l.slice(0, 3).map((r) => r.name.split(" ")[0]).join(", ");
        const lines = [`${n} is sitting across from you, and they ask the kind of question you don't get asked until late: "When you think about it all, who's it been?"`];
        if (near.length) lines.push(`You find yourself counting the people who stayed: ${names(near)}${near.length > 3 ? " and more" : ""}.`);
        if (gone.length) lines.push(`And the ones you don't count, but do: ${names(gone)}.`);
        if (!near.length && !gone.length) lines.push("You count, and the count is shorter than you thought, and truer.");
        return lines.join(" ");
      },
      choices: ({ n, c }) => {
        const regret = (c.memories ?? []).some((m) => m.kind === "told_on" || m.kind === "let_fade" || m.kind === "unsaid_dodged" || m.kind === "ended_it" || m.kind === "let_it_end");
        return [
          ch("Tell them about the ones who stayed", () => out({ text: `You told ${n} about the people who stayed, one by one. It took a long time and neither of you minded. You hadn't known you knew that much about love.`, level: 8, moment: { text: "You told them who it had been.", w: 3, kind: "reckoning_stayed", cat: "Family" }, outcome: "grateful", apply: (cc) => stat(cc, "happiness", 5, "Counting who stayed") }), { tone: "good" }),
          ch(regret ? "Tell them what you'd do differently" : "Tell them you'd do it all again", () => out({ text: regret ? `You told ${n} the one thing you'd change, and then the second. They didn't try to talk you out of either. When you looked up they were crying a little, and so were you.` : `"All of it," you said. And you meant it, and ${n} could tell. That's the kind of thing that stays after you're gone.`, level: 10, moment: { text: regret ? "You told them what you'd do differently." : "You told them you'd live it all again.", w: 3, kind: "reckoning_truth", cat: "Family" }, outcome: regret ? "honest" : "content", apply: (cc) => stat(cc, "happiness", regret ? 2 : 6, "Looking back") }), { tone: "good" }),
          ch("Say it doesn't matter now", () => out({ text: `You said none of it matters now. ${n} didn't believe you, and didn't say so.`, level: -4, outcome: "closed" })),
        ];
      },
    },
  },
});

// ================================================================== PURSUIT: the falling-out

registerArc({
  key: "fallingOut",
  name: "The Falling-Out",
  who: (c) => alive(c, ["friend"]).filter((r) => r.level >= 55 && ageOf(c, r) >= 16),
  weight: (_c, r, p) => 0.5 + (p.conflict === "keeps score" ? 1.2 : 0) + (p.conflict === "confronts" ? 0.8 : 0) + (p.temper === "volatile" ? 0.8 : 0),
  first: "slight",
  stages: {
    slight: {
      text: ({ n, p }) => {
        const what = top(p) === "honesty" ? `told someone something you'd said in confidence, "because it was true"` : top(p) === "money" ? `quietly turned down a thing you'd asked them for, and not told you why` : top(p) === "ambition" ? `taken credit for something that was really both of yours` : top(p) === "fun" ? `cancelled on you for the third time, with a better offer` : `gone to someone else first with news they should have brought to you`;
        return `You find out that ${n} has ${what}. It isn't the biggest thing anyone has ever done. It's the size of the hole it makes in how you saw them.`;
      },
      choices: ({ n, p }) => [
        ch("Tell them how it landed", () => {
          const ok = p.conflict !== "keeps score" || random() < 0.4;
          return ok
            ? out({ text: `You told ${n} exactly how it landed. They didn't defend it. "You're right," they said. It cost them something to say it.`, level: 10, moment: { text: "You told them it hurt, and they listened.", w: 3, kind: "fallingout_fixed" }, outcome: "fixed" })
            : out({ text: `You told ${n}. They said "okay" in a voice that told you it was not okay and would not be brought up again, only kept.`, level: -8, moment: { text: "You said it, and they kept score.", w: -2, kind: "fallingout_cold" }, next: "silence", wait: [2, 3] });
        }, { tone: "good" }),
        ch("Say nothing", () => out({ text: `You said nothing. It sat there. After a while you stopped being the person who'd say something.`, level: -12, moment: { text: "You swallowed it and it showed.", w: -1, kind: "fallingout_swallow" }, next: "silence", wait: [2, 3] })),
        ch("Cut them off", () => out({ text: `You cut ${n} off in one clean sentence. It felt like winning for about a week.`, level: -30, moment: { text: "You ended the friendship over it.", w: -3, kind: "fallingout_cut" }, next: "silence", wait: [3, 5], data: { cut: true }, apply: (_c, r) => { if (p.conflict === "keeps score") makeRival(r, _c, `${r.name.split(" ")[0]} hasn't forgiven the way it ended.`); } }), { tone: "danger" }),
      ],
    },
    silence: {
      text: ({ n, a }) => (a.data?.cut ? `It's been years since you cut ${n} off. Someone mentioned them at a party and you realised you'd been carrying the sentence ever since.` : `${n} and you haven't properly spoken in a couple of years. Not enemies. Just two people politely not saying it.`),
      choices: ({ n, r, p }) => [
        ch(`Reach out first`, () => {
          const works = r.level >= 15 && (p.conflict !== "keeps score" || random() < 0.6);
          return works
            ? out({ text: `You wrote one honest paragraph. ${n} replied within the hour: "I've been waiting for someone to go first." You met for coffee, and it was awkward for ten minutes, and fine after that.`, level: 28, moment: { text: "You went first, years later, and it was enough.", w: 4, kind: "fallingout_reconciled", cat: "Love" }, outcome: "reconciled", apply: (c) => stat(c, "happiness", 4, `Making up with ${n}`) })
            : out({ text: `You wrote one honest paragraph. ${n} didn't reply. It's possible they never saw it. It's possible they did.`, level: -2, moment: { text: "You reached out and heard nothing back.", w: -1, kind: "fallingout_silent" }, outcome: "lost" });
        }, { tone: "good" }),
        ch("Leave it", () => out({ text: `You left it. ${n} became a story you tell, and then a story you stop telling.`, level: -8, outcome: "lost" })),
      ],
    },
  },
});

// ================================================================== PURSUIT: the favour (pays off in your career)

registerArc({
  key: "favour",
  name: "The Favour",
  who: (c) => c.relationships.filter((r) => r.alive && ["friend", "sibling"].includes(r.type) && r.level >= 45 && ageOf(c, r) >= 20),
  weight: (c, r, p) => (c.age >= 22 ? 0.7 : 0) + (p.values.includes("ambition") ? 0.8 : 0) + (p.values.includes("loyalty") ? 0.4 : 0) + (p.values.includes("money") ? 0.5 : 0),
  first: "ask",
  stages: {
    ask: {
      text: ({ n, p, c }) => {
        const ask = p.values.includes("money") ? `a couple of thousand, only for a few months, "I'll have it back before you notice"` : p.values.includes("ambition") ? `you to put their name in front of someone who matters, "just a word, you don't have to vouch for me"` : `you to be there on a day that matters to them, and to say a few words`;
        return `${n} asks you for ${ask}. They haven't asked you for anything in years, which is why you can tell what it costs them.`;
      },
      choices: ({ n, c, p }) => {
        const wantsMoney = p.values.includes("money");
        return [
          ch(wantsMoney ? "Lend it, no questions" : "Do it, whatever it takes", () => out({ text: wantsMoney ? `You lent ${n} the money. They hugged you and promised, again, that it would be back before you noticed.` : `You did it. It took an afternoon, a favour of your own and some of your pride. ${n} said "I owe you" and you both knew they meant it.`, level: 12, moment: { text: "You came through when they asked.", w: 3, kind: "favour_yes" }, next: "paid", wait: [2, 5], data: { did: true }, apply: (cc, rr) => { if (wantsMoney) { const amt = Math.min(cc.money, 2000); cc.money -= amt; rr.ledger = (rr.ledger ?? 0) + amt; } } }), { sublabel: wantsMoney ? "$2,000" : undefined, disabled: wantsMoney && c.money < 2000, tone: "good" }),
          ch("Say you'll think about it", () => out({ text: `You said you'd think about it. ${n} said that was fine, in the voice of someone who understands exactly what "I'll think about it" means.`, level: -5, moment: { text: "You said you'd think about it when they asked for help.", w: -1, kind: "favour_maybe" }, outcome: "maybe" })),
          ch("Say no", () => out({ text: `You said no. ${n} nodded, said it was fine, and you spent a week going over whether it was.`, level: -12, moment: { text: "You said no when they finally asked for help.", w: p.conflict === "keeps score" ? -3 : -2, kind: "favour_no" }, outcome: "refused" }), { tone: "danger" }),
        ];
      },
    },
    paid: {
      text: ({ n, c, p }) => (p.values.includes("ambition") || p.values.includes("loyalty") ? `${n} has been quiet for a while, then turns up with news: they've been talking about you to someone. "I mentioned your name to a person at work. They want to meet you. I didn't promise anything, I just said you were the best I know."` : `${n} turns up on your doorstep with an envelope, and a story about how it took longer than they'd hoped. "I told you I'd come through."`),
      choices: ({ n, p, r }) => {
        const word = p.values.includes("ambition") || p.values.includes("loyalty");
        return [
          ch(word ? "Take the introduction" : "Take the envelope", () => word
            ? out({ text: `You went and met the person. It wasn't a job, it was a conversation that might become one, which is how the good ones start. Someone you trust put in a word for you.`, level: 8, moment: { text: `${n} put in a word for you, and it counted.`, w: 3, kind: "favour_paid", cat: "Work" }, outcome: "paid", apply: (cc) => { cc.wordFor = { from: n, until: cc.age + 2 }; cc.network = Math.min(100, (cc.network ?? 0) + 8); } })
            : out({ text: `You took the envelope. It was exactly the amount, and it came with an apology you didn't need.`, level: 8, moment: { text: `${n} paid you back, in full, and said thank you.`, w: 3, kind: "favour_paid", cat: "Money" }, outcome: "paid", apply: (cc, rr) => { const amt = Math.min(rr.ledger ?? 0, 2000); if (amt > 0) { cc.money += amt; rr.ledger = (rr.ledger ?? 0) - amt; } } }), { tone: "good" }),
          ch("Tell them to keep it", () => out({ text: `You told ${n} to keep it. They thanked you in the voice of someone who'll remember you said that for the rest of their life.`, level: 16, moment: { text: "You told them to keep it.", w: 4, kind: "favour_waived", cat: "Love" }, outcome: "gift", apply: (_c, rr) => { rr.ledger = 0; } })),
        ];
      },
    },
  },
});

// quiet export to keep unused-helper lints honest
export const ARC_KEYS = ["bestFriend", "theTalk", "leavingHome", "realTalk", "unsaid", "reckoning", "fallingOut", "favour"] as const;
void arcDoneWith; void arcsOf; void hasMem; void money;
