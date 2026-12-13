export type Gender = "male" | "female" | "nonbinary";

export type RegionKey = "us" | "uk" | "nigeria" | "japan" | "brazil" | "canada" | "australia" | "germany" | "france" | "india" | "mexico" | "southkorea";

export type Stats = {
  health: number;
  happiness: number;
  smarts: number;
  looks: number;
};

export type StatKey = keyof Stats;

export type EducationStage =
  | "none"
  | "elementary"
  | "middle"
  | "high"
  | "college"
  | "graduated";

export type RelationType =
  | "mother"
  | "father"
  | "sibling"
  | "friend"
  | "partner"
  | "child"
  | "ex"
  | "classmate"
  | "teacher"
  | "coworker"
  | "grandchild";

export type TextMessage = {
  text: string;
  fromPlayer: boolean;
  age: number;
};

// How the relationship is going in the big picture, separate from `level`:
// "distant" = drifted apart from neglect, "estranged" = cut off (blocked, a
// falling-out), "placed" = a child placed for adoption.
export type PersonStatus = "active" | "distant" | "estranged" | "placed";

// Biological role for conception logic, separate from gender identity.
export type Bio = "female" | "male";

export type AdoptionKind = "open" | "semiOpen" | "closed";

export type Pregnancy = {
  carrier: "player" | "partner" | "surrogate";
  carrierId?: string; // the relationship who is carrying, when it isn't you
  otherParentId?: string; // the other parent (a partner, or someone from a hookup)
  conceivedAge: number; // the player's age when it began; the baby arrives the year after
  plan: "keep" | "adopt";
};

export type Relationship = {
  id: string;
  name: string;
  type: RelationType;
  level: number; // 0-100
  alive: boolean;
  engaged?: boolean;
  married?: boolean;
  messages?: TextMessage[];

  // ---- people-who-feel-real fields; all optional so old saves still load
  // (engine/people.ts backfillPeople() fills them in lazily) ----
  gender?: Gender;
  // The person's birth year relative to the player's: age = player.age -
  // bornOffset while alive (negative = born before the player). Nothing
  // ticks; see ageOf() in engine/people.ts.
  bornOffset?: number;
  traits?: string[];
  job?: string; // display only ("Nurse", "Retired", "Student")
  health?: number; // 0-100, hidden-ish; shown as a dot/chip
  conditions?: string[];
  favor?: number; // hidden 0-100: how much this person would do for you
  fertility?: number; // hidden 0-100
  status?: PersonStatus;
  diedAge?: number; // the person's own age when they died (set with alive:false)
  causeOfDeath?: string;
  funeral?: string; // how they were laid to rest
  blocked?: boolean; // you or they cut contact off
  bio?: Bio;
  onBC?: boolean; // they're on birth control
  coParent?: string; // relationship id of the child's other parent, when known
  adoption?: { kind: AdoptionKind; age: number }; // this child was placed for adoption
  hidden?: boolean; // not shown (a closed adoption until they find you)
  adopted?: boolean; // this child joined your family through adoption
  // someone you are seeing but haven't made official: how far it's got and how it feels
  casual?: boolean; // you sleep together without being a couple, and you've both said so
  intimate?: number; // nights together while not a couple
  coParenting?: { mode: "shared" | "money" | "none"; since: number }; // a child you share without being together
  unaware?: boolean; // they have a child they haven't been told about
  // ---- unfaithfulness (engine/affair.ts) ----
  affair?: { since: number; last: number; times: number; ongoing?: boolean; known?: boolean; heat?: number; risk?: number; cover?: number; paused?: boolean; promised?: number; loved?: boolean }; // this person is who you were unfaithful with
  trust?: number; // a partner: how much they trust you (0-100; unset = full)
  strayed?: { age: number; times: number }; // a partner who has been unfaithful to you
  boss?: boolean; // a coworker who is your boss
  union?: Union; // a partner: how the two of you are, underneath the bond
  ring?: { name: string; cost: number; key: string }; // the one you bought
  refusedAge?: number; // the age you asked and they said not yet
  inlaws?: { mother: string; father: string; regard: number }; // their family: who they are, and what they make of you (-3..3)
  courtship?: { stage: "talking" | "dating"; dates: number; spark: number; since: number; seen?: number; via: "app" | "friend" | "work" | "out" | "chance" | "school"; setUpBy?: string };
  noticed?: string[]; // things you noticed about them on dates: "+ kind to the staff", "- talks over you"
  wealth?: number; // hidden 0-100: how much money they could spare
  harass?: number; // ex: how much unwanted contact you've made lately (decays yearly)
  incidents?: number; // ex: how many times it's escalated (drive-bys, showing up, their own harassment)
  // a restraining order between you: by "them" (they filed against you) or "you"
  order?: { by: "you" | "them"; untilAge: number; ignoring?: boolean };
  // a child of yours: hidden growth values that shape how they turn out
  care?: ParentCare; // alpha.26: a mother or father who needs looking after
  // alpha.30: a grandchild (engine/grandkids.ts): how much of you they get, and what's passed between you
  grand?: { time?: number; beats?: string[]; spoil?: number; trust?: number; skill?: string; helped?: boolean; heard?: boolean; seen?: number; great?: boolean; partnered?: boolean; kids?: number; rough?: number; path?: "college" | "work" | "trade" | "gap"; met?: boolean; wed?: boolean; helpedYr?: number };
  kid?: {
    smarts: number;
    discipline: number;
    resent: number; // times you've pushed and been refused - makes them touchier
    path?: "college" | "work" | "gap"; // what they did at 18
    partnered?: boolean;
    grandKids?: number;
    // ---- alpha.25: a child as a person (engine/kidLife.ts) ----
    mood?: number; // 0-100 how they're doing underneath
    seen?: number; // 0-100 how much they feel you see them
    school?: number; // 0-100 how school is going
    friends?: number; // 0-100 their own social life
    gift?: KidGift; // what they're naturally drawn to (read off their id, so it never changes)
    fed?: boolean; // you backed it (lessons, a team)
    edge?: number; // 0-100 how close to trouble they run
    time?: number; // points of real time you gave them this year (resets each birthday)
    care?: "family" | "daycare" | "nanny"; // who looks after them while you work (under 6)
    home?: "home" | "away" | "back"; // an adult child: where they live
    rift?: number; // years the bond has been very low
    chosen?: "college" | "work" | "gap" | "gift"; // the road they said they wanted at 17
    low?: number; // years they've been low
    told?: boolean; // they've told you something about who they are
    met?: boolean; // you've met the person they're seeing
    beats?: string[];
  };
  treated?: boolean; // their serious illness is being treated (lowers their mortality)
  lowYears?: number; // consecutive years the bond has been very low
  ledger?: number; // money owed: positive = they owe you, negative = you owe them
  // how many times each interaction has been used this year (the year is the
  // player's age when it started; the counters reset when it changes)
  yr?: { age: number; n: Record<string, number> };
  giftLog?: { age: number; item: string }[];
  likesKnown?: string[]; // taste tags you've learned from how they reacted
  seen?: string[]; // conversation scenes already played with them
  dates?: number; // teen dating: dates/outings had together
  kissed?: boolean; // teen dating: first kiss happened
  // ---- people who remember (v2.14) ----
  mem?: PersonMem[]; // specific things they remember about you (engine/personMemory.ts)
  goal?: PersonGoal; // something they're working towards (and may ask you to help with)
  rival?: { since: number; why: string }; // they're working against you
  owedStrikes?: number; // times you've dodged paying them back
  // ---- the relationship overhaul (v2.15) ----
  history?: HistoryEntry[]; // what's happened between you, newest last (capped)
  favorite?: boolean; // starred: first in your circle and on the map
  met?: number; // your age when you met (friends, coworkers, partners)
  known?: string[]; // what you've learned about who they are (engine/knowing.ts): values, quirk, want, fear, past, secret
  pal?: Pal; // a friend: where you met, what their own life is doing, what you've been through together (engine/friends.ts)
};

