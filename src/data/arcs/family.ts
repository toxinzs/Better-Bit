import type { Character, Relationship } from "../../types";
import { endPartnership } from "../../engine/affair";
import { registerArc, type ArcChoice, type ArcOutcome } from "../../engine/arcs";
import { changeStat } from "../../engine/stats";
import { random } from "../../engine/rng";
import { ageOf } from "../../engine/people";
import { couplePossible } from "../../engine/intimacy";
import { kidsStance, setPlan, adoptChild, youngChildren, partnerOf } from "../../engine/family";
import { tryConception } from "../../engine/activities";
import { livingIndex, inflation } from "../../engine/where";
import { clamp } from "../../engine/util";
import type { Value } from "../../engine/persona";

// Love and family arcs (love & family slice): moving in, meeting their people, THE conversation
// about kids, what happens when it doesn't happen, adoption, and the first year as parents. Each
// leans on who the partner is (engine/persona.ts) and on what the two of you decided.

const out = (o: ArcOutcome): ArcOutcome => o;
const ch = (label: string, run: ArcChoice["run"], extra: Partial<ArcChoice> = {}): ArcChoice => ({ label, run, ...extra });
const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const scale = (c: Character) => livingIndex(c.originRegion) * inflation(c);
const alive = (c: Character, types: string[]) => c.relationships.filter((r) => r.alive && types.includes(r.type));
const stat = (c: Character, k: "happiness" | "smarts" | "health" | "looks", d: number, why: string) => changeStat(c, k, d, why);
const years = (c: Character, r: Relationship) => c.age - (r.met ?? c.age);
const hasKids = (c: Character) => c.relationships.some((r) => r.type === "child" && r.alive && r.status !== "placed");

function endIt(c: Character, r: Relationship): void {
  endPartnership(c, r, false);
}

// ================================================================== moving in together

registerArc({
  key: "moveIn",
  name: "Moving In",
  who: (c) => alive(c, ["partner"]).filter((r) => !r.married && !r.engaged && r.level >= 55 && years(c, r) >= 1 && c.age >= 19 && ageOf(c, r) >= 19),
  weight: (c, r) => (r.level >= 65 ? 3 : 1.5),
  first: "ask",
  stages: {
    ask: {
      text: ({ n, p }) => {
        const keen = p.values.includes("family") || p.values.includes("loyalty");
        const wary = p.values.includes("freedom") || p.temper === "guarded";
        return `${n} has been leaving more and more things at yours. Today there's a toothbrush in your bathroom that you didn't put there. ${keen ? `${n} brings it up warmly: it makes sense, doesn't it, with all the nights already spent together.` : wary ? `${n} mentions it sideways, ready to laugh it off if you flinch.` : `${n} asks whether it might be time.`}`;
      },
      choices: ({ n, p }) => [
        ch("Move in together", () => out({ text: `You moved in together. Two toothbrushes, one very small bathroom shelf, and a long first week of finding out where everything goes. ${n} ${p.quirk}, which you'd somehow never noticed from a distance.`, level: 8, moment: { text: "You moved in together.", w: 3, kind: "moved_in" }, next: "habits", wait: [1, 1], apply: (c) => { c.stress = clamp((c.stress ?? 25) + 3); c.money += Math.round(300 * scale(c)); } }), { sublabel: "Share the rent", tone: "good" }),
        ch("Suggest a few nights a week first", () => out({ text: `You suggested a few nights a week instead. ${n} said that was fair, and meant most of it.`, level: 3, next: "ask", wait: [1, 2] }), { sublabel: "A middle path" }),
        ch("Say you're not ready", () => {
          const hurt = p.values.includes("family") || p.values.includes("loyalty");
          return out({ text: `You said you weren't ready. ${n} ${hurt ? "nodded slowly, and the toothbrush quietly went back home." : "shrugged and said that was fine, and mostly it was."}`, level: hurt ? -6 : -2, moment: { text: "You said you weren't ready to move in.", w: hurt ? -2 : -1, kind: "not_ready_move" }, outcome: "declined" });
        }),
      ],
    },
    habits: {
      text: ({ n, p }) => `A year of living together. The big things turned out to be fine. It's the small ones that get you. ${n} ${p.quirk}, and tonight, for no reason, it's the thing you can't get past.`,
      choices: ({ n }) => [
        ch("Laugh it off", () => out({ text: `You laughed. ${n} laughed too, a half-second late with relief. It turned into one of those things you tell people about later.`, level: 6, outcome: "easy" })),
        ch("Have the conversation", () => out({ text: `You said it straight. It was an awkward twenty minutes and then it was done, and you both knew a little more about how to be in the same room.`, level: 8, moment: { text: "You worked something out the grown-up way.", w: 2, kind: "worked_out" }, outcome: "worked" }), { tone: "good" }),
        ch("Say nothing and stew", () => out({ text: `You said nothing. It sat in the flat with you for weeks, a small cold thing. ${n} could feel it and didn't know what it was.`, level: -6, moment: { text: "You let something small harden between you.", w: -1, kind: "stewed" }, outcome: "stewed" })),
      ],
    },
  },
});

