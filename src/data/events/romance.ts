import { LifeEvent } from "../../types";
import { clamp } from "../../engine/util";
import { partner, hasPartner } from "./helpers";
import { addPerson } from "../../engine/people";
import { courting, friendsToIntroduce, meetSomeoneEvent, setUpByFriend } from "../../engine/dating";
import { buildPregnancyEvent, couplePossible, partnerParty, playerParty } from "../../engine/intimacy";
import { randomInt } from "../../engine/util";

import { random } from "../../engine/rng";
import { tempter, temptationEvent } from "../../engine/casual";
import { endPartnership } from "../../engine/affair";

let lastDivorce = "";
export const ROMANCE_EVENTS: LifeEvent[] = [
  {
    id: "met-someone",
    minAge: 18,
    maxAge: 40,
    weight: 3,
    condition: (c) => !hasPartner(c) && courting(c).length < 2,
    text: () => "Somebody catches your eye.",
    choices: [
      { label: "Take a look", effect: (c) => meetSomeoneEvent(c, "chance", ["At a friend's party,", "In the queue for coffee,", "On the train,", "At the gym,", "At a wedding you only half wanted to attend,"][Math.floor(random() * 5)]) },
    ],
  },
  {
    id: "blind-date",
    minAge: 19,
    maxAge: 45,
    weight: 0.6,
    condition: (c) => !hasPartner(c) && friendsToIntroduce(c).length > 0 && courting(c).length < 2,
    text: (c) => `${friendsToIntroduce(c)[0]?.name.split(" ")[0] ?? "A friend"} wants to set you up with someone. "Trust me," they say. That has never once been a good sign.`,
    choices: [
      { label: "Go on the date", effect: (c) => { const f = friendsToIntroduce(c)[0]; return f ? setUpByFriend(c, f) : null; } },
      { label: "Cancel last minute", effect: (c) => { c.stats.happiness = clamp(c.stats.happiness - 1); const f = friendsToIntroduce(c)[0]; if (f) f.level = clamp(f.level - 3); } },
    ],
  },
  {
    id: "date-night",
    minAge: 18,
    maxAge: 70,
    weight: 1.4,
    condition: (c) => hasPartner(c),
    text: () => "Your partner wants to plan something special together this weekend.",
    choices: [
      {
        label: "Plan a real date night",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level + 8);
          c.money = Math.max(0, c.money - 150);
          c.stats.happiness = clamp(c.stats.happiness + 5);
        },
      },
      {
        label: "Cancel, you're tired",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level - 8);
        },
      },
    ],
  },
  {
    id: "cheating-temptation",
    minAge: 19,
    maxAge: 60,
    weight: 0.5,
    condition: (c) => hasPartner(c) && tempter(c) !== null,
    text: (c) => `${tempter(c)?.name.split(" ")[0] ?? "Someone"} has been paying you more attention than ${hasPartner(c) ? "a person with a partner at home" : "anyone"} should enjoy. You can feel where it's heading.`,
    choices: [
      { label: "Hear them out", sublabel: "You know how this can go", tone: "danger", effect: (c) => temptationEvent(c) ?? undefined },
      {
        label: "Keep your distance",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level + 3);
          c.stats.happiness = clamp(c.stats.happiness + 2);
        },
        resultText: () => "You found a reason to be somewhere else, and kept finding it. It faded.",
      },
    ],
  },
  {
    id: "breakup",
    minAge: 18,
    maxAge: 60,
    weight: 0.5,
    condition: (c) => {
      const p = partner(c);
      return p !== undefined && !p.married && p.level < 35;
    },
    text: () => "Things with your partner have felt off for a while now. It's not working.",
    choices: [
      {
        label: "Break up",
        effect: (c) => {
          const p = partner(c);
          if (p) p.type = "ex";
          c.stats.happiness = clamp(c.stats.happiness - 10);
        },
      },
      {
        label: "Try to fix it",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level + 15);
        },
      },
    ],
  },
  {
    id: "anniversary",
    minAge: 23,
    maxAge: 90,
    weight: 1,
    condition: (c) => {
      const p = partner(c);
      return p !== undefined && p.married === true;
    },
    text: () => "Your anniversary is coming up.",
    choices: [
      {
        label: "Make it special",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level + 6);
          c.money = Math.max(0, c.money - 200);
          c.stats.happiness = clamp(c.stats.happiness + 5);
        },
      },
      {
        label: "Let it slide this year",
        effect: (c) => {
          const p = partner(c);
          if (p) p.level = clamp(p.level - 10);
        },
      },
    ],
  },
  {
    id: "unplanned-pregnancy",
    minAge: 18,
    maxAge: 42,
    weight: 0.3,
    // only where a baby is actually possible and neither of you is on birth control
    condition: (c) => {
      const p = partner(c);
      return couplePossible(c, p) && !c.usingBirthControl && !partnerParty(c, p).onBC;
    },
    text: () => "Something has felt different lately. You're wondering if you should take a test.",
    choices: [
      {
        label: "Take a test",
        effect: (c) => {
          const p = partner(c);
          if (!couplePossible(c, p)) return;
          const me = playerParty(c);
          return buildPregnancyEvent(c, p, me.bio === "female" ? "player" : "partner", p.name.split(" ")[0]);
        },
      },
      {
        label: "Wait and see",
        effect: (c) => {
          c.stats.happiness = clamp(c.stats.happiness - 1);
        },
      },
    ],
  },
  {
    id: "divorce-question",
    minAge: 25,
    maxAge: 70,
    weight: 0.3,
    condition: (c) => {
      const p = partner(c);
      return p !== undefined && p.married === true && p.level < 30;
    },
    text: () => "It's been rough for a long time now. The marriage isn't working.",
    choices: [
      {
        label: "File for divorce",
        effect: (c) => {
          const p = partner(c);
          if (p) lastDivorce = endPartnership(c, p, false);
        },
        resultText: () => lastDivorce || "It's final. You split the assets and went your separate ways.",
      },
      {
        label: "Go to couples counseling",
        effect: (c) => {
          c.money = Math.max(0, c.money - 1000);
          const p = partner(c);
          if (p) p.level = clamp(p.level + 20);
        },
      },
    ],
  },
];
