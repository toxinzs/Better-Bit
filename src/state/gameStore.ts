import { continueFamilyLine } from "../engine/legacy";
import { layLow as engineLayLow, goStraight as engineGoStraight, buyFront as engineBuyFront, launder as engineLaunder } from "../engine/underworld";
import { recruit as engineRecruit, dismiss as engineDismiss, setCut as engineSetCut, startScore as engineStartScore } from "../engine/crew";
import { create } from "zustand";
import { Appearance, AddictionKey, Character, FrontType, Diet, Routine, Gender, JobKind, LifeEvent, Lifestyle, RentKey, VisaRoute, SchoolKind, StudyMode, RegionKey, SkillKey, WorldState } from "../types";
import type { CreationOptions } from "../engine/lifeEngine";
import { CarListing, HomeListing } from "../data/assets";
import { LoanListing, CreditCardListing } from "../data/loans";
import { VenueKey, VacationKey, ConceptionMethod } from "../data/activities";
import { ClubKey, HousingListing } from "../data/school";
import {
  createCharacter,
  createInitialWorldState,
  ageUp as engineAgeUp,
  resolveEvent as engineResolveEvent,
  spendTimeWith as engineSpendTimeWith,
  haveConversation as engineHaveConversation,
  textRelationship as engineTextRelationship,
  callRelationship as engineCallRelationship,
  bootyCall as engineBootyCall,
  sendGift as engineSendGift,
  buyCar as engineBuyCar,
  sellCar as engineSellCar,
  buyHome as engineBuyHome,
  sellHome as engineSellHome,
  takeOutLoan as engineTakeOutLoan,
  openCreditCard as engineOpenCreditCard,
  payDownLoan as enginePayDownLoan,
  chargeCard as engineChargeCard,
  consolidate as engineConsolidate,
  startCounselling as engineStartCounselling,
  buyStock as engineBuyStock,
  sellStock as engineSellStock,
  setContributionRate as engineSetContributionRate,
  withdrawRetirement as engineWithdrawRetirement,
  commitCrime as engineCommitCrime,
  petitionExpungement as enginePetitionExpungement,
  applyVenue as engineApplyVenue,
  visitDoctor as engineVisitDoctor,
  takeLesson as engineTakeLesson,
  hookup as engineHookup,
  approachProspect as engineApproachProspect,
  blindDateEvent as engineBlindDate,
  setUpByFriend as engineSetUpByFriend,
  toggleBirthControl as engineToggleBirthControl,
  getSterilized as engineGetSterilized,
  tryConception as engineTryConception,
  takeVacation as engineTakeVacation,
  joinClub as engineJoinClub,
  facultyAction as engineFacultyAction,
  changeMajor as engineChangeMajor,
  dropOutOfCollege as engineDropOutOfCollege,
  seduceFaculty as engineSeduceFaculty,
  attack as engineAttack,
  surrender as engineSurrender,
  seeTherapist as engineSeeTherapist,
  runPersonAction as engineRunPersonAction,
  ActionKey,
  DatingCandidate,
  Prospect,
} from "../engine/lifeEngine";

import { ensurePeople } from "../engine/people";
import {
  applyToGrad as engineApplyToGrad,
  applyToUniversities as engineApplyToUniversities,
  askForLetter as engineAskForLetter,
  setHousing as engineSetHousing,
  sitExam as engineSitExam,
  startTrade as engineStartTrade,
  transferTo as engineTransferTo,
} from "../engine/higher";
import {
  askTeacherForHelp as engineAskTeacherForHelp,
  changeSchool as engineChangeSchool,
  dropOutOfSchool as engineDropOutOfSchool,
  quitClub as engineQuitClub,
  respondToBullying as engineRespondToBullying,
  seeCounsellor as engineSeeCounsellor,
  setStudyMode as engineSetStudyMode,
  switchClique as engineSwitchClique,
  takeGED as engineTakeGED,
  ensureSchool,
} from "../engine/education";
import type { BullyAction } from "../engine/education";
import { setCourseLoad as engineSetCourseLoad } from "../engine/schoolLife";
import { doGig as engineDoGig, quitWork as engineQuitWork, startApplication as engineStartApplication } from "../engine/jobs";
import type { Listing } from "../engine/jobs";
import { buyInsurance as engineBuyInsurance, treatCondition as engineTreatCondition } from "../engine/health";
import { nextDecisionEvent } from "../engine/decisionQueue";
import { afterBuyHome, afterSellHome, ensureLocation, moveBackHome, moveTo, rentPlace, setLifestyle } from "../engine/location";
import { cityByKey } from "../data/cities";
import { apply as engineApplyVisa, ensureAbroad, leaveVoluntarily as engineLeaveAbroad, naturalize as engineNaturalize, returnTo as engineReturnTo, sendMoneyHome as engineSendMoneyHome, studyLanguage as engineStudyLanguage, takeTrip as engineTakeTrip, withdraw as engineWithdrawVisa } from "../engine/immigration";
import type { LanguageKey } from "../data/countries";
import { hostGathering as engineHost, makeFriends as engineMakeFriends } from "../engine/friendLife";
import { takeTimeOff as engineTimeOff, flexEvent as engineFlex } from "../engine/workLife";
import { askForPromotion, askForRaise, doNetwork as engineNetwork, retire, setWorkMode, takeCourse as engineCourse, toggleUnion } from "../engine/career";
import { expand, fireStaff, hire, marketing, sellBusiness, closeBusiness, startBusiness } from "../engine/business";
import { addHolding, dismissManager, goPublic as engineGoPublic, hireManager, holdingAction, sellHolding, takePrivate as engineTakePrivate, MgrTier } from "../engine/empire";
import { buyLuxury, sellLuxury } from "../engine/luxury";
import { serviceCar as engineServiceCar } from "../engine/car";
import { renovate as engineRenovate } from "../engine/housing";
import { streetAct as engineStreetAct, setSleep as engineSetSleep, type StreetAction } from "../engine/street";
import { chooseAmbition as engineChooseAmbition, dropAmbition as engineDropAmbition, donate as engineDonate } from "../engine/ambitions";
import { setWill as engineSetWill, type WillTo } from "../engine/estate";
import { depositFund, withdrawFund, setAutoSave } from "../engine/hardship";
import type { SleepSpot } from "../types";
import { buyRental, declareBankruptcy, sellRental } from "../engine/wealth";
import type { RentalListing } from "../engine/wealth";
import { dismissNotice as dismissNoticeEngine, harvestNotices } from "../engine/notify";
import { checkup as engineCheckup, ensureBody, setDiet as engineSetDiet, setRoutine as engineSetRoutine } from "../engine/body";
import { quit as engineQuit, use as engineUse } from "../engine/addiction";
import type { QuitMethod } from "../engine/addiction";
import { setFaith as engineSetFaith, toggleMeditation, togglePractising, toggleVolunteering } from "../engine/mind";
import { dropHobby as engineDropHobby, showcase as engineShowcase, takeUp as engineTakeUp } from "../engine/hobbies";
import { toggleBucket as engineToggleBucket } from "../engine/achievements";
import { buyFollowers as engineBuyFollowers, closeChannel as engineCloseChannel, doAction as engineCreatorAction, fire as engineFireTeam, hire as engineHireTeam, launchMembers as engineLaunchMembers, launchMerch as engineLaunchMerch, openChannel as engineOpenChannel, setPlan as engineSetPlan } from "../engine/creator";
import type { Role } from "../engine/creator";
import { ensureSocial } from "../engine/creatorCore";
import { decodeSave, encodeSave } from "../engine/saveio";
import { parseSave, serializeSave, type SaveFile } from "../engine/saveSchema";
import { activeSlotId, deleteSlot, initSlots, readSlot, setActive, setSlotHandlers, slotsFull, startCloud, writeActive } from "./saveManager";
import { APP_VERSION } from "../version";
import { answerInbox as engineAnswerInbox } from "../engine/inbox";
import type { Cadence, PlatformKey, PostStyle, QualityTier } from "../types";