// ================================================================== meeting their people

const FAMILY_SEAT: Record<Value, string> = {
  family: "The whole family is coming. You have been told this three times.",
  loyalty: "Sunday lunch is a standing thing and everyone is expected. You're being let in on a tradition.",
  ambition: "Dinner is at a restaurant with a dress code, and the first question will be about your career.",
  money: "They're careful people. The bill will be examined, and so, quietly, will you.",
  freedom: "It's a barbecue in a garden, nobody is in charge, and you're handed a drink the moment you arrive.",
  honesty: "They don't do small talk. Expect to be asked what you actually think.",
  fun: "Their house is loud. Someone has already put a drink in your hand and a song on.",
  faith: "Grace is said before the meal, and you can feel them noticing whether you join in.",
};

registerArc({
  key: "meetThem",
  name: "Meeting Their People",
  who: (c) => alive(c, ["partner"]).filter((r) => !r.married && r.level >= 50 && years(c, r) >= 1 && ageOf(c, r) >= 18),
  weight: (c, r) => (r.level >= 60 ? 2.2 : 1),
  first: "invite",
  stages: {
    invite: {
      text: ({ n, p }) => `${n} has been quietly nervous all week, and today it comes out: ${n} would like you to meet the family. ${FAMILY_SEAT[p.values[0]]}`,
      choices: ({ n }) => [
        ch("Go, and make an effort", () => out({ text: `You dressed carefully, brought something thoughtful and asked real questions. They watched you the whole time, and by dessert someone said "so, you'll come again". ${n} squeezed your knee under the table.`, level: 9, moment: { text: "You met their family and were let in.", w: 3, kind: "met_family" }, outcome: "welcomed", apply: (c) => stat(c, "happiness", 3, "Being welcomed") }), { tone: "good" }),
        ch("Go as you are", ({ n: nn, p }) => {
          const lands = p.values[0] === "honesty" || p.values[0] === "freedom" || p.values[0] === "fun" || random() < 0.45;
          return lands
            ? out({ text: `You were exactly yourself, and it worked better than trying would have. By the end ${nn}'s family was laughing at your jokes.`, level: 8, moment: { text: "You met their family as yourself, and it landed.", w: 2, kind: "met_family" }, outcome: "welcomed", apply: (c) => stat(c, "happiness", 2, "Being liked as you are") })
            : out({ text: `You were exactly yourself, which, with this family, was a risk. There was a long quiet at the table. ${nn} says it was fine, in the tone of someone who is working on believing it.`, level: -3, moment: { text: "You met their family and it was stiff.", w: -1, kind: "met_family_stiff" }, outcome: "stiff" });
        }),
        ch("Find a reason not to go", () => out({ text: `You found a reason. ${n} said it was fine. It wasn't, quite, and you could hear that for weeks.`, level: -8, moment: { text: "You dodged meeting their family.", w: -2, kind: "dodged_family" }, outcome: "dodged" }), { tone: "danger" }),
      ],
    },
  },
});

// ================================================================== ANCHOR: the talk about kids