// ---- friends (engine/friends.ts) ----
export type FriendOrigin = "childhood" | "school" | "work" | "neighbour" | "hobby" | "abroad" | "chance" | "online";
export type Pal = {
  how: FriendOrigin;
  life?: { mate?: "single" | "partnered" | "married" | "divorced"; kids?: number; away?: boolean; struggle?: "job" | "drink" | "low" | "money"; since?: number };
  stood?: boolean; // you stood up at their wedding
  godchild?: boolean; // you are godparent to their child
  staying?: number; // age at which they moved onto your sofa
  beats?: string[]; // one-off scenes already played with them ("wedding", "baby"...)
  last?: number; // age of the last real scene together
};
export type KidGift = "music" | "sport" | "art" | "science" | "words" | "making";
export type Parenting = {
  warm: number; // 0-100: how much they get from you that isn't rules
  firm: number; // 0-100: how much structure they get
  qAge?: number; // age at which this year's kid scene was queued
  beats?: string[];
};

export type Social = {
  best?: string; // relationship id of your best friend
  bestSince?: number;
  lonely: number; // consecutive years without anyone close
  qAge?: number; // age at which this year's social scene was queued
  met?: Record<string, number>; // group key -> age you last all got together
  host?: number; // age you last hosted
  made?: number; // age you last made a friend on purpose
  offered?: number; // age a friend last offered you a lifeline
  askedLonely?: number; // age you were last asked what you were going to do about the quiet
  beats?: string[];
};

// ---- a partnership's health (engine/union.ts) ----
export type UnionIssueKey = "hours" | "money" | "kids" | "inlaws" | "drink" | "secret" | "dream" | "spark" | "unheard" | "future" | "uprooted" | "illness" | "tight";
export type UnionIssue = { key: UnionIssueKey; since: number; w: number; aired?: boolean };
export type Union = {
  since: number; // your age when you became a couple
  close: number; // 0-100: how known and heard each of you feels
  spark: number; // 0-100: desire and romance
  strain: number; // 0-100: the weight of outside pressure this year
  why: string[]; // what's causing it, named
  issues: UnionIssue[]; // what is wrong between you; aired = they've said it out loud
  promises?: { key: UnionIssueKey; age: number }[]; // what you said you'd change
  talked?: number; // age you last asked how you really were
  fought?: number; // age of the last real argument
  qAge?: number; // last age a partnership decision was queued (one a year at most)
  sep?: { since: number; by: "you" | "them"; leaver: "you" | "them" }; // living apart
  tried?: number; // counselling sessions
  helped?: number; // age of the last session
  rebuilding?: number; // age a rebuilding stretch began
  vows?: number; // age you last renewed your vows
  shared?: number; // age you took on a bigger share of the home and kids
  mid?: number; // age their midlife stirred
  low?: number; // years the partnership has been all but dead
  moves?: number; // your move count when last read
  gone?: Partial<Record<UnionIssueKey, number>>; // years a cause has been absent
};

export type HistoryEntry = { age: number; text: string; icon?: string };

// What a person remembers about you. w is how it sits with them: positive is warmth, negative is a grudge.
// One story between you and a person: where it's up to, when it comes due next, what's been decided.
export type ArcRecord = { key: string; relId: string; stage: string; startedAge: number; nextAge: number; data?: Record<string, string | number | boolean>; done?: boolean; outcome?: string };
export type PersonMem = { kind: string; age: number; text: string; w: number; used?: boolean; raised?: number };
export type PersonGoal = {
  kind: string; // business | house | degree | move | career | family
  since: number; // your age when they set it
  years: number; // how long it takes
  text: string; // "open a cafe"
  asked?: boolean; // they've already come to you about it
  help?: "backed" | "refused"; // what you did
  stake?: number; // money you put in for a share
};

export type JobKind = "parttime" | "fulltime";

export type CompanySize = "Small business" | "Mid-size" | "Large company" | "Corporation";