export type Screen = "start" | "home" | "gameover";

type GameState = {
  screen: Screen;
  character: Character | null;
  worldState: WorldState;
  pendingEvent: LifeEvent | null;
  // The new lines an action just added to the year's log, shown as a
  // dismissible result popup (ActionResultModal) instead of the player
  // having to check the Life tab's log to see what happened - see
  // applyToCharacter() below. Never set by ageUp() itself (the "This year"
  // card already covers a natural year passing) or while a pendingEvent
  // chain continues (the next EventModal screen covers it instead).
  actionResultLines: string[] | null;
  // the next popup in a chain, held back while the outcome of the choice just made is shown
  heldEvent: LifeEvent | null;
  // what the choice just made changed (stats, money, bonds), tied to the lines it belongs to
  resultChanges: { for: string[]; items: ChangeChip[] } | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  // lives kept side by side (see state/saveManager.ts)
  openLife: (id: string) => Promise<{ ok: boolean; error?: string }>;
  deleteLife: (id: string) => Promise<void>;
  startNewLife: (firstName: string, lastName: string, gender: Gender, region: RegionKey, avatarSeed?: number, options?: CreationOptions) => void;
  // begin with a character the creation flow already built (so the family
  // revealed on screen is the one you actually get)
  beginLife: (character: Character) => void;
  continueLine: (heirId: string) => void;
  ageUp: (fast?: boolean) => void;
  chooseEventOption: (choiceIndex: number) => void;
  clearActionResult: () => void;
  dismissNotice: (id: string) => void;
  setAppearance: (appearance: Appearance) => void;
  nameBaby: (name: string) => void;
  startApplication: (listing: Listing) => void;
  quitWork: (kind: JobKind) => void;
  doGig: (key: string) => void;
  spendTimeWith: (relationshipId: string) => void;
  haveConversation: (relationshipId: string) => void;
  textRelationship: (relationshipId: string) => void;
  callRelationship: (relationshipId: string) => void;
  bootyCall: (relationshipId: string) => void;
  sendGift: (relationshipId: string, amount: number) => void;
  buyCar: (listing: CarListing, financed?: boolean) => void;
  serviceCar: () => void;
  renovate: () => void;
  streetAct: (kind: StreetAction) => void;
  setSleep: (spot: SleepSpot) => void;
  fundDeposit: (amount: number) => void;
  fundWithdraw: (amount: number) => void;
  fundAuto: (pct: number) => void;
  setWill: (to: WillTo) => void;
  chooseAmbition: (key: string) => void;
  dropAmbition: () => void;
  donate: (amount: number) => void;
  sellCar: () => void;
  buyHome: (listing: HomeListing) => void;
  sellHome: () => void;
  moveToCity: (cityKey: string, rentKey?: RentKey) => void;
  rentPlace: (rentKey: RentKey) => void;
  moveBackHome: () => void;
  setLifestyle: (key: Lifestyle) => void;
  setDiet: (d: Diet) => void;
  setRoutine: (r: Routine) => void;
  doCheckup: () => void;
  useSubstance: (k: AddictionKey) => void;
  quitSubstance: (k: AddictionKey, m: QuitMethod) => void;
  setFaith: (k: string) => void;
  togglePractising: () => void;
  toggleMeditation: () => void;
  toggleVolunteering: () => void;
  takeUpHobby: (k: string) => void;
  dropHobby: (k: string) => void;
  hobbyShowcase: (k: string) => void;
  toggleBucket: (k: string) => void;
  openChannel: (platform: PlatformKey, niche: string, handle?: string) => void;
  closeChannel: (platform: PlatformKey) => void;
  setChannelPlan: (platform: PlatformKey, patch: { niche?: string; cadence?: Cadence; gear?: QualityTier; style?: PostStyle }) => void;
  creatorAction: (platform: PlatformKey, key: string, arg?: string) => void;
  buyFollowers: (platform: PlatformKey, thousands: number) => void;
  answerInbox: (id: string, key: string) => void;
  hireTeam: (role: Role) => void;
  fireTeam: (role: Role) => void;
  launchMembers: (platform: PlatformKey) => void;
  launchMerch: (platform: PlatformKey) => void;
  setWorkMode: (mode: "coast" | "steady" | "grind") => void;
  askRaise: () => void;
  askPromotion: () => void;
  hostGathering: () => void;
  makeFriends: () => void;
  takeTimeOff: () => void;
  askFlex: () => void;
  doNetwork: () => void;
  takeCourse: () => void;
  toggleUnion: () => void;
  retireNow: () => void;
  startBusiness: (key: string, name: string) => void;
  hireStaff: () => void;
  fireStaff: () => void;
  bizMarketing: () => void;
  expandBiz: () => void;
  sellBiz: () => void;
  closeBiz: () => void;
  addCompany: (key: string, name: string, mode: "fresh" | "buy") => void;
  hireMgr: (id: string, tier: MgrTier) => void;
  dismissMgr: (id: string) => void;
  holdingAct: (id: string, what: "hire" | "fire" | "market" | "expand") => void;
  sellCompany: (id: string) => void;
  goPublic: (pct: number) => void;
  takePrivate: () => void;
  buyLux: (key: string) => void;
  sellLux: (key: string) => void;
  buyRental: (listing: RentalListing) => void;
  sellRental: (index: number) => void;
  declareBankruptcy: () => void;
  applyVisa: (dest: RegionKey, route: VisaRoute, cityKey?: string) => void;
  withdrawVisa: () => void;
  naturalise: () => void;
  returnHomeAbroad: (dest?: RegionKey) => void;
  takeTrip: (dest: RegionKey) => void;
  studyLanguage: (lang: LanguageKey) => void;
  sendMoneyHome: (amount: number) => void;
  takeOutLoan: (listing: LoanListing) => void;
  openCreditCard: (listing: CreditCardListing) => void;
  payDownLoan: (loanId: string, amount: number) => void;
  consolidateDebts: () => void;
  startCounselling: () => void;
  chargeCard: (loanId: string, amount: number) => void;
  buyStock: (ticker: string, shares: number) => void;
  sellStock: (ticker: string, shares: number) => void;
  setContributionRate: (ratePercent: number) => void;
  withdrawRetirement: (amount: number) => void;
  commitCrime: (crimeId: string) => void;
  petitionExpungement: () => void;
  layLow: () => void;
  goStraight: () => void;
  buyFront: (type: FrontType) => void;
  launderMoney: (key: "front" | "business" | "gamble", amount: number) => void;
  recruitCrew: (id: string) => void;
  dismissCrew: (id: string) => void;
  crewCut: (id: string, delta: number) => void;
  startScore: (key: string) => void;
  doVenue: (venue: VenueKey) => void;
  visitDoctor: () => void;
  takeLesson: (skill: SkillKey) => void;
  approachProspect: (p: Prospect) => void;
  goOnBlindDate: () => void;
  setUpByFriend: (friendId: string) => void;
  hookup: () => void;
  toggleBirthControl: () => void;
  getSterilized: () => void;
  tryConception: (method: ConceptionMethod) => void;
  takeVacation: (vacation: VacationKey) => void;
  joinClub: (club: ClubKey) => void;
  facultyAction: (relationshipId: string, kind: "suckup" | "insult" | "report") => void;
  changeMajor: (major: string) => void;
  dropOutOfCollege: () => void;
  sitExam: (prep: boolean) => void;
  askForLetter: (teacherId: string) => void;
  applyToUniversities: (ids: string[], major: string) => void;
  applyToGrad: (ids: string[], programme: string) => void;
  startTrade: (programme: string) => void;
  setHousing: (key: "dorm" | "greek" | "apartment" | "commute") => void;
  transferTo: (instId: string) => void;
  seduceFaculty: (relationshipId: string) => void;
  attack: (relationshipId: string) => void;
  surrender: () => void;
  seeTherapist: () => void;
  setStudyMode: (mode: StudyMode) => void;
  setCourseLoad: (load: "light" | "standard" | "heavy") => void;
  askTeacherForHelp: (relationshipId: string) => void;
  seeCounsellor: () => void;
  changeSchool: (kind: SchoolKind) => void;
  respondToBullying: (action: BullyAction) => void;
  dropOutOfSchool: () => void;
  takeGED: () => void;
  quitClub: (label: string) => void;
  switchClique: (clique: string) => void;
  treatCondition: (key: string) => void;
  buyInsurance: () => void;
  personAction: (relationshipId: string, key: ActionKey, amount?: number) => void;
  toggleFavorite: (relationshipId: string) => void;
  restart: () => void;
  // age several years in a row, stopping at the first thing that needs an answer
  ageUpMany: (years: number | "event") => void;
  exportSave: () => string;
  importSave: (text: string) => { ok: boolean; error?: string };
};