registerArc({
  key: "kidsTalk",
  name: "The Question of Kids",
  anchor: { from: 24, by: 41 },
  who: (c) => alive(c, ["partner"]).filter((r) => r.level >= 50 && ageOf(c, r) >= 20 && !hasKids(c) && !c.familyPlan),
  first: "ask",
  stages: {
    ask: {
      text: ({ r, n }) => {
        const { stance, why } = kidsStance(r);
        const opener = stance === "wants" ? `${n} says it plainly: ${n} would like children, and soon enough that it matters. (${n} ${why}.)` : stance === "doesnt" ? `${n} says it gently, because it matters to say it now: ${n} doesn't see children in the picture. (${n} ${why}.)` : `${n} asks where you stand on children, because it's been on ${n}'s mind. (${n} ${why}.)`;
        return `It was always going to come up. You're making dinner when ${n} puts down the knife and turns around. ${opener} Then, quietly: "What about you?"`;
      },
      choices: ({ c, r, n }) => {
        const { stance } = kidsStance(r);
        const able = couplePossible(c, r);
        // what the two of you land on, from what they want and what you say
        const landed = (say: "want" | "maybe" | "dont"): ArcOutcome => {
          if (say === "want" && stance === "wants")
            return out({ text: `"I want them too." The two of you stood in the kitchen with the dinner going cold, grinning like idiots. ${able ? `You agreed to start soon.` : `There are other ways to build a family and you agreed to look into them.`}`, level: 14, moment: { text: "You both wanted children, and said so.", w: 4, kind: "kids_agreed" }, outcome: "aligned", apply: (cc, rr) => { setPlan(cc, able ? "trying" : "adopt", rr); stat(cc, "happiness", 6, "Wanting the same thing"); } });
          if (say === "want" && stance === "open")
            return out({ text: `You said you wanted them. ${n} thought for a while, and then said "...I think I do too. Let's not rush it." You agreed to wait a couple of years and see.`, level: 8, moment: { text: "You said you wanted children, and they came round.", w: 2, kind: "kids_later" }, outcome: "later", apply: (cc, rr) => setPlan(cc, "later", rr) });
          if (say === "want" && stance === "doesnt") return out({ text: `You said you wanted them. ${n} went very still. "I'm so sorry," ${n} said. "I love you. And I don't."`, level: -10, next: "split", data: { you: "want" } });
          if (say === "maybe" && stance === "wants") return out({ text: `You said maybe, someday. ${n} nodded the way people do when they hear "someday" and plan around "maybe". "Not forever, though," ${n} said, gently.`, level: -2, outcome: "later", apply: (cc, rr) => setPlan(cc, "later", rr) });
          if (say === "maybe") return out({ text: `You said maybe, someday, and ${n} said that sounded right. It's a conversation you can come back to, and you both felt lighter for having had it.`, level: 5, outcome: "open", apply: (cc, rr) => setPlan(cc, "open", rr) });
          if (say === "dont" && stance === "wants") return out({ text: `You said you didn't want children. ${n} nodded, slowly, as if the floor had moved a little. "Okay," ${n} said. "Okay."`, level: -10, next: "split", data: { you: "dont" } });
          return out({ text: `You said you didn't want children. ${n} laughed with relief. "Thank god." You spent the rest of the evening planning a future with no school runs in it.`, level: 10, moment: { text: "You both knew you didn't want children.", w: 3, kind: "kids_never" }, outcome: "never", apply: (cc, rr) => { setPlan(cc, "never", rr); stat(cc, "happiness", 3, "Being on the same page"); } });
        };
        return [
          ch(`"I want kids too"`, () => landed("want"), { tone: "good", sublabel: able ? "Start a family" : "There are other ways in" }),
          ch(`"Maybe someday"`, () => landed("maybe"), { sublabel: "Leave it open" }),
          ch(`"I don't want children"`, () => landed("dont"), { sublabel: "Be honest", tone: "danger" }),
          ch("Change the subject", () => out({ text: `You said the dinner was getting cold. ${n} let it go, which was kind and also meant the question hadn't gone anywhere.`, level: -3, outcome: "dodged" })),
        ];
      },
    },
    split: {
      text: ({ n, a }) => {
        const mine = a.data?.you === "want";
        return `The next days are quiet. This is the one thing you can't half-do or compromise on, and you both know it. ${mine ? `You want them, and ${n} doesn't.` : `${n} wants them, and you don't.`} Neither of you is wrong, which is the problem.`;
      },
      choices: ({ n, a }) => {
        const mine = a.data?.you === "want";
        return [
          ch(mine ? "Let it go; a life with them matters more" : "Say yes, for them", () => out({ text: mine ? `You let the idea of children go. It cost you something, and you grieved it privately, and ${n} knew and was grateful and sad.` : `You said yes. You didn't entirely mean it, and you were ready to learn to. ${n} cried with relief, and you held ${n} and hoped it was true.`, level: mine ? 4 : 6, moment: { text: mine ? "You gave up the idea of children for them." : "You agreed to children you weren't sure of, for them.", w: mine ? 3 : 2, kind: "kids_gave_in" }, outcome: mine ? "never" : "later", apply: (cc, rr) => { stat(cc, "happiness", mine ? -6 : -3, "A compromise that cost something"); setPlan(cc, mine ? "never" : "later", rr); } })),
          ch("Hold your ground", () => out({ text: `You held your ground, and so did ${n}. For months you were polite and careful. It's hard to stay together on a disagreement that has a deadline.`, level: -12, moment: { text: "Neither of you would move on children.", w: -3, kind: "kids_stalemate" }, outcome: "stalemate", next: "last", wait: [1, 2] }), { tone: "danger" }),
          ch("Part ways", () => out({ text: `You ended it. It was gentle and awful and entirely without villains. You both cried in the car afterwards.`, moment: { text: "You ended it because you wanted different lives.", w: -3, kind: "kids_parted" }, outcome: "parted", apply: (cc, rr) => { endIt(cc, rr); stat(cc, "happiness", -10, "An ending nobody wanted"); } }), { tone: "danger" }),
        ];
      },
    },
    last: {
      text: ({ n }) => `You and ${n} have been circling it for a year. It's not an argument any more; it's weather. ${n} says, kindly and finally, that ${n} can't keep waiting for either of you to change.`,
      choices: ({ n }) => [
        ch("Stay, and accept what it means", () => out({ text: `You stayed. You and ${n} made a quiet peace with what you were choosing, and with what you weren't.`, level: 3, outcome: "settled", apply: (cc, rr) => { setPlan(cc, "never", rr); stat(cc, "happiness", -3, "A decision made"); } })),
        ch("Let them go", () => out({ text: `You let ${n} go, and ${n} let you. It was the last kind thing you could do for each other.`, moment: { text: "You let each other go.", w: -2, kind: "kids_parted" }, outcome: "parted", apply: (cc, rr) => { endIt(cc, rr); stat(cc, "happiness", -9, "Letting go"); } }), { tone: "danger" }),
      ],
    },
  },
});