// A generated employer: every listing gets one (data/companies.ts).
export type Company = {
  name: string;
  industry: string;
  size: CompanySize;
  blurb: string;
  culture: string;
  benefits: string[];
  commute: string;
  stars: number; // 1-5 employee rating
};

export type Job = {
  title: string;
  salary: number; // per year (part-time: what the hours add up to)
  minAge: number;
  minSmarts?: number;
  requiresCollege?: boolean;
  requiresCleanRecord?: boolean;
  // ---- v2.1a: real listings ----
  kind?: JobKind;
  field?: string; // "Retail & Service", "Healthcare"...
  hours?: number; // per week
  minSkill?: { skill: SkillKey; level: number };
  needsMajor?: string[]; // a specific degree (Medicine, Law...)
  day?: string; // "a typical day"
  growth?: string; // where it leads
  company?: Company; // set once you actually work somewhere
  // ---- career (v2.6); set when you start the role, all optional for old saves ----
  baseTitle?: string; // the entry-level title this role grew from
  rung?: number; // 0 entry ... 5 executive
  perf?: number; // 0-100 job performance
  rapport?: number; // 0-100 how you get on with the boss and the team
  since?: number; // age you started this rung
  pip?: boolean; // on a performance improvement plan
  review?: { age: number; perf: number; verdict: string; note: string };
  wp?: Workplace; // alpha.21: the place itself - the boss, the mentor, the rival, how you feel about it
};

// ---- the workplace (alpha.21): everything about THIS employer that isn't a number on a pay slip ----
export type BossStyle = "backer" | "fair" | "hands-off" | "micromanager" | "credit-taker" | "volatile";
export type Workplace = {
  sat: number; // 0-100 how you feel about this job (shown as a word, driven by real things)
  why: string[]; // what moved it this year
  boss?: string; // relationship ids of the people who matter here
  mentor?: string;
  rival?: string;
  hrs: number; // the real working week, last time it was worked out
  flex?: "remote" | "hours"; // an arrangement you won: remote (no commute) or capped hours
  low?: number; // years in a row you've felt bad about it
  looking?: number; // age you started looking around quietly
  rumour?: number; // age redundancies were rumoured
  protect?: number; // age you were told you're safe
  contest?: { with: string; since: number; play: "work" | "team" | "undercut" | "concede" };
  crunch?: number; // age of a crunch year
  stretch?: number; // age you took a bigger load
  passed?: number; // age you were last passed over
  raised?: number; // age your pay or rung last moved
  qAge?: number; // one workplace story a year
  beats?: string[]; // things that have happened here, once
};
// what follows you from job to job
export type WorkLife = {
  rep: number; // 0-100 what your field thinks of you
  burn: number; // 0-100 burnout
  wins: { age: number; text: string }[]; // the moments you'd put on the story of your career
  leave?: { kind: "parental" | "medical" | "sabbatical"; since: number; pay: number };
  leaveSeen?: string; // the baby a leave was already offered for
  restAge?: number; // last year you took real time off
  noThanks?: number; // age you turned down a step up
};

// a big thing that happened, shown as its own popup instead of only in the life log
export type Notice = { id: string; title: string; text: string; icon: string; tone: "good" | "bad" | "warn" | "info" };

export type Unemployment = { since: number; lastSalary: number; yearsLeft: number; cause: "laidoff" | "fired" };

export type BusinessKey = string;
export type Business = {
  type: BusinessKey;
  name: string;
  since: number;
  reserve: number; // cash the business holds
  employees: number;
  rep: number; // 0-100
  level: number; // 1-5 size of the operation
  lastRevenue: number;
  lastProfit: number;
  totalProfit: number;
  badYears: number;
  sideline: boolean; // run alongside a day job
  marketAge?: number; // last year you ran marketing
};

// v2.16 Empire: companies you own beyond the flagship `c.business`.
export type Holding = Business & {
  id: string;
  acquired: number; // age you bought/started it
  managerId?: string; // relationship id of the general manager
  skill?: number; // manager's skill 20-95
  salary?: number; // manager's yearly pay (baseline-scaled at hire time)
  mgrSince?: number;
};
export type Ipo = { pct: number; index: number; since: number; raised: number };
export type Empire = { holdings: Holding[]; ipo?: Ipo | null; sold: number; lastEvent?: number };
export type LuxuryItem = { key: string; bought: number; paid: number; value: number };

// ---- body, mind and hobbies (v2.7) ----
export type Diet = "junk" | "normal" | "healthy" | "strict";
export type Routine = "none" | "light" | "regular" | "intense";
export type AddictionKey = "alcohol" | "nicotine" | "gambling" | "drugs" | "screen";
export type Addiction = { key: AddictionKey; level: number; since: number; clean?: number; quitting?: boolean; tried?: number; uses?: number };
export type HobbyState = { level: number; since: number; active: boolean; lastShow?: number; done?: string[] };

export type Rental = { name: string; value: number; rent: number; since: number; vacantYears?: number };

export type OwnedCar = {
  name: string;
  value: number;
  bought?: number; // age you bought it
  paid?: number; // what you paid
  cond?: number; // 0-100 condition: wears every year, service restores it
  serviced?: number; // last age it was serviced
  surchargeUntil?: number; // insurance is dearer until this age after a claim
};

export type OwnedHome = {
  name: string;
  value: number;
  mortgageBalance: number;
  yearlyPayment: number;
  apr?: number; // v2.17: mortgages carry interest set by your credit when you buy
  missed?: number; // years in a row you couldn't cover it
  damage?: number; // a bodged repair that will flare up again
  reno?: number; // age you last renovated
};

export type LoanKind = "personal" | "creditCard" | "student" | "auto";

export type Loan = {
  id: string;
  kind: LoanKind;
  deferred?: boolean; // student loans: no payments while you're enrolled
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
  limit?: number; // credit cards only
  missed?: number; // payments missed in a row (v2.17)
  defaulted?: boolean; // gone to collections: wages get garnished until it's cleared
  collateral?: "car"; // an auto loan: stop paying and the car is repossessed
};