// Every change to the life lands here. The save manager keeps it in the active slot (making the
// slot on the first write), keeps the rolling backup, and mirrors it to the cloud when there is one.
function persist(character: Character | null, screen: Screen, worldState: WorldState) {
  if (!character) return;
  const savedAt = Date.now();
  writeActive(character, serializeSave(character, screen, worldState, APP_VERSION, savedAt), savedAt, APP_VERSION);
}


// Open a slot's stored life: the live save first, then its rolling backup if that one is damaged.
async function loadSlotFile(id: string): Promise<SaveFile | null> {
  const texts = await readSlot(id);
  for (let i = 0; i < texts.length; i++) {
    const r = parseSave(texts[i]);
    if (!r.ok || !r.file.character) continue;
    if (i > 0) writeActiveFrom(r.file); // promote the backup so the live save is whole again
    return r.file;
  }
  return null;
}
function writeActiveFrom(file: SaveFile) {
  if (file.character) persist(file.character, file.screen, file.worldState);
}

export type ChangeChip = { label: string; delta: string; good: boolean };
const STAT_LABEL: Record<string, string> = { health: "Health", happiness: "Happy", smarts: "Smarts", looks: "Looks" };
function snapshot(c: Character) {
  return { stats: { ...c.stats } as Record<string, number>, money: c.money, bonds: Object.fromEntries(c.relationships.map((r) => [r.id, [r.name.split(" ")[0], r.level] as [string, number]])) };
}
function changesBetween(before: ReturnType<typeof snapshot>, c: Character): ChangeChip[] {
  const out: ChangeChip[] = [];
  for (const k of Object.keys(STAT_LABEL)) {
    const d = Math.round((c.stats as Record<string, number>)[k] - (before.stats[k] ?? 0));
    if (d !== 0) out.push({ label: STAT_LABEL[k], delta: `${d > 0 ? "+" : "−"}${Math.abs(d)}`, good: d > 0 });
  }
  const dm = Math.round(c.money - before.money);
  if (dm !== 0) out.push({ label: "Money", delta: `${dm > 0 ? "+" : "−"}$${Math.abs(dm).toLocaleString()}`, good: dm > 0 });
  for (const r of c.relationships) {
    const b = before.bonds[r.id];
    if (!b) continue;
    const d = Math.round(r.level - b[1]);
    if (Math.abs(d) >= 2) out.push({ label: `${b[0]}`, delta: `${d > 0 ? "+" : "−"}${Math.abs(d)}`, good: d > 0 });
  }
  return out.slice(0, 6);
}

