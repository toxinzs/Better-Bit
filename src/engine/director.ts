// The Director (overhaul phase 1).
//
// After the year's systems have run, the Director decides what the year asks of
// the player: a queued decision that has been waiting (a funeral, a court
// date), a consequence that finally comes due, a random life event, or a quiet
// year. Pulling this out of ageUp gives one place to teach pacing - how many
// things a person can be asked in a year, and in what order - instead of every
// system keeping its own once-a-year throttle.

import type { Character, LifeEvent, WorldState } from "../types";
import { EVENTS } from "../data/events";
import { ageOf } from "./people";
import { getLifeStage } from "./lifeStage";
import { randomInt, pickWeighted } from "./util";
import { random } from "./rng";
import { allows } from "./status";
import { nextDecisionEvent } from "./decisionQueue";
import { priorityOf } from "./decisionQueue";
import { tickPrison, tickReentry } from "./prison";
import { tickRecordClock, tickAnkleMonitor, tickJuvenileRecordClear } from "./crime";

// How many years before a non-`once` event is allowed to come up again -
// stops the same handful of events from looping year after year.
const REPEAT_COOLDOWN_YEARS = 8;
// Roughly one year in five just passes without a decision popup; a run of
// two quiet years in a row is much rarer than that.
const QUIET_YEAR_CHANCE = 0.18;
const QUIET_AFTER_QUIET_CHANCE = 0.04;

// After a year that stopped you with a popup, a decision that isn't urgent can wait a year. Without this the queues
// (people, work, money, family) always had something ready and an adult life never had a quiet year, which makes
// every popup feel like the last one. Urgent decisions (a death, an arrest, a diagnosis) never wait. By age: the
// chance a non-urgent decision is held back after a busy year.
function breather(age: number): number {
  if (age < 5) return 0;
  if (age <= 17) return 0.15;
  if (age <= 35) return 0.36;
  if (age <= 64) return 0.3;
  return 0.18;
}

const QUIET_LINES: Record<string, string[]> = {
  baby: [
    "A gentle year of naps, snacks and stumbling around.",
    "You mostly played, giggled and got carried places.",
    "Not much happened - you just grew a little.",
  ],
  child: [
    "A regular year - school, friends and a lot of playing outside.",
    "Nothing dramatic. Just recess, cartoons and growing taller.",
    "A quiet stretch of ordinary childhood days.",
  ],
  teen: [
    "No big drama this year - homework, group chats and figuring yourself out.",
    "A calm year. You kept your head down and got through it.",
    "Nothing major happened. Just the slow work of becoming you.",
  ],
  adult: [
    "A steady year. No big drama - just work, bills and small wins.",
    "Nothing dramatic happened. Life just kept moving.",
    "A quiet year. You settled into your routine.",
  ],
  senior: [
    "A calm, comfortable year. You savored the little things.",
    "Nothing much happened, and that was just fine.",
    "A slow, peaceful year at your own pace.",
  ],
};

/** A quiet year says something about the life it was a quiet year in. */
function quietLines(c: Character): string[] {
  const stage = getLifeStage(c.age);
  const base = QUIET_LINES[stage] ?? QUIET_LINES.adult;
  if (stage !== "adult") return base;
  const out = [...base];
  const partner = c.relationships.find((r) => r.type === "partner" && r.alive && !r.hidden);
  if (c.inCollege) out.push("A year of lectures, late library nights and a lot of instant noodles.", "Term followed term. You got through the reading, mostly.");
  else if (c.job) out.push(`A year at work as a ${c.job.title.toLowerCase()}: the same people, the same coffee, a few small wins.`, "Work took its share of the year and gave a bit back.");
  else out.push("A slow year, between things. You filled it with small plans.");
  if (partner) out.push(`A quiet year with ${partner.name.split(" ")[0]}. Ordinary dinners, a good few lazy weekends.`, `${partner.name.split(" ")[0]} and you found a rhythm this year, and it held.`);
  if (c.age <= 30) out.push("The kind of year you won't remember in detail and will miss anyway: late nights, cheap meals and friends on the sofa.", "You spent the year working out, a little, who you are when no one's watching.");
  if (c.relationships.some((r) => r.type === "child" && r.alive && ageOf(c, r) < 12)) out.push("The year went in school runs, packed lunches and bedtime stories.");
  return out;
}