export type PortfolioHolding = {
  ticker: string;
  shares: number;
  costBasis: number; // total $ paid, for gain/loss display
};

export type Retirement = {
  balance: number;
  contributionRate: number; // 0-0.5, fraction of gross salary
};

export type SkillKey = "music" | "singing" | "art" | "martialArts" | "acting" | "athletics" | "debate" | "coding" | "leadership";
export type Skills = Partial<Record<SkillKey, number>>;

export type DegreeLevel = "certificate" | "associate" | "bachelor" | "master" | "professional" | "doctorate";

export type Degree = {
  school: string;
  major: string;
  online: boolean;
  // ---- v2.3 (all optional so older degrees still load) ----
  level?: DegreeLevel;
  gpa?: number;
  honors?: string;
  age?: number; // when you finished
};

// A programme you're enrolled in right now (university, grad school, trade school).
export type Enrollment = {
  instId: string;
  institution: string;
  major: string; // the major, or the programme for grad/trade
  level: DegreeLevel;
  online: boolean;
  housing: "dorm" | "greek" | "apartment" | "commute";
  startAge: number;
  years: number; // length of the programme
  done: number; // years completed
  gpa: number; // running, 0-4
  tuition: number; // sticker price per year
  scholarship: number; // per year
  family: number; // what your family covers per year
  wage: number; // apprenticeships pay you
  probation: number; // consecutive years on probation
  deans: number; // dean's list years
};

export type ExamResult = { age: number; score: number; name: string };

export type CrimeTier = "petty" | "moderate" | "serious";

export type LogEntry = {
  age: number;
  text: string;
};

// One archived year of the life story: everything that happened at `age`.
export type YearRecord = {
  age: number;
  lines: string[];
  news?: NewsItem[]; // "Around you": what happened to other people
};

export type NewsKind =
  | "job" | "promotion" | "layoff" | "retired" | "wedding" | "baby" | "health" | "death" | "move" | "breakup" | "milestone";

export type NewsItem = {
  kind: NewsKind;
  text: string;
  relId?: string;
};

// A small serializable descriptor of a decision the player still owes an
// answer to (a funeral, a pregnancy choice, ...). Stored on the character,
// not held as a live LifeEvent, so a reload can't lose it and two of them
// in one year can queue up. engine/decisionQueue.ts turns these into events.
export type PendingDecision = {
  id: string;
  kind: string;
  relId?: string;
  data?: Record<string, unknown>;
};

export type MacroConditionKind = "recession" | "boom" | "war" | "pandemic" | "crackdown";

export type MacroCondition = {
  kind: MacroConditionKind;
  startYear: number;
  endsYear: number;
};

export type StockState = {
  ticker: string;
  price: number;
  prevPrice: number;
};

export type WorldState = {
  year: number;
  activeCondition: MacroCondition | null;
  history: MacroCondition[];
  log: string[];
  stocks?: StockState[];
  social?: WorldSocial;
};

// Big-Five style personality, each 0-100 (50 = typical). Never shown as a
// number: surfaced as trait words (engine/character.ts traitWords).
// ---- the underworld (v2.23) ----
export type CrewRole = "driver" | "lookout" | "muscle" | "hacker" | "fixer";
export type CrewMember = { id: string; name: string; role: CrewRole; skill: number; loyalty: number; cut: number; since: number; relId?: string; jailed?: number; note?: string };
export type FrontType = "carwash" | "laundromat" | "bar" | "restaurant" | "nails";
export type Front = { type: FrontType; name: string; since: number; capacity: number };
export type Underworld = {
  heat: number; // 0-100: how much the police care about you
  rep: number; // 0-100: what the street thinks of you
  dirty: number; // part of your cash that can't be explained
  priors: number; // convictions
  arrests: number;
  timeServed: number; // years
  scores: number; // big jobs pulled off
  haul: number; // lifetime take
  laundered: number; // lifetime washed
  washedThisYear: number;
  washedBy?: Record<string, number>; // this year, by method
  guilt: number; // 0-100
  crew: CrewMember[];
  fronts: Front[];
  pool?: { age: number; people: CrewMember[] }; // this year's people looking for work
  lowUntil?: number; // laying low until this age
  fugitive?: { since: number; crimeId?: string };
  lastCrime?: string;
  lastCrimeAge?: number;
  informant?: boolean; // you gave someone up
  snitchedAge?: number;
  syndicate?: { name: string; since: number; standing: number };
  eventAge?: number; // last age an underworld decision fired
  jobAge?: number; // last age you pulled a big score
  startedAge?: number;
  cleanSince?: number; // age you last stopped
};

export type PrisonKind = "juvie" | "county" | "state" | "max";
export type Prison = {
  kind: PrisonKind;
  conduct: number; // 0-100
  rep: number; // 0-100 standing inside
  gang: "none" | "protected" | "member";
  programs: string[];
  visits: number; // years someone came
  year: number; // years served
  violent: boolean;
  deniedAge?: number;
  homeLost?: boolean;
};
export type Reentry = { until: number; officer: boolean; barrier: number };

// One earlier life in the family line, kept as a short record for the next generation to read.
export type Ancestor = { name: string; gender: Gender; age: number; cause?: string; net: number; job?: string; kids: number; ambitions: string[]; fame: number; time?: number; kingpin?: boolean };
export type Legacy = {
  generation: number; // 1 = the first life, 2 = their grandchild, ...
  ancestors: Ancestor[]; // most recent first
  inherited: number; // what the parent received from the last life
  trust: number; // paid out at 18
  trustPaid?: boolean;
  asked?: boolean; // the "family name" choice has been put to you
  choice?: "name" | "own";
};

export type Personality = { o: number; c: number; e: number; a: number; n: number };

export type TalentKey = "academic" | "artistic" | "athletic" | "musical" | "social" | "technical" | "business" | "verbal";
export type Talents = Record<TalentKey, number>; // innate aptitude 0-100

