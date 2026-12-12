import { Character, LifeEvent } from "../../types";
import { clamp } from "../../engine/util";
import { changeStat } from "../../engine/stats";
import { hasFlag } from "../../engine/school";
import { mother, father } from "./helpers";

// Growing up with parents who were barely adults when you arrived (a few lives start this way, see createCharacter).
// Nothing here is a verdict: it's tight, it's loving, and it's different.

const young = (c: Character) => hasFlag(c, "young-parents");
const bump = (c: Character, n: number) => { for (const r of [mother(c), father(c)]) if (r && r.alive) r.level = clamp(r.level + n); };

export const YOUNG_PARENT_EVENTS: LifeEvent[] = [
  {
    id: "young-parents-tight",
    minAge: 5,
    maxAge: 10,
    once: true,
    weight: 3,
    condition: young,
    text: () => "Your parents were so young when they had you that they're still figuring out being grown-ups. Money is tight and you can tell: birthdays are homemade, the car is held together with optimism, and your mum does her homework at the kitchen table after you've gone to bed.",
    autoEffect: (c) => {
      changeStat(c, "happiness", -1, "Money worries at home");
      changeStat(c, "smarts", 1, "Watching them study");
      bump(c, 2);
    },
  },
  {
    id: "young-parents-talk",
    minAge: 14,
    maxAge: 17,
    once: true,
    weight: 3,
    condition: young,
    text: (c) => `${mother(c)?.name.split(" ")[0] ?? "Your mum"} sits you down. "I was barely out of my teens when I had you. I want you to know I wouldn't change it, and I also want you to know exactly what it cost. Do you want to hear it?"`,
    choices: [
      {
        label: "Yes, tell me everything",
        tone: "good",
        effect: (c) => { bump(c, 6); changeStat(c, "smarts", 2, "A hard-won lesson"); },
        resultText: () => "It was a long evening. She told you about the degree she never finished, and the night your dad slept in the car outside the hospital because he couldn't afford the parking and wouldn't leave. You came away understanding them better, and loving them more.",
      },
      {
        label: "Not tonight",
        effect: (c) => { bump(c, 1); },
        resultText: () => "She nodded. \"Whenever you're ready.\" She left a mug of tea by your door, which is how she says most things.",
      },
    ],
  },
];