export function rememberEvent(c: Character, id: string): void {
  const recent = (c.recentEvents ??= []);
  recent.push({ id, age: c.age });
  // keep the list short - only the cooldown window matters
  c.recentEvents = recent.filter((r) => c.age - r.age < REPEAT_COOLDOWN_YEARS);
}

function eligibleEvents(c: Character, world: WorldState): LifeEvent[] {
  const base = EVENTS.filter((e) => {
    if (c.age < e.minAge || c.age > e.maxAge) return false;
    if (e.once && c.triggeredEvents.includes(e.id)) return false;
    if (e.condition && !e.condition(c, world)) return false;
    if ((e.needs || e.blockedBy) && !allows(c, e.needs, e.blockedBy)) return false;
    return true;
  });
  const recent = c.recentEvents ?? [];
  const fresh = base.filter((e) => !recent.some((r) => r.id === e.id && c.age - r.age < REPEAT_COOLDOWN_YEARS));
  // if the cooldown would empty the pool entirely, allow repeats rather than nothing
  return fresh.length > 0 ? fresh : base;
}


/**
 * Everything the year does after the systems have ticked and the death roll has
 * passed. Returns the one choice popup the player must answer, if any; automatic
 * events and quiet-year lines are written straight into the year log.
 */
export function directYear(c: Character, world: WorldState, opts: { skipRandomEvents?: boolean }): LifeEvent | undefined {
  // no random civilian life events while incarcerated - a dedicated
  // sentence tick (countdown/parole/release) replaces the event pool instead
  let pendingEvent: LifeEvent | undefined;
  if (c.inJail) {
    tickPrison(c, world);
    pendingEvent = nextDecisionEvent(c, world) ?? undefined;
  } else {
    tickReentry(c);
    tickRecordClock(c);
    tickAnkleMonitor(c);
    tickJuvenileRecordClear(c);

    // pick events: apply auto-effect ones immediately, hold at most one choice event
    const pool = eligibleEvents(c, world);
    const autoPool = pool.filter((e) => !e.choices);
    const choicePool = pool.filter((e) => e.choices && e.choices.length > 0);

    const autoCount = Math.min(2, autoPool.length);
    const usedIds = new Set<string>();
    for (let i = 0; i < autoCount; i++) {
      const remaining = autoPool.filter((e) => !usedIds.has(e.id));
      const chosen = pickWeighted(remaining);
      if (!chosen) break;
      usedIds.add(chosen.id);
      if (chosen.once) c.triggeredEvents.push(chosen.id);
      chosen.autoEffect?.(c, world);
      rememberEvent(c, chosen.id);
      const text = chosen.text(c, world);
      c.yearLog.push(text);
      c.fullLog.push({ age: c.age, text });
    }

    const due = choicePool.filter((e) => e.id.startsWith("ripple-"));
    const urgentWaiting = (c.decisions ?? []).some((q) => priorityOf(q.kind) === 0);
    const rest = !!c.popupLastYear && !urgentWaiting && !c.social?.crisis && (c.decisions ?? []).length > 0 && random() < breather(c.age);
    const decision = rest ? null : nextDecisionEvent(c, world);
    const quiet = rest || !decision && !c.social?.crisis && due.length === 0 && random() < (c.quietLastYear ? QUIET_AFTER_QUIET_CHANCE : QUIET_YEAR_CHANCE);
    c.quietLastYear = quiet;
    if (decision) {
      pendingEvent = decision;
    } else if (quiet) {
      const lines = quietLines(c);
      c.yearLog.push(lines[randomInt(0, lines.length - 1)]);
    } else if (due.length > 0 && random() < 0.45) {
      // something you did years ago comes back: these get a nudge ahead of the ordinary draw, and
      // they interrupt a fast-forward, since they're the payoff for earlier choices
      pendingEvent = pickWeighted(due);
    } else if (opts.skipRandomEvents && !choicePool.some((e) => e.id === "creator-backlash")) {
      c.quietLastYear = true;
    } else {
      // a live controversy always gets its moment; otherwise it's a weighted draw
      pendingEvent = choicePool.find((e) => e.id === "creator-backlash") ?? pickWeighted(choicePool);
    }
  }

  c.popupLastYear = !!pendingEvent;
  return pendingEvent;
}