export type WealthClass = "struggling" | "working" | "middle" | "comfortable" | "wealthy";

export type Appearance = {
  skin: string; // hex
  hairStyle: string; // see data/appearance.ts HAIR_STYLES
  hairColor: string; // hex
  eyes: string; // key in data/appearance.ts EYE_COLORS
  facialHair: string; // "none" | "stubble" | "mustache" | "goatee" | "beard"
  glasses: boolean;
  freckles: boolean;
  // 3.0 additions - all optional, so older saves keep working and just get the defaults
  glassesStyle?: "round" | "square" | "shades";
  outfit?: string; // everyday clothes (tee, hoodie, dress, jersey, cardigan); a job or school uniform wins while it applies
  outfitColor?: string; // hex
  headwear?: "none" | "beanie" | "cap";
  build: "slim" | "average" | "stocky" | "athletic";
  height: "short" | "average" | "tall";
  // a man/woman who loses their hair with age: age at which it starts thinning (0 = never)
  balding: number;
};

// ---- school (v2.2) ----
export type SchoolKind = "public" | "private" | "magnet" | "boarding" | "alternative";

// alpha.32: growing up. How far you push against the rules, how much you look after others, how far your parents
// trust you, and what you're hiding from them. Everything between 3 and 17 reads and writes this.
export type SchoolLife = { load: "light" | "standard" | "heavy"; focus?: TalentKey; awards: number; profile: number; mentor?: string; mock?: number; beats: string[]; qAge?: number; loadAge?: number };
export type MurderCaseRec = { name: string; age: number; evidence: number; method: string; rel: string; payout?: number };
export type Hitman = { name: string; skill: number; leverage: number; jobs: number; scams: number; gone?: boolean };
export type YouthSecret = { key: string; age: number; sev: 1 | 2 | 3; text: string };
export type Youth = {
  rebel: number; // 0-100: how far you push
  kind: number; // 0-100: how much you look out for other people
  trust: number; // 0-100: how far your parents trust you
  secrets: YouthSecret[]; // things they don't know
  grounded?: number; // grounded until this age is over
  beats: string[];
  qAge?: number;
  label?: string; // who you were, set at 17
  good?: number; // good deeds done
};

export type School = {
  name: string;
  kind: SchoolKind;
  quality: number; // 0-100: teaching, facilities, peers - feeds every grade
  tuition: number; // per year (US-baseline dollars); public schools are free
  stage: EducationStage;
};

export type StudyMode = "slack" | "normal" | "hard";

export type ReportCard = {
  age: number;
  stage: EducationStage;
  school?: string;
  grades: Record<string, number>; // subject -> 0-100
  gpa: number; // this year's, 0-4
  rank: number;
  classSize: number;
  honor?: boolean;
  note: string; // the teacher's comment
};

export type Bullying = { role: "victim" | "bully"; years: number };

export type Diploma = "diploma" | "ged" | "none";

// An illness or long-term condition the player has. `key` matches
// engine/health.ts's PLAYER_CONDITIONS (which extends mortality.ts CONDITIONS).
export type PlayerCondition = {
  key: string; since: number; treated?: boolean;
  stage?: 1 | 2 | 3; // how far a long illness has got (engine/ageing.ts): early, developing, advanced
  early?: boolean; // found at a check-up rather than when it was already bad
};

// ---- growing old (engine/ageing.ts); every field optional so older saves load as they were ----
export type Ageing = {
  frailty: number; // 0-100, hidden: how much of a margin your body has left
  living: "own" | "help" | "family" | "care"; // how you live now
  with?: string; // the relationship id of the grown child you live with
  tier?: "basic" | "good"; // the care home you chose
  free?: boolean; // a partner is doing the caring, so it costs money nobody sees
  falls: number;
  screen?: number; // age of your last proper check-up
  refuses?: boolean; // won't go to the doctor
  keys?: "kept" | "handed"; // driving, once the question has been asked
  poa?: boolean; // your affairs are in order
  hid?: boolean; // you kept a memory problem quiet
  wish?: "home" | "fight" | "count"; // what you chose for the last years
  farewells?: number;
  asked?: number; // age you were last asked about help (so it isn't every year)
  qAge?: number; // age of the last scene (one a year)
  beats?: string[];
};
// ...and what a parent of yours is going through
export type ParentCare = { where: "own" | "you" | "help" | "home"; since: number; asked?: number; split?: boolean; neglect?: number };

export type StatNote = { reason: string; delta: number };

// ---- where you live (v2.4) ----
export type HousingKind = "family" | "rent" | "own" | "homeless";
export type RentKey = "share" | "studio" | "onebed" | "twobed" | "house";
export type Lifestyle = "frugal" | "normal" | "comfortable";
export type Residence = {
  city: string; // key into data/cities.ts
  housing: HousingKind;
  rentKey?: RentKey;
  rent?: number; // yearly rent as it stands now (rises over time)
  since: number; // age you moved in
  arrears?: number; // consecutive years you could not cover the bills
  subsidy?: boolean; // a housing-programme room: rent stays low (v2.19)
};

// life without an address (v2.19)
export type SleepSpot = "rough" | "shelter" | "couch" | "car";
export type Street = {
  since: number; // age you lost your home
  years: number; // years without one so far
  id: boolean; // do you still have photo ID?
  sleeps: SleepSpot;
  contact?: boolean; // an outreach worker / caseworker knows you
  waitlist?: number; // age you joined the housing waitlist
  labour?: number; // last age you did day labour
  fed?: number; // last age you used a food bank
  bed?: number; // last age you tried for a shelter bed
};
// ---- across borders (v2.5) ----
export type VisaRoute = "student" | "work" | "investor" | "holiday" | "family" | "residence";
export type ResidencyStatus = "student" | "work" | "investor" | "holiday" | "family" | "permanent" | "overstay";
// your legal footing in a country that isn't one you hold a passport for
export type Immigration = { status: ResidencyStatus; since: number; expires?: number; years: number };
export type VisaApplication = { dest: RegionKey; route: VisaRoute; filed: number; decides: number; city: string; fee: number };

