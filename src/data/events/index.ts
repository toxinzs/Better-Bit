import { LifeEvent, StatusKey } from "../../types";
import { applyOutcomes } from "./outcomes";
import { CHILDHOOD_EVENTS } from "./childhood";
import { CHILDHOOD_EXTRA_EVENTS } from "./childhood-extra";
import { YOUNG_PARENT_EVENTS } from "./young-parents";
import { TEEN_EVENTS } from "./teen";
import { ROMANCE_EVENTS } from "./romance";
import { TEEN_ROMANCE_EVENTS } from "./teen-romance";
import { FAMILY_EVENTS } from "./family";
import { HEALTH_EVENTS } from "./health";
import { MONEY_EVENTS } from "./money";
import { CAREER_EVENTS } from "./career";
import { RANDOM_EVENTS } from "./random";
import { SENIOR_EVENTS } from "./senior";
import { WORLD_EVENTS } from "./world";
import { SCHOOL_ELEMENTARY_EVENTS } from "./school-elementary";
import { SCHOOL_MIDDLE_EVENTS } from "./school-middle";
import { SCHOOL_HIGH_EVENTS } from "./school-high";
import { SCHOOL_EXTRA_EVENTS } from "./school-extra";
import { SCHOOL_COLLEGE_EVENTS } from "./school-college";
import { COLLEGE_EXTRA_EVENTS } from "./college-extra";
import { PLACE_EVENTS } from "./places";
import { ABROAD_EVENTS } from "./abroad";
import { WORK_EVENTS } from "./work";
import { BODY_EVENTS, ADDICTION_EVENTS, HOBBY_EVENTS, MIND_EVENTS } from "./lifestyle";
import { CREATOR_EVENTS } from "./creator";
import { RIPPLE_EVENTS } from "./ripples";
import { EVERYDAY_EVENTS } from "./life-more";
import { FAMILY_EXTRA_EVENTS, COMMUNITY_EVENTS, SENIOR_EXTRA_EVENTS, TEEN_EXTRA_EVENTS } from "./life-extra";

// Group-wide Life Status rules: a whole family of events can say what it can't
// happen alongside, once, instead of every event hand-checking fields. An event
// that sets its own needs/blockedBy keeps them.
function withStatus(list: LifeEvent[], rules: { needs?: StatusKey[]; blockedBy?: StatusKey[] }): LifeEvent[] {
  return list.map((e) => ({ ...e, needs: e.needs ?? rules.needs, blockedBy: e.blockedBy ?? rules.blockedBy }));
}

export const EVENTS: LifeEvent[] = applyOutcomes([
  ...CHILDHOOD_EVENTS,
  ...CHILDHOOD_EXTRA_EVENTS,
  ...YOUNG_PARENT_EVENTS,
  ...TEEN_EVENTS,
  ...withStatus(ROMANCE_EVENTS, { blockedBy: ["wanted"] }),
  ...withStatus(TEEN_ROMANCE_EVENTS, { blockedBy: ["wanted"] }),
  ...FAMILY_EVENTS,
  ...HEALTH_EVENTS,
  ...MONEY_EVENTS,
  ...CAREER_EVENTS,
  ...RANDOM_EVENTS,
  ...SENIOR_EVENTS,
  ...WORLD_EVENTS,
  ...SCHOOL_ELEMENTARY_EVENTS,
  ...SCHOOL_MIDDLE_EVENTS,
  ...SCHOOL_HIGH_EVENTS,
  ...SCHOOL_EXTRA_EVENTS,
  ...SCHOOL_COLLEGE_EVENTS,
  ...COLLEGE_EXTRA_EVENTS,
  ...PLACE_EVENTS,
  ...ABROAD_EVENTS,
  ...WORK_EVENTS,
  ...BODY_EVENTS,
  ...ADDICTION_EVENTS,
  ...HOBBY_EVENTS,
  ...MIND_EVENTS,
  ...FAMILY_EXTRA_EVENTS,
  ...withStatus(COMMUNITY_EVENTS, { blockedBy: ["wanted"] }),
  ...SENIOR_EXTRA_EVENTS,
  ...TEEN_EXTRA_EVENTS,
  ...EVERYDAY_EVENTS,
  ...CREATOR_EVENTS,
  ...RIPPLE_EVENTS,
]);