export const useGameStore = create<GameState>((set, get) => {
  // Shared by every simple action below: mutate the character, capture
  // whatever new lines that mutation pushed to yearLog, and surface them
  // as the result popup. This is what makes every one of these actions
  // show "here's what happened" without each one wiring that up by hand -
  // add a new action by calling this, not by hand-rolling get/set/persist.
  function applyToCharacter(mutate: (c: Character) => void) {
    const character = get().character;
    if (!character) return;
    const before = character.yearLog.length;
    mutate(character);
    const taken = harvestNotices(character, before);
    const newLines = character.yearLog.slice(before).filter((l) => !taken.includes(l));
    set({
      character: { ...character },
      actionResultLines: newLines.length > 0 ? newLines : get().actionResultLines,
    });
    persist(character, get().screen, get().worldState);
  }

  function applyToCharacterWithWorld(mutate: (c: Character, world: WorldState) => void) {
    const character = get().character;
    const worldState = get().worldState;
    if (!character) return;
    const before = character.yearLog.length;
    mutate(character, worldState);
    const taken = harvestNotices(character, before);
    const newLines = character.yearLog.slice(before).filter((l) => !taken.includes(l));
    set({
      character: { ...character },
      actionResultLines: newLines.length > 0 ? newLines : get().actionResultLines,
    });
    persist(character, get().screen, worldState);
  }

  // For an action that can chain a pendingEvent (a real multi-step choice,
  // e.g. hookup's protection screen or a caught crime's arrest sequence):
  // show the next EventModal screen instead of the result popup while the
  // chain continues, and only surface the popup once it actually resolves.
  function applyChained(mutate: (c: Character, world: WorldState) => LifeEvent | null | undefined) {
    const character = get().character;
    const worldState = get().worldState;
    if (!character) return;
    const before = character.yearLog.length;
    const next = mutate(character, worldState);
    const newLines = character.yearLog.slice(before);
    set({
      character: { ...character },
      pendingEvent: next ?? get().pendingEvent,
      actionResultLines: !next && newLines.length > 0 ? newLines : get().actionResultLines,
    });
    persist(character, get().screen, worldState);
  }

  return {
    screen: "start",
    character: null,
    worldState: createInitialWorldState(),
    pendingEvent: null,
    actionResultLines: null, heldEvent: null, resultChanges: null,
    hydrated: false,

    hydrate: async () => {
      await initSlots();
      setSlotHandlers({
        // the cloud had a newer copy of the life being played (and this device hadn't changed it): swap it in
        applyRemote: (_id, file) => {
          if (!file.character) return;
          const pendingEvent = file.screen === "home" ? nextDecisionEvent(file.character, file.worldState) : null;
          set({ character: file.character, worldState: file.worldState, screen: file.screen, pendingEvent, actionResultLines: null, heldEvent: null, resultChanges: null });
        },
        // that life was deleted on another device
        activeRemoved: () => set({ screen: "start", character: null, pendingEvent: null, actionResultLines: null, heldEvent: null, resultChanges: null }),
      });
      const id = activeSlotId();
      const file = id ? await loadSlotFile(id) : null;
      if (file?.character) {
        // a decision the player still owed an answer to when they closed the app comes back too
        const pendingEvent = file.screen === "home" ? nextDecisionEvent(file.character, file.worldState) : null;
        set({ character: file.character, screen: file.screen, worldState: file.worldState, pendingEvent, hydrated: true });
      } else {
        if (id) setActive(null);
        set({ hydrated: true });
      }
      startCloud();
    },

    openLife: async (id) => {
      const prev = activeSlotId();
      setActive(id); // first, so a backup that has to be promoted lands in this slot
      const file = await loadSlotFile(id);
      if (!file?.character) { setActive(prev); return { ok: false, error: "That life couldn't be opened. It may be damaged." }; }
      const pendingEvent = file.screen === "home" ? nextDecisionEvent(file.character, file.worldState) : null;
      set({ character: file.character, screen: file.screen, worldState: file.worldState, pendingEvent, actionResultLines: null, heldEvent: null, resultChanges: null });
      return { ok: true };
    },

    deleteLife: async (id) => {
      const wasActive = activeSlotId() === id;
      await deleteSlot(id);
      if (wasActive) set({ screen: "start", character: null, pendingEvent: null, actionResultLines: null, heldEvent: null, resultChanges: null });
    },

    startNewLife: (firstName, lastName, gender, region, avatarSeed, options) => {
      if (slotsFull() && !activeSlotId()) return;
      const character = createCharacter(firstName, lastName, gender, region, avatarSeed, options);
      set({ character, screen: "home", pendingEvent: null, actionResultLines: null, heldEvent: null });
      persist(character, "home", get().worldState);
    },

    continueLine: (heirId) => {
      const prev = get().character;
      if (!prev) return;
      const next = continueFamilyLine(prev, heirId);
      if (!next) return;
      set({ character: next, screen: "home", pendingEvent: null, actionResultLines: null, heldEvent: null });
      persist(next, "home", get().worldState);
    },

    beginLife: (character) => {
      if (slotsFull() && !activeSlotId()) return; // the start screen asks the player to free a slot first
      set({ character, screen: "home", pendingEvent: null, actionResultLines: null, heldEvent: null });
      persist(character, "home", get().worldState);
    },

    ageUp: (fast = false) => {
      const character = get().character;
      const worldState = get().worldState;
      if (!character || !character.alive) return;
      const result = engineAgeUp(character, worldState, { skipRandomEvents: fast });
      if (result.died) {
        set({ character: { ...character }, worldState: { ...worldState }, screen: "gameover", actionResultLines: null, heldEvent: null });
        persist(character, "gameover", worldState);
        return;
      }
      set({
        character: { ...character },
        worldState: { ...worldState },
        pendingEvent: result.pendingEvent ?? null,
        actionResultLines: null, heldEvent: null,
      });
      persist(character, "home", worldState);
    },

    chooseEventOption: (choiceIndex) => {
      const { character, pendingEvent, worldState } = get();
      if (!character || !pendingEvent) return;
      const before = character.yearLog.length;
      const snap = snapshot(character);
      // a chained follow-up (e.g. the court sequence) becomes the next
      // pendingEvent instead of clearing it - same EventModal, next screen
      const next = engineResolveEvent(character, worldState, pendingEvent, choiceIndex);
      // an event choice can end the character's own life (Surrender's
      // confirm step) - check the same way attack()'s direct action does,
      // since nothing else here would otherwise notice and route to gameover.
      if (!character.alive) {
        set({ character: { ...character }, worldState: { ...worldState }, screen: "gameover", pendingEvent: null, actionResultLines: null, heldEvent: null });
        persist(character, "gameover", worldState);
        return;
      }
      const taken = harvestNotices(character, before);
      const newLines = character.yearLog.slice(before).filter((l) => !taken.includes(l));
      // Show what the choice did BEFORE the next popup, even when another one follows (a queued
      // decision, a chained step that said something): hold the next one back until it's read.
      const chips = changesBetween(snap, character);
      // only story beats and decisions hold the next popup back; small events keep their old pace
      const big = /^arc-/.test(pendingEvent.id) || pendingEvent.id.includes("-dec-") || /^ripple-/.test(pendingEvent.id);
      if (big && next && newLines.length > 0) {
        set({ character: { ...character }, pendingEvent: null, heldEvent: next, actionResultLines: newLines, resultChanges: { for: newLines, items: chips } });
      } else {
        const show = !next && newLines.length > 0;
        set({
          character: { ...character },
          pendingEvent: next ?? null,
          actionResultLines: show ? newLines : get().actionResultLines,
          resultChanges: show ? { for: newLines, items: chips } : get().resultChanges,
        });
      }
      persist(character, get().screen, worldState);
    },

    clearActionResult: () => {
      const held = get().heldEvent;
      set({ actionResultLines: null, heldEvent: null, ...(held ? { pendingEvent: held } : {}) });
    },

    // changing your look in the mirror: cosmetic only, saved straight away
    setAppearance: (appearance) => {
      const character = get().character;
      if (!character) return;
      character.appearance = { ...appearance };
      set({ character: { ...character } });
      persist(character, get().screen, get().worldState);
    },

    dismissNotice: (id) => {
      const character = get().character;
      if (!character) return;
      dismissNoticeEngine(character, id);
      set({ character: { ...character } });
      persist(character, get().screen, get().worldState);
    },

    nameBaby: (name) => {
      const character = get().character;
      if (!character || !character.pendingBabyId) return;
      const baby = character.relationships.find((r) => r.id === character.pendingBabyId);
      const trimmed = name.trim();
      // a first name alone gets the family name, like the suggestions do
      if (baby && trimmed) baby.name = trimmed.includes(" ") ? trimmed : `${trimmed} ${character.lastName}`;
      character.pendingBabyId = undefined;
      set({ character: { ...character } });
      persist(character, get().screen, get().worldState);
    },

    // an application becomes a chained interview popup (see engine/jobs.ts)
    startApplication: (listing) => {
      if (get().pendingEvent || get().character?.pendingBabyId) return;
      applyChained((c, world) => engineStartApplication(c, world, listing));
    },
    quitWork: (kind) => applyToCharacter((c) => engineQuitWork(c, kind)),
    doGig: (key) => applyToCharacter((c) => engineDoGig(c, key)),
    spendTimeWith: (relationshipId) => applyToCharacter((c) => engineSpendTimeWith(c, relationshipId)),
    haveConversation: (relationshipId) => applyToCharacter((c) => engineHaveConversation(c, relationshipId)),
    textRelationship: (relationshipId) => applyToCharacter((c) => engineTextRelationship(c, relationshipId)),
    callRelationship: (relationshipId) => applyToCharacter((c) => engineCallRelationship(c, relationshipId)),
    bootyCall: (relationshipId) => applyToCharacter((c) => engineBootyCall(c, relationshipId)),
    sendGift: (relationshipId, amount) => applyToCharacter((c) => engineSendGift(c, relationshipId, amount)),
    buyCar: (listing, financed) => applyToCharacter((c) => engineBuyCar(c, listing, !!financed)),
    serviceCar: () => applyToCharacter((c) => { engineServiceCar(c); }),
    renovate: () => applyToCharacter((c) => { engineRenovate(c); }),
    streetAct: (kind) => applyToCharacter((c) => { const r = engineStreetAct(c, kind); if (!r.ok) c.yearLog.push(r.msg); }),
    setSleep: (spot) => applyToCharacter((c) => { const r = engineSetSleep(c, spot); c.yearLog.push(r.msg); }),
    fundDeposit: (amount) => applyToCharacter((c) => { depositFund(c, amount); }),
    fundWithdraw: (amount) => applyToCharacter((c) => { withdrawFund(c, amount); }),
    chooseAmbition: (key) => applyToCharacter((c) => { engineChooseAmbition(c, key); }),
    dropAmbition: () => applyToCharacter((c) => { engineDropAmbition(c); }),
    donate: (amount) => applyToCharacter((c) => { engineDonate(c, amount); }),
    setWill: (to) => applyToCharacter((c) => { engineSetWill(c, to); }),
    fundAuto: (pct) => applyToCharacter((c) => { setAutoSave(c, pct); }),
    sellCar: () => applyToCharacter((c) => engineSellCar(c)),
    buyHome: (listing) => applyToCharacter((c) => { if (engineBuyHome(c, listing)) afterBuyHome(c); }),
    sellHome: () => applyToCharacter((c) => { engineSellHome(c); afterSellHome(c); }),
    moveToCity: (cityKey, rentKey) => applyToCharacter((c) => { const city = cityByKey(cityKey); if (city) moveTo(c, city, rentKey); }),
    rentPlace: (rentKey) => applyToCharacter((c) => { rentPlace(c, rentKey); }),
    moveBackHome: () => applyToCharacter((c) => { moveBackHome(c); }),
    setDiet: (d) => applyToCharacter((c) => { engineSetDiet(c, d); }),
    setRoutine: (r) => applyToCharacter((c) => { engineSetRoutine(c, r); }),
    doCheckup: () => applyToCharacter((c) => { engineCheckup(c); }),
    useSubstance: (k) => applyToCharacter((c) => { engineUse(c, k); }),
    quitSubstance: (k, m) => applyToCharacter((c) => { engineQuit(c, k, m); }),
    setFaith: (k) => applyToCharacter((c) => { engineSetFaith(c, k); }),
    togglePractising: () => applyToCharacter((c) => { togglePractising(c); }),
    toggleMeditation: () => applyToCharacter((c) => { toggleMeditation(c); }),
    toggleVolunteering: () => applyToCharacter((c) => { toggleVolunteering(c); }),
    takeUpHobby: (k) => applyToCharacter((c) => { engineTakeUp(c, k); }),
    dropHobby: (k) => applyToCharacter((c) => { engineDropHobby(c, k); }),
    hobbyShowcase: (k) => applyToCharacter((c) => { engineShowcase(c, k); }),
    toggleBucket: (k) => applyToCharacter((c) => { engineToggleBucket(c, k); }),
    openChannel: (platform, niche, handle) => applyToCharacterWithWorld((c, w) => { engineOpenChannel(c, w, platform, niche, handle); }),
    closeChannel: (platform) => applyToCharacter((c) => { engineCloseChannel(c, platform); }),
    setChannelPlan: (platform, patch) => applyToCharacter((c) => { engineSetPlan(c, platform, patch); }),
    creatorAction: (platform, key, arg) => applyToCharacterWithWorld((c, w) => { engineCreatorAction(c, w, platform, key, arg); }),
    buyFollowers: (platform, thousands) => applyToCharacterWithWorld((c, w) => { engineBuyFollowers(c, w, platform, thousands); }),
    answerInbox: (id, key) => applyToCharacterWithWorld((c, w) => { engineAnswerInbox(c, w, id, key); }),
    hireTeam: (role) => applyToCharacter((c) => { engineHireTeam(c, role); }),
    fireTeam: (role) => applyToCharacter((c) => { engineFireTeam(c, role); }),
    launchMembers: (platform) => applyToCharacter((c) => { engineLaunchMembers(c, platform); }),
    launchMerch: (platform) => applyToCharacter((c) => { engineLaunchMerch(c, platform); }),
    setWorkMode: (mode) => applyToCharacter((c) => { setWorkMode(c, mode); }),
    askRaise: () => applyToCharacterWithWorld((c, w) => { askForRaise(c, w); }),
    askPromotion: () => applyToCharacterWithWorld((c, w) => { askForPromotion(c, w); }),
    takeTimeOff: () => applyToCharacterWithWorld((c, w) => { engineTimeOff(c, w); }),
    askFlex: () => applyChained((c) => engineFlex(c)),
    hostGathering: () => applyChained((c) => engineHost(c)),
    makeFriends: () => applyChained((c) => engineMakeFriends(c)),
    doNetwork: () => applyToCharacter((c) => { engineNetwork(c); }),
    takeCourse: () => applyToCharacter((c) => { engineCourse(c); }),
    toggleUnion: () => applyToCharacter((c) => { toggleUnion(c); }),
    retireNow: () => applyToCharacter((c) => { retire(c); }),
    startBusiness: (key, name) => applyToCharacter((c) => { startBusiness(c, key, name); }),
    hireStaff: () => applyToCharacter((c) => { hire(c); }),
    fireStaff: () => applyToCharacter((c) => { fireStaff(c); }),
    bizMarketing: () => applyToCharacterWithWorld((c, w) => { marketing(c, w); }),
    expandBiz: () => applyToCharacter((c) => { expand(c); }),
    sellBiz: () => applyToCharacter((c) => { sellBusiness(c); }),
    closeBiz: () => applyToCharacter((c) => { closeBusiness(c); }),
    addCompany: (key, name, mode) => applyToCharacter((c) => { addHolding(c, key, name, mode); }),
    hireMgr: (id, tier) => applyToCharacter((c) => { hireManager(c, id, tier); }),
    dismissMgr: (id) => applyToCharacter((c) => { dismissManager(c, id); }),
    holdingAct: (id, what) => applyToCharacterWithWorld((c, w) => { holdingAction(c, w, id, what); }),
    sellCompany: (id) => applyToCharacter((c) => { sellHolding(c, id); }),
    goPublic: (pct) => applyToCharacter((c) => { engineGoPublic(c, pct); }),
    takePrivate: () => applyToCharacter((c) => { engineTakePrivate(c); }),
    buyLux: (key) => applyToCharacter((c) => { buyLuxury(c, key); }),
    sellLux: (key) => applyToCharacter((c) => { sellLuxury(c, key); }),
    buyRental: (listing) => applyToCharacter((c) => { buyRental(c, listing); }),
    sellRental: (index) => applyToCharacter((c) => { sellRental(c, index); }),
    declareBankruptcy: () => applyToCharacter((c) => { declareBankruptcy(c); }),
    applyVisa: (dest, route, cityKey) => applyToCharacter((c) => { engineApplyVisa(c, dest, route, cityKey); }),
    withdrawVisa: () => applyToCharacter((c) => { engineWithdrawVisa(c); }),
    naturalise: () => applyToCharacter((c) => { engineNaturalize(c); }),
    returnHomeAbroad: (dest) => applyToCharacter((c) => { if (dest) engineReturnTo(c, dest); else engineLeaveAbroad(c); }),
    takeTrip: (dest) => applyToCharacter((c) => { engineTakeTrip(c, dest); }),
    studyLanguage: (lang) => applyToCharacter((c) => { engineStudyLanguage(c, lang); }),
    sendMoneyHome: (amount) => applyToCharacter((c) => { engineSendMoneyHome(c, amount); }),
    setLifestyle: (key) => applyToCharacter((c) => { setLifestyle(c, key); }),
    takeOutLoan: (listing) => applyToCharacter((c) => engineTakeOutLoan(c, listing)),
    openCreditCard: (listing) => applyToCharacter((c) => engineOpenCreditCard(c, listing)),
    payDownLoan: (loanId, amount) => applyToCharacter((c) => enginePayDownLoan(c, loanId, amount)),
    consolidateDebts: () => applyToCharacter((c) => { engineConsolidate(c); }),
    startCounselling: () => applyToCharacter((c) => { engineStartCounselling(c); }),
    chargeCard: (loanId, amount) => applyToCharacter((c) => engineChargeCard(c, loanId, amount)),
    buyStock: (ticker, shares) => applyToCharacterWithWorld((c, world) => engineBuyStock(c, world, ticker, shares)),
    sellStock: (ticker, shares) => applyToCharacterWithWorld((c, world) => engineSellStock(c, world, ticker, shares)),
    setContributionRate: (ratePercent) => applyToCharacter((c) => engineSetContributionRate(c, ratePercent)),
    withdrawRetirement: (amount) => applyToCharacter((c) => engineWithdrawRetirement(c, amount)),
    petitionExpungement: () => applyToCharacter((c) => enginePetitionExpungement(c)),
    layLow: () => applyToCharacter((c) => { engineLayLow(c); }),
    goStraight: () => applyToCharacter((c) => { const r = engineGoStraight(c); if (!r.ok) c.yearLog.push(r.msg); }),
    buyFront: (type) => applyToCharacter((c) => { const r = engineBuyFront(c, type); if (!r.ok) c.yearLog.push(r.msg); }),
    launderMoney: (key, amount) => applyToCharacter((c) => { const r = engineLaunder(c, key, amount); if (!r.ok) c.yearLog.push(r.msg); }),
    recruitCrew: (id) => applyToCharacter((c) => { const r = engineRecruit(c, id); if (!r.ok) c.yearLog.push(r.msg); }),
    dismissCrew: (id) => applyToCharacter((c) => { engineDismiss(c, id); }),
    crewCut: (id, delta) => applyToCharacter((c) => { engineSetCut(c, id, delta); }),
    startScore: (key) => applyChained((c, world) => engineStartScore(c, world, key)),
    doVenue: (venue) => applyToCharacter((c) => engineApplyVenue(c, venue)),
    visitDoctor: () => applyToCharacter((c) => engineVisitDoctor(c)),
    seeTherapist: () => applyToCharacter((c) => engineSeeTherapist(c)),
    setStudyMode: (mode) => applyToCharacter((c) => engineSetStudyMode(c, mode)),
    setCourseLoad: (load) => applyToCharacter((c) => engineSetCourseLoad(c, load)),
    askTeacherForHelp: (id) => applyToCharacter((c) => engineAskTeacherForHelp(c, id)),
    seeCounsellor: () => applyChained((c) => engineSeeCounsellor(c)),
    changeSchool: (kind) => applyToCharacter((c) => engineChangeSchool(c, kind)),
    respondToBullying: (action) => applyToCharacter((c) => engineRespondToBullying(c, action)),
    dropOutOfSchool: () => applyToCharacter((c) => engineDropOutOfSchool(c)),
    takeGED: () => applyToCharacter((c) => engineTakeGED(c)),
    quitClub: (label) => applyToCharacter((c) => engineQuitClub(c, label)),
    switchClique: (clique) => applyToCharacter((c) => engineSwitchClique(c, clique)),
    treatCondition: (key) => applyToCharacter((c) => engineTreatCondition(c, key)),
    buyInsurance: () => applyToCharacter((c) => engineBuyInsurance(c)),
    takeLesson: (skill) => applyToCharacter((c) => engineTakeLesson(c, skill)),
    approachProspect: (p) => applyChained((c) => engineApproachProspect(c, p)),
    goOnBlindDate: () => applyChained((c) => engineBlindDate(c)),
    setUpByFriend: (friendId) => applyChained((c) => { const f = c.relationships.find((x) => x.id === friendId); return f ? engineSetUpByFriend(c, f) : null; }),
    toggleBirthControl: () => applyToCharacter((c) => engineToggleBirthControl(c)),
    getSterilized: () => applyToCharacter((c) => engineGetSterilized(c)),
    tryConception: (method) => applyToCharacter((c) => engineTryConception(c, method)),
    takeVacation: (vacation) => applyToCharacter((c) => engineTakeVacation(c, vacation)),
    joinClub: (club) => applyToCharacter((c) => engineJoinClub(c, club)),
    facultyAction: (relationshipId, kind) => applyToCharacter((c) => engineFacultyAction(c, relationshipId, kind)),
    changeMajor: (major) => applyToCharacter((c) => engineChangeMajor(c, major)),
    dropOutOfCollege: () => applyToCharacter((c) => engineDropOutOfCollege(c)),
    sitExam: (prep) => applyToCharacter((c) => engineSitExam(c, prep)),
    askForLetter: (id) => applyToCharacter((c) => engineAskForLetter(c, id)),
    applyToUniversities: (ids, major) => applyChained((c) => engineApplyToUniversities(c, ids, major)),
    applyToGrad: (ids, prog) => applyChained((c) => engineApplyToGrad(c, ids, prog)),
    startTrade: (key) => applyToCharacter((c) => engineStartTrade(c, key)),
    setHousing: (key) => applyToCharacter((c) => engineSetHousing(c, key)),
    transferTo: (id) => applyToCharacter((c) => engineTransferTo(c, id)),
    seduceFaculty: (relationshipId) => applyToCharacter((c) => engineSeduceFaculty(c, relationshipId)),

    // hookup/commitCrime/surrender/attack can all chain a real multi-step
    // choice (protection screen, arrest/trial, manslaughter charge, the
    // surrender confirm) - see applyChained() above.
    hookup: () => applyChained((c) => engineHookup(c)),
    commitCrime: (crimeId) => applyChained((c, world) => engineCommitCrime(c, crimeId, world)),
    surrender: () => applyChained((c) => engineSurrender(c)),
    // one entry point for everything on a person's sheet (talk, gifts, money,
    // outings...) - conversations/pickers come back as chained popups
    personAction: (relationshipId, key, amount) => {
      // the sheet is hidden while a popup is up, but never let an action
      // replace a decision that's still waiting for an answer
      if (get().pendingEvent || get().character?.pendingBabyId) return;
      applyChained((c, world) => engineRunPersonAction(c, world, relationshipId, key, amount));
    },

    toggleFavorite: (relationshipId) =>
      applyToCharacter((c) => {
        const r = c.relationships.find((x) => x.id === relationshipId);
        if (r) r.favorite = !r.favorite;
      }),

    attack: (relationshipId) => {
      const character = get().character;
      const worldState = get().worldState;
      if (!character) return;
      const before = character.yearLog.length;
      // a rare tragic escalation can end the character's own life, same as
      // a natural ageUp() death - check for it the same way that path does.
      const followUp = engineAttack(character, relationshipId, get().worldState);
      if (!character.alive) {
        set({ character: { ...character }, worldState: { ...worldState }, screen: "gameover", actionResultLines: null, heldEvent: null });
        persist(character, "gameover", worldState);
        return;
      }
      const newLines = character.yearLog.slice(before);
      set({
        character: { ...character },
        pendingEvent: followUp ?? get().pendingEvent,
        actionResultLines: !followUp && newLines.length > 0 ? newLines : get().actionResultLines,
      });
      persist(character, get().screen, worldState);
    },

    restart: () => {
      // the life stays in its slot; this just steps away from it
      setActive(null);
      set({ screen: "start", character: null, pendingEvent: null, actionResultLines: null, heldEvent: null });
    },

    ageUpMany: (years) => {
      const limit = years === "event" ? 60 : years;
      for (let i = 0; i < limit; i++) {
        const s = get();
        if (s.screen !== "home" || !s.character || !s.character.alive) break;
        // something is waiting on the player: stop here so nothing gets skipped
        if (s.pendingEvent || s.character.pendingBabyId) break;
        // bad news and warnings stop the run; good news waits in the queue
        if ((s.character.notices ?? []).some((n) => n.tone === "bad" || n.tone === "warn")) break;
        get().ageUp(true);
      }
      // a long run shouldn't leave a wall of pop-ups: keep the last few happy headlines (they're in the life log anyway)
      const c = get().character;
      if (c && (c.notices ?? []).length > 4) {
        const keep = (c.notices ?? []).filter((n) => n.tone === "bad" || n.tone === "warn");
        const rest = (c.notices ?? []).filter((n) => n.tone !== "bad" && n.tone !== "warn").slice(-3);
        c.notices = [...keep, ...rest];
        set({ character: { ...c } });
        persist(c, get().screen, get().worldState);
      }
    },

    exportSave: () => {
      const { character, worldState, screen } = get();
      if (!character) return "";
      return encodeSave({ character, worldState, screen: screen === "gameover" ? "gameover" : "home" });
    },

    importSave: (text) => {
      const r = decodeSave(text);
      if (!r.ok) return { ok: false, error: r.error };
      if (slotsFull()) return { ok: false, error: "All your life slots are full. Delete one first." };
      setActive(null); // a pasted life gets a slot of its own; it never replaces the one you were in
      const c = r.payload.character;
      const worldState = r.payload.worldState ?? get().worldState;
      const screen: Screen = r.payload.screen === "gameover" || !c.alive ? "gameover" : "home";
      const pendingEvent = screen === "home" ? nextDecisionEvent(c, worldState) : null;
      set({ character: c, worldState, screen, pendingEvent, actionResultLines: null, heldEvent: null });
      persist(c, screen, worldState);
      return { ok: true };
    },
  };
});