// what last year's money did, for the Budget screen
export type Budget = {
  age: number; income: number; tax: number; rent: number; living: number; upkeep: number; other?: number;
  parts?: Record<string, number>; // what upkeep is made of: home, kids, car, care, medicines (engine/careState.ts addUpkeep)
  lifestyle?: number; // discretionary spending this year (engine/spending.ts); flexible, so not counted as a fixed cost
};

// ---- how you spend what's left (engine/spending.ts) ----
export type Spending = {
  habit: number; // 0 (saver) .. 100 (spender): a leaning that your own choices move
  holiday?: number; // age of your last holiday
  qAge?: number; // age of the last spending scene (one a year)
  beats?: string[];
  spent?: number; // last year's discretionary spend, for the budget screen
};


// ---- fame & social media (v2.9) ----
export type PlatformKey = "youtube" | "tiktok" | "instagram" | "x" | "twitch" | "podcast";
export type Cadence = "off" | "casual" | "steady" | "daily" | "grind";
export type QualityTier = "phone" | "home" | "studio" | "pro";
export type PostStyle = "wholesome" | "standard" | "edgy" | "bait";
export type Channel = {
  platform: PlatformKey;
  handle: string;
  niche: string; // key into data/social.ts NICHES
  since: number; // age you opened it
  followers: number;
  peak: number;
  momentum: number; // -1..3: how hot the channel is right now (viral afterglow, algorithm favour)
  years: number; // years actively posting
  cadence: Cadence;
  gear: QualityTier;
  style: PostStyle;
  monetised: boolean;
  verified: boolean;
  members: boolean; // memberships / subscriptions switched on
  merch: boolean;
  bannedUntil?: number; // age the account is restored (suspension)
  strikes: number;
  history: number[]; // followers at the end of each year (newest last, capped)
  revenue: number; // last year's earnings from this channel
  views: number; // last year's views
  gain: number; // last year's follower change
  fake: number; // share of followers that are bought (0-100)
  hits: number; // viral hits
  milestones: number[]; // follower marks already celebrated
  pivotAge?: number;
  appeal?: number; // hidden: how much your particular content resonates (0.45-2.2)
};
export type Post = { id: string; age: number; platform: PlatformKey; kind: string; title: string; views: number; likes: number; comments: number; shares: number; viral?: boolean; flop?: boolean; tone?: "good" | "bad" | "neutral" };
export type DealKind = "post" | "series" | "ambassador";
export type Deal = { id: string; brand: string; kind: DealKind; platform: PlatformKey; pay: number; yearsLeft: number; started: number; clause?: string; sketchy?: boolean; upfront?: boolean };
export type InboxKind = "brand" | "collab" | "fan" | "hate" | "platform" | "press" | "agency" | "scam" | "friend" | "family";
export type InboxItem = {
  id: string;
  kind: InboxKind;
  from: string;
  subject: string;
  body: string;
  age: number;
  platform?: PlatformKey;
  options: { key: string; label: string }[];
  data?: Record<string, string | number | boolean>;
  deal?: Deal;
};
export type Team = { editor?: boolean; manager?: boolean; assistant?: boolean };
export type SocialState = {
  channels: Channel[];
  fame: number; // 0-100
  image: number; // -100..100
  privacy: number; // 0-100
  burnout: number; // 0-100
  team: Team;
  deals: Deal[];
  inbox: InboxItem[];
  feed: Post[];
  earned: number; // lifetime earnings from content
  bestYear: number;
  lastEarned: number;
  lastTax: number;
  startAge: number;
  actions: { age: number; n: Record<string, number> };
  crisis?: string | null; // a live controversy the player can respond to
  topFollowers: number;
  leak?: number; // privacy lost to leaks and stalkers, fades slowly
  fameSeen?: number; // the highest fame milestone already celebrated
  replied?: number; // age you last answered your comments
  oneOff?: number; // one-off earnings this year (taxed with the year's income)
};
export type WorldSocial = {
  pop: Record<string, number>; // platform popularity multiplier
  hot: { niche: string; mult: number; years: number }[];
  stars: { name: string; platform: PlatformKey; niche: string; followers: number }[];
  mood: string; // a line about what the internet's obsessed with this year
};

// ---- memories (v2.13) ----
export type MemoryCat = "School" | "Work" | "Money" | "Love" | "Family" | "Trouble" | "Health" | "Fame" | "World";
export type Memory = {
  id: string;
  kind: string; // what happened, in machine words: dropped_out, fired, bankruptcy, lent_money...
  cat: MemoryCat;
  age: number;
  text: string; // how the timeline tells it
  who?: string; // a person it involved
  cause?: string; // id of the memory this one is an echo of
  echo?: boolean; // it happened because of an earlier choice
  used?: boolean; // a consequence event has already used it
};

export type Background = {
  wealthClass: WealthClass;
  parentValues: string; // one line of flavour about how the family sees the world
};