// ================================================================== when it doesn't happen

registerArc({
  key: "notHappening",
  name: "Trying",
  who: (c) => alive(c, ["partner"]).filter((r) => c.familyPlan?.plan === "trying" && c.familyPlan.tried >= 2 && !c.pregnancy && !hasKids(c)),
  weight: () => 6,
  first: "talk",
  stages: {
    talk: {
      text: ({ n, p }) => `Two years. Nobody says it, but the calendar says it for you. ${p.conflict === "withdraws" ? `${n} has gone quiet in a way you recognise.` : p.conflict === "confronts" ? `${n} finally says it out loud: "Something's not right. Is it?"` : `${n} has started to change the subject whenever a baby comes up.`} There's grief in the room, and also, somewhere underneath, the old question of whether either of you is to blame. Neither of you is.`,
      choices: ({ c, n }) => {
        const cost = Math.round(400 * scale(c));
        return [
          ch("Keep trying, and be kind to each other", () => out({ text: `You decided to give it another year and to be gentle with each other. ${n} said thank you for saying "we" and not "you".`, level: 6, next: "talk", wait: [1, 1], outcome: "waited" })),
          ch("See a specialist", () => out({ text: `You and ${n} went together. The tests found nothing dramatic, only the usual story of timing and odds. The doctor laid out what's possible, and for the first time in a while it felt like having a plan.`, level: 5, next: "options", wait: [0, 1], apply: (cc) => { cc.money = Math.max(0, cc.money - cost); } }), { sublabel: `About ${money(cost)}`, disabled: c.money < cost, tone: "good" }),
          ch("Look into adoption", () => out({ text: `You said what both of you had been thinking: there is more than one way to have a family. ${n} reached across the table and didn't let go for a long time.`, level: 8, moment: { text: "You chose to grow your family another way.", w: 3, kind: "chose_adoption" }, outcome: "adopt", apply: (cc, rr) => setPlan(cc, "adopt", rr) }), { tone: "good" }),
          ch("Stop trying, just the two of you", () => out({ text: `You stopped. It was a relief and a grief, in that order and then the other way round. You've started travelling more, and you're allowed to love a quiet house.`, level: 4, moment: { text: "You stopped trying and chose each other.", w: 2, kind: "stopped_trying" }, outcome: "two", apply: (cc, rr) => { setPlan(cc, "never", rr); stat(cc, "happiness", -2, "A closed door"); } })),
        ];
      },
    },
    options: {
      text: ({ n }) => `The specialist's office has a box of tissues on every surface and a poster of a sunrise. The options are real, and so are the prices. ${n} is holding your hand a little too tightly.`,
      choices: ({ c, n }) => {
        const ivf = Math.round(15000), ins = 3500;
        const tryIt = (m: "ivf" | "insemination", label: string, price: number): ArcChoice =>
          ch(label, ({ c: cc, r: rr }) => {
            // the real procedure runs now; what comes back decides what happens next
            tryConception(cc, m);
            const worked = !!cc.pregnancy;
            return worked
              ? out({ text: `The call comes on a Tuesday. ${n} is crying before you've said a word: it worked. You're going to be parents, and the baby arrives next year.`, level: 14, moment: { text: "It finally worked, after all the waiting.", w: 4, kind: "ivf_worked", cat: "Family" }, outcome: "worked", apply: (c2, r2) => setPlan(c2, "open", r2) })
              : out({ text: `The call comes on a Tuesday. It hasn't worked this time. ${n} says "okay" in a voice you'll remember, and you hold each other on the kitchen floor. There's still the choice of whether to go again.`, level: 4, next: "options", wait: [1, 1] });
          }, { sublabel: money(price), disabled: c.money < price });
        void n;
        return [
          tryIt("ivf", "IVF", ivf),
          tryIt("insemination", "Insemination", ins),
          ch("Adopt instead", () => out({ text: `You stopped the treatments. It was the right decision, and it still took a week to be sure of it.`, level: 5, outcome: "adopt", apply: (cc, rr) => setPlan(cc, "adopt", rr) })),
          ch("Stop here", () => out({ text: `You and ${n} walked out into the car park, and sat in the car for a long time without starting it. Then you went home and made tea.`, level: 3, outcome: "two", apply: (cc, rr) => setPlan(cc, "never", rr) })),
        ];
      },
    },
  },
});

