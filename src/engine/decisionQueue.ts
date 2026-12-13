import { Character, LifeEvent, PendingDecision, WorldState } from "../types";
import { uid } from "./people";

// Decisions the player still owes an answer to (a funeral, a pregnancy
// choice, a restraining-order response...) live on the character as small
// serializable descriptors, not as live LifeEvent closures. That gives us:
//  - reload safety (pendingEvent isn't persisted; the queue is),
//  - several decisions in one year without dropping any,
//  - decisions that outrank random pool events in ageUp().
// A builder turns a descriptor back into a LifeEvent on demand; its terminal
// choice must call finishDecision() so the descriptor is removed only when
// the player has actually answered.
//
// Pacing (the Director, overhaul phase 1): not every decision is equally
// pressing. Urgent ones (a death, an arrest, a foreclosure) jump the queue.
// Soft ones - offers, nudges, introductions that nobody has to answer - are
// limited to SOFT_PER_YEAR answered a year, so a busy life isn't buried in
// optional popups and the important ones still land with weight. The rest stay
// queued and come up in a quieter year.

type Builder = (c: Character, world: WorldState, d: PendingDecision) => LifeEvent | null;

const builders: Record<string, Builder> = {};

export function registerDecision(kind: string, build: Builder): void {
  builders[kind] = build;
}

// 0 = urgent, 1 = normal, 2 = soft
const URGENT = new Set([
  "funeral", "diagnosis", "crisis", "orderServed", "dForeclose",
  "ugArrest", "ugCaught", "ugRaid", "ugRetaliate", "ugBetray",
  "jlParole", "jlFight", "rxFirst", "txAudit", "hsRobbed", "afCaught", "afFound", "wkBurnout",
  "hlFall", "hlLast", "hlMind", "hlHelp",
  "mdDetective", "mdHaunted", "mdBlackmail", "mdHitmanFlips",
  "slLoad", "slPlan", "slSenior", "slOrient", "slBurnout", // the moments a school year hands you at a set age
]);
const SOFT = new Set([
  "amOffer", "pIntro", "pGoalAsk", "pRival", "pScheme", "pGrudge", "rtNudge",
  "ypJudge", "pvKindness", "pvNeighbour", "pvTraining", "rlTip", "ugOffer", "ugRival",
  "eGala", "eOffer", "lgName", "unRut", "unMile", "unMid", "wkBoss", "wkMentor", "wkOffer", "wkReview", "wkRestless",
  "spHoliday", "spSplurge", "spKeepUp", "spGive", "spCrunch", "hlScreen", "hlAlone", "hlDrive", "hlFarewell", "gkStay", "gkRules", "gkLearn", "gkDay", "gkGrown", "gkStories", "gkMeet", "gkBroke", "gkBiz", "kdGift", "kdAsk", "kdSibling", "kdSit", "kdMeet", "kdQuit", "kdCrush",
  "slReading", "slHomework", "slPraise", "slMentor", "slBadTeacher", "slTutor", "slBuddy", "slFinals", "slProf", "slMoney",
  "frFlake", "frEnvy", "frReconnect", "frReunion", "frSplit", "frSide", "frCover",
]);
export const SOFT_PER_YEAR = 2;
const SOFT_QUEUE_MAX = 6;

export const priorityOf = (kind: string): 0 | 1 | 2 => (URGENT.has(kind) ? 0 : SOFT.has(kind) ? 2 : 1);

export function queueDecision(c: Character, d: Omit<PendingDecision, "id">): PendingDecision {
  const full: PendingDecision = { ...d, id: uid("dec") };
  const queue = (c.decisions ??= []);
  queue.push(full);
  // a long wait makes an optional offer stale: keep only the freshest few
  if (priorityOf(d.kind) === 2) {
    const soft = queue.filter((q) => priorityOf(q.kind) === 2);
    if (soft.length > SOFT_QUEUE_MAX) c.decisions = queue.filter((q) => q.id !== soft[0].id);
  }
  return full;
}

export function finishDecision(c: Character, id: string): void {
  const d = (c.decisions ?? []).find((q) => q.id === id);
  if (d && priorityOf(d.kind) === 2) {
    const y = c.directorYear;
    c.directorYear = y && y.age === c.age ? { age: y.age, soft: y.soft + 1 } : { age: c.age, soft: 1 };
  }
  c.decisions = (c.decisions ?? []).filter((q) => q.id !== id);
}

const softAnswered = (c: Character) => (c.directorYear?.age === c.age ? c.directorYear.soft : 0);

// The event for the next decision the player is owed, in priority order (urgent,
// then normal, then soft while the year's soft allowance lasts; ties by age in
// the queue). A descriptor whose builder is missing or returns null (its person
// is gone, etc.) is dropped so it can never wedge the queue.
export function nextDecisionEvent(c: Character, world: WorldState): LifeEvent | null {
  const queue = c.decisions;
  const skipSoft = softAnswered(c) >= SOFT_PER_YEAR;
  while (queue && queue.length > 0) {
    let best = -1;
    let bestP = 9;
    for (let i = 0; i < queue.length; i++) {
      const p = priorityOf(queue[i].kind);
      if (p === 2 && skipSoft) continue;
      if (p < bestP) { best = i; bestP = p; }
    }
    if (best < 0) return null;
    const d = queue[best];
    const build = builders[d.kind];
    const event = build ? build(c, world, d) : null;
    if (event) return event;
    queue.splice(best, 1);
  }
  return null;
}