export type Character = {
  firstName: string;
  lastName: string;
  gender: Gender;
  age: number;
  alive: boolean;
  causeOfDeath?: string;
  stats: Stats;
  money: number;
  job: Job | null;
  educationStage: EducationStage;
  inCollege: boolean;
  hasCollegeDegree: boolean;
  car?: OwnedCar | null;
  home?: OwnedHome | null;
  loans?: Loan[];
  creditScore?: number;
  creditNote?: { age: number; delta: number; why: string[] }; // what moved your score this year
  garnish?: { pct: number; since: number }; // part of your pay goes to a defaulted debt
  counselling?: { since: number; until: number }; // a credit-counselling plan
  portfolio?: PortfolioHolding[];
  retirement?: Retirement;
  skills?: Skills;
  usingBirthControl?: boolean;
  sterilized?: boolean;
  criminalRecord?: boolean;
  recordCleanYears?: number;
  isJuvenileRecord?: boolean;
  onAnkleMonitor?: boolean;
  monitorYearsLeft?: number;
  inJail?: boolean;
  jailYearsLeft?: number;
  jailYearsTotal?: number;
  gpa?: number;
  clique?: string;
  schoolActivities?: string[];
  greekHouse?: string;
  currentSchool?: string;
  currentMajor?: string;
  currentOnline?: boolean;
  currentHousing?: "dorm" | "greek" | "apartment" | "commute";
  // ---- higher education (v2.3) ----
  higher?: Enrollment | null;
  exams?: ExamResult[];
  appliedAge?: number; // last year you sent college applications
  prepped?: number; // age you last did test prep
  internships?: number;
  recLetters?: string[]; // relationship ids of teachers who agreed to write for you
  collegeStartAge?: number;
  degrees?: Degree[];
  flags?: string[];
  pregnant?: boolean; // legacy flag from before pregnancy had a carrier - migrated to `pregnancy`
  pregnancy?: Pregnancy;
  // where you and a partner stand on kids: set by the talk about it, then lived out year by year
  familyPlan?: { plan: "open" | "trying" | "later" | "never" | "adopt"; since: number; tried: number; withId?: string };
  bio?: Bio;
  pendingBabyId?: string;
  // hidden stats (never shown as a number)
  sanity?: number; // 0-100, default 75; "craziness" = 100 - sanity
  fertility?: number; // 0-100
  // a parent at 18-24 (engine/youngParent.ts): how your family took it, and who is carrying you through it
  youngParent?: { since: number; reaction: "supportive" | "quiet" | "furious" | "none"; support: "family" | "partner" | "alone"; home?: boolean; eased?: boolean };
  decisions?: PendingDecision[];
  yearNews?: NewsItem[];
  initiativeAge?: number; // the last age a person started something with you (one a year, tops)
  arcs?: ArcRecord[]; // the stories running between you and people (engine/arcs.ts)
  arcAge?: number; // the last age an arc put something in front of you (one a year, tops)
  wordFor?: { from: string; until: number }; // someone put in a word for you: helps the next interview
  // one entry per year lived (age, then the four stats as the year closed) -
  // drives the sparkline on the stat detail screens
  statHistory?: { age: number; health: number; happiness: number; smarts: number; looks: number }[];
  griefYears?: number; // years of lingering sadness after losing someone close
  originRegion?: RegionKey; // the country you live in now (the name is historic)
  birthRegion?: RegionKey;
  notices?: Notice[]; // queued headline popups (v2.8)
  social?: SocialState; // channels, fame, deals (v2.9)
  wealthHistory?: { age: number; nw: number }[]; // net worth at the end of each year (v2.12)
  memories?: Memory[]; // turning points that can come back years later (v2.13)
  // ---- working life (v2.6) ----
  workMode?: "coast" | "steady" | "grind";
  // ---- body, mind and things to do (v2.7) ----
  routine?: Routine;
  diet?: Diet;
  bmi?: number; // hidden body-mass index
  checkupAge?: number;
  addictions?: Addiction[];
  hobbies?: Record<string, HobbyState>;
  faith?: string | null;
  practising?: boolean;
  meditating?: boolean;
  volunteering?: boolean;
  volunteerYears?: number;
  achievements?: Record<string, number>; // key -> age earned
  bucket?: string[]; // achievement keys you've marked as goals
  lifeScore?: number;
  network?: number; // 0-100 professional contacts
  fieldYears?: Record<string, number>; // years of experience per job field
  peakSalary?: number; // best baseline salary you've had (pension base)
  unemp?: Unemployment | null;
  retired?: boolean;
  firedAge?: number;
  raiseAsked?: number; // last year you asked for a raise
  promoAsked?: number;
  netAge?: number; // last year you networked
  courseAge?: number; // last year you did professional training
  courseBoost?: number;
  inUnion?: boolean;
  promotions?: number;
  business?: Business | null;
  empire?: Empire | null;
  luxuries?: LuxuryItem[];
  givingTotal?: number; // lifetime donations (v2.17 ambitions read this)
  worry?: number; // 0-100 money worries (v2.19)
  worryWhy?: string[]; // what is driving it this year
  fund?: { balance: number; auto: number }; // rainy-day fund; auto = % of take-home saved each year (v2.19)
  street?: Street; // set while you have no address (v2.19)
  shockAge?: number; // last age a surprise bill landed
  taxStyle?: { k: "standard" | "accountant" | "itemise" | "fudge"; age: number; paid: number }; // how you file, asked again every few years
  audit?: { age: number; refund: number }; // a padded tax return that might get checked (v2.20)
  retireNudge?: number; // last age you were asked about retiring
  brokeAge?: number; // last age the savings ran dry
  depthAge?: number; // last age a rich/poor-life moment fired
  under?: Underworld; // heat, crew, dirty money (v2.23)
  prison?: Prison; // life inside, while c.inJail (v2.23)
  reentry?: Reentry; // the years after release (v2.23)
  saveVersion?: number; // which save format this life was last written in (engine/saveSchema.ts)
  directorYear?: { age: number; soft: number }; // optional offers already answered this year (the Director's pacing)
  ambition?: { key: string; stage: number; since: number }; // v2.21
  ambitionsDone?: string[];
  ambitionOffer?: number;
  careAsked?: number; // last age a parent needed your help
  boomerang?: { name: string; until: number }; // a grown child living with you
  will?: { to: "family" | "partner" | "charity" | "split"; madeAge: number };
  estate?: { gross: number; tax: number; lines: { name: string; amount: number }[]; charity: number }; // set when you die
  legacy?: Legacy; // set when this life continues a family line (v2.22)
  rentals?: Rental[];
  bankruptAge?: number;
  citizenships?: RegionKey[]; // passports you hold
  immigration?: Immigration | null; // set while you live in a country you're not a citizen of
  visaApp?: VisaApplication | null; // one application at a time
  languages?: Partial<Record<string, number>>; // language -> 0-100
  integration?: number; // 0-100: how settled you feel abroad
  langStudyAge?: number; // last year you took language lessons
  tripAge?: number; // last year you travelled abroad
  visited?: RegionKey[]; // passport stamps
  abroadYears?: number; // years lived away from your birth country in total
  birthCity?: string;
  residence?: Residence;
  lifestyle?: Lifestyle;
  moves?: number;
  budget?: Budget;
  appearanceFlavor?: string;
  avatarSeed?: number;
  // ---- character depth (v2.0c); all optional, backfilled by engine/character.ts ensureCharacter ----
  personality?: Personality;
  // ---- school (v2.2) ----
  school?: School | null; // where you go now (K-12)
  studyMode?: StudyMode;
  reportCards?: ReportCard[];
  popularity?: number; // 0-100
  bullying?: Bullying | null;
  conduct?: number; // 0-100: how well behaved you've been; falls with trouble
  suspensions?: number;
  track?: "college" | "trade" | "work" | "arts"; // set by the guidance counsellor
  diploma?: Diploma;
  failedYears?: number;
  activityYears?: Record<string, number>; // years spent in each club/team
  upbringing?: string; // how you were raised: strict, nurturing, permissive, neglectful
  helpBonus?: number; // extra help from a teacher or tutor this year
  // ---- work (v2.1a) ----
  partTime?: Job | null; // a second, part-time job alongside school or a career
  workYears?: number; // years spent in any job - experience for interviews
  work?: WorkLife; // alpha.21: reputation, burnout, the story of the career
  circle?: Social; // alpha.22: the circle, loneliness, the scenes friends bring
  spending?: Spending; // alpha.28: how you spend what's left
  ageing?: Ageing; // alpha.26: frailty, where you live in old age, who looks after you
  homicide?: { kills: number; cases: MurderCaseRec[]; hitman?: Hitman }; // alpha.34: killings and open cases (engine/murder.ts)
  schoolLife?: SchoolLife; // alpha.33: course load, favourite subject, awards, mentor (engine/schoolLife.ts)
  youth?: Youth; // alpha.32: how you're growing up (engine/youthLife.ts)
  grandparenting?: { beats: string[]; qAge?: number }; // alpha.30: when a grandchild scene last came up
  parenting?: Parenting; // alpha.25: what kind of parent you are, from what you actually do
  gigRep?: number; // 0-100, how well known you are for odd jobs
  gigsThisYear?: number;
  appsThisYear?: number; // job applications made this year (capped)
  rejections?: { company: string; age: number }[]; // employers that turned you down (cooldown)
  jobHistory?: { title: string; company?: string; from: number; to: number }[];
  // ---- stat consequences + health (v2.0d) ----
  stress?: number; // 0-100 hidden; drags happiness/health when high
  fitness?: number; // 0-100 hidden; feeds health and looks
  conditions?: PlayerCondition[];
  insured?: boolean; // bought private cover (jobs and public systems cover you otherwise)
  statNotes?: Partial<Record<StatKey, StatNote[]>>; // what moved each stat this year
  quirks?: string[];
  talents?: Talents;
  background?: Background;
  appearance?: Appearance;
  relationships: Relationship[];
  yearLog: string[];
  lifeLog?: YearRecord[];
  recentEvents?: { id: string; age: number }[];
  quietLastYear?: boolean;
  popupLastYear?: boolean; // alpha.31: last year stopped you with a popup (the Director lets you breathe after one)
  reqAge?: number; // alpha.31: the age at which someone last asked you for money
  fullLog: LogEntry[];
  triggeredEvents: string[];
};