// ================================================================== adoption

registerArc({
  key: "adoptionPath",
  name: "Adoption",
  who: (c) => alive(c, ["partner"]).filter((r) => c.familyPlan?.plan === "adopt" && !c.pregnancy),
  weight: () => 6,
  first: "agency",
  stages: {
    agency: {
      text: ({ n }) => `The agency's waiting room has a fish tank and a pile of old magazines. There are forms, and then more forms, and a social worker who is much kinder than you expected. ${n} fills in the box that says "why".`,
      choices: ({ c, n }) => {
        const infant = Math.round(12000 * scale(c)), older = Math.round(3000 * scale(c));
        return [
          ch("Adopt an infant", () => out({ text: `You chose an infant adoption. It's a long wait, with a lot of hope and a lot of paperwork.`, level: 3, next: "match", wait: [1, 2], data: { kind: "infant" }, apply: (cc) => { cc.money = Math.max(0, cc.money - infant); } }), { sublabel: money(infant), disabled: c.money < infant }),
          ch("Adopt an older child", () => out({ text: `You and ${n} chose to adopt an older child, one who is already somebody. The social worker looked at the two of you for a long moment and smiled.`, level: 5, next: "match", wait: [1, 1], data: { kind: "older" }, apply: (cc) => { cc.money = Math.max(0, cc.money - older); } }), { sublabel: money(older), disabled: c.money < older, tone: "good" }),
          ch("Not now", () => out({ text: `You went home with the folder and put it on a shelf. It will still be there.`, outcome: "paused", apply: (cc, rr) => setPlan(cc, "open", rr) })),
        ];
      },
    },
    match: {
      text: ({ n, a }) => (a.data?.kind === "older" ? `The call comes: there's a child. Seven, quiet, fond of anything with wheels. The social worker says ${n} and you could meet them this week.` : `The call comes in the middle of a very ordinary Tuesday. There's a baby. A newborn, born three days ago. ${n} is already reaching for the car keys.`),
      choices: ({ n, a }) => [
        ch("Say yes", ({ c }) => {
          const kind = a.data?.kind === "older" ? "older" : "infant";
          return out({ text: kind === "older" ? `You met them on a Thursday. They watched you for an hour and then, without a word, handed you a toy car. They came home with you on a Saturday, with one bag.` : `You brought a baby home. You and ${n} stood in the nursery and said nothing for a long time, because there wasn't anything big enough.`, level: 14, moment: { text: "A child joined your family.", w: 5, kind: "adopted_child", cat: "Family" }, next: "settle", wait: [1, 1], apply: (cc, rr) => { adoptChild(cc, kind, rr); stat(cc, "happiness", 14, "A new child"); setPlan(cc, "open", rr); } });
        }, { tone: "good" }),
        ch("Ask for time", () => out({ text: `You asked for time. The agency said they understood, and you could tell they'd heard it before.`, level: -2, outcome: "waited", apply: (cc, rr) => setPlan(cc, "open", rr) })),
      ],
    },
    settle: {
      text: ({ n, a }) => (a.data?.kind === "older" ? `It's been a year. The first months were hard: doors shut hard, food not eaten, a boy testing whether you'd stay. Last week he fell asleep on the sofa between you and ${n}.` : `It's been a year. The baby has grown into a person who laughs at the dog and refuses to wear socks. Some days you forget there was ever a time you didn't have them.`),
      choices: ({ n }) => [
        ch("Be patient, always", () => out({ text: `You were patient in the way that costs something. It showed. ${n} said it was the thing about you that made ${n} fall in love with you again.`, level: 8, outcome: "settled", apply: (cc) => stat(cc, "happiness", 5, "Becoming a family") }), { tone: "good" }),
        ch("Set clear routines", () => out({ text: `You set routines: bedtime, breakfast, one story. It was dull and it worked. The house got quieter, and everyone got happier.`, level: 5, outcome: "settled", apply: (cc) => stat(cc, "happiness", 3, "A calmer house") })),
      ],
    },
  },
});

