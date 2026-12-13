import { LifeEvent } from "../../types";
import { clamp } from "../../engine/util";
import { hasActiveCondition } from "../../engine/worldState";
import { randomInt } from "../../engine/util";
import { quickApply, tradePickerEvent } from "../../engine/higher";
import { askForRaise, salaryNow } from "../../engine/career";

import { random } from "../../engine/rng";
export const CAREER_EVENTS: LifeEvent[] = [
  // What comes after high school. Enrollment itself is the real thing in
  // engine/school.ts (a school, a major, housing); this event just makes the
  // decision happen instead of waiting for the player to find the School menu.
  {
    id: "after-graduation",
    minAge: 18,
    maxAge: 20,
    weight: 30,
    once: true,
    condition: (c) => !c.higher && !c.hasCollegeDegree && (c.educationStage === "graduated" || c.educationStage === "high") && c.diploma !== "none",
    text: (c) => `You finished school with a ${(c.gpa ?? 3).toFixed(2)} GPA. What now?`,
    choices: [
      {
        label: "Apply to university",
        sublabel: "We'll pick a sensible list - or choose your own in College & beyond",
        effect: (c) => quickApply(c),
      },
      {
        label: "Learn a trade",
        sublabel: "Certificates and paid apprenticeships",
        effect: (c) => tradePickerEvent(c),
      },
      {
        label: "Go straight to work",
        effect: (c) => {
          c.educationStage = "graduated";
        },
        resultText: () => "You're joining the workforce. Check Find Work for openings.",
      },
      {
        label: "Take a gap year",
        effect: (c) => {
          c.educationStage = "graduated";
          c.stats.happiness = clamp(c.stats.happiness + 6);
          c.stats.smarts = clamp(c.stats.smarts + 1);
        },
        resultText: () => "You spent the year figuring things out. The plan can wait.",
      },
    ],
  },
  {
    id: "job-interview-nerves",
    minAge: 18,
    maxAge: 65,
    weight: 0.8,
    condition: (c) => c.job === null,
    text: () => "You landed an interview for a job you actually want. Nerves are kicking in.",
    choices: [
      {
        label: "Prepare thoroughly",
        effect: (c) => {
          c.stats.smarts = clamp(c.stats.smarts + 2);
          c.stats.happiness = clamp(c.stats.happiness + 4);
        },
      },
      {
        label: "Wing it",
        effect: (c) => {
          c.stats.happiness = clamp(c.stats.happiness - 2);
        },
      },
    ],
  },
  {
    id: "workplace-gossip",
    minAge: 19,
    maxAge: 65,
    weight: 0.6,
    condition: (c) => c.job !== null,
    text: () => "There's some juicy office gossip going around, and someone's asking what you think.",
    choices: [
      {
        label: "Stay out of it",
        effect: (c) => {
          c.stats.happiness = clamp(c.stats.happiness - 1);
        },
      },
      {
        label: "Weigh in",
        effect: (c) => {
          c.stats.happiness = clamp(c.stats.happiness + 3);
        },
        resultText: () => "It got back to the person you were talking about. Awkward.",
      },
    ],
  },
  {
    id: "networking-event",
    minAge: 21,
    maxAge: 60,
    weight: 0.5,
    text: () => "There's an industry networking mixer this week. Free food, awkward small talk.",
    choices: [
      {
        label: "Go",
        effect: (c) => {
          c.stats.happiness = clamp(c.stats.happiness - 1);
          c.stats.smarts = clamp(c.stats.smarts + 2);
          c.network = clamp((c.network ?? 0) + randomInt(4, 9));
        },
        resultText: () => "Made a few decent connections, at least.",
      },
      {
        label: "Skip it",
        effect: () => {},
      },
    ],
  },
];