export type EventChoice = {
  label: string;
  // returning a LifeEvent chains a follow-up choice screen (reusing the
  // same pendingEvent/EventModal machinery) instead of ending here - see
  // the court/trial sequence in engine/crime.ts for the pattern. Existing
  // choices that return nothing are unaffected.
  effect: (c: Character, world: WorldState) => void | LifeEvent;
  resultText?: (c: Character, world: WorldState) => string;
  // a smaller second line under the label (e.g. "$2,000")
  sublabel?: string;
  // shown greyed out and not tappable (e.g. "can't afford it")
  disabled?: boolean;
  // colours the choice: "danger" for a drastic/irreversible option
  tone?: "default" | "danger" | "good";
};

export type StatusKey =
  | "jailed" // behind bars
  | "wanted" // on the run
  | "onPaper" // on parole or inside the reentry window
  | "layingLow" // keeping a low profile after a job
  | "criminal" // an active criminal life (crew, fronts, dirty cash, heat)
  | "broke" // nearly out of cash with no cushion
  | "inDebt" // owes more than a token amount
  | "homeless"
  | "ill" // sick enough that it shapes the year
  | "famous"
  | "retired"
  | "student"
  | "employed"
  | "minor" // under 18
  | "adult"
  | "senior"; // 65 or over

export type LifeEvent = {
  id: string;
  // a small header shown above the text (an interview at a company, a court date...)
  banner?: { title: string; subtitle?: string; step?: string; icon?: string };
  minAge: number;
  maxAge: number;
  weight?: number;
  once?: boolean;
  condition?: (c: Character, world: WorldState) => boolean;
  // Life Status requirements (engine/status.ts): the event only fires when every
  // `needs` holds and no `blockedBy` does. Lets an event say what it assumes
  // about the person instead of hand-checking fields.
  needs?: StatusKey[];
  blockedBy?: StatusKey[];
  text: (c: Character, world: WorldState) => string;
  // What goes in the life log once resolved, when it should differ from the
  // popup text (return "" to log nothing).
  logText?: (c: Character, world: WorldState) => string;
  // the relationship this popup is about - EventModal shows their portrait
  // and name above the text
  who?: string | ((c: Character) => string | undefined);
  choices?: EventChoice[];
  autoEffect?: (c: Character, world: WorldState) => void;
};