// ================================================================== the first year

registerArc({
  key: "newParents",
  name: "The First Year",
  who: (c) => alive(c, ["partner"]).filter(() => youngChildren(c).length > 0),
  weight: () => 5,
  first: "nights",
  stages: {
    nights: {
      text: ({ n }) => `It's three in the morning, and you and ${n} are both awake. There's a small voice down the hall with a very clear opinion. This has been the schedule for a while, and the two of you are coming apart at the seams in an affectionate way.`,
      choices: ({ c, n }) => {
        const nurse = Math.round(2500 * scale(c));
        return [
          ch("Split the nights fairly", () => out({ text: `You made a rota on the fridge door, and for once the grown-up solution actually worked. You were both tired, and you were tired together.`, level: 7, moment: { text: "You got through the sleepless year as a team.", w: 3, kind: "team_nights" }, outcome: "team", apply: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 3); } }), { tone: "good" }),
          ch("Take the nights yourself", () => out({ text: `You took the nights, because ${n} had work and you could. You aged ten years and were the best version of yourself. ${n} noticed, and said so, and it helped.`, level: 3, moment: { text: "You carried the nights so they could sleep.", w: 2, kind: "took_nights" }, outcome: "carried", apply: (cc) => { cc.stress = clamp((cc.stress ?? 25) + 8); stat(cc, "health", -3, "Sleepless nights"); } })),
          ch("Pay for a night nurse", () => out({ text: `You paid for help. It felt like cheating for a week, and then it felt like a sensible adult decision, and then you slept for nine hours and nearly cried.`, level: 4, outcome: "helped", apply: (cc) => { cc.money = Math.max(0, cc.money - nurse); cc.stress = clamp((cc.stress ?? 25) - 6); } }), { sublabel: money(nurse), disabled: c.money < nurse }),
        ];
      },
    },
  },
});
