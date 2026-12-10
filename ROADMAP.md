# Roadmap

The ambition: a life-sim with more depth and variety than BitLife, with
**everything unlocked from the start.**

## Design principle: nothing is behind a paywall

This is the one rule every future update has to respect:

- No premium currency, no "energy"/lives system, no ads, no subscription
  tier that unlocks content (BitLife's "Bitizenship" gates extra careers,
  activities, save slots, and removes ads — none of that exists here).
- No loot boxes / gacha for cosmetics, stat boosts, or rerolls.
- Every career, activity, relationship type, dungeon^Wcity, and cosmetic is
  unlocked by playing the game, never by paying for it.
- If a "support the game" mechanism ever gets added, it has to be
  cosmetic-only and never gate content. Default is no monetization at all.

Any future PR/change that adds a paywall, ad-gate, or pay-to-skip mechanic
is out of scope by default — that needs an explicit, separate ask from the
user, not an assumption.

## How this roadmap is organized

Two kinds of entries below, both **free**, both shipped the same way (build
it, verify it, commit, push):

- **Core Updates** — systems every character touches no matter how they
  play: the event pool, relationships, money, the world around you,
  character creation, presentation. These are the base game, and they keep
  getting revisited/expanded over time rather than being "finished" once.
- **DLC Packs** — big, self-contained systems in the shape BitLife would
  sell as a paid DLC (Prison Life, Pets, High School, ...): crime, deep
  health/personality, career depth, pets/hobbies, legacy/generations. Here
  they're just **major free updates** — "DLC" is a naming/scoping
  convenience (it tells you "this is a whole new system, big enough to plan
  and ship as one unit"), not a monetization tier. A character who never
  touches a given pack still has a complete, working game without it.

Status markers per item: **done**, **in progress**, or **not started**.

---

## Core Updates

### Update: Better Bit 2.x — "make it deep" (in progress)

After playtesting, the verdict was *shallow*: stats saturated near 100, nothing
downstream read most of what the game tracked, and every screen was a stack of
dropdowns. The 2.x series reworks the whole game before adding more on top.
Principle: **every number must be read by something else.** Full plan lives in
the planning notes; each release below is shippable on its own.

- **v2.0 "New Look, New Character" (done).**
  - Navigation: BitLife-style drill-down menus (hubs of rows -> full menu screens,
    in-app back stack mirrored to the browser's back button, tab press resets),
    a Profile screen, and tappable stat screens with a life-long sparkline plus
    a "this year" breakdown of what moved the stat (`engine/stats.ts changeStat`).
  - Character depth: Big-Five personality (surfaced as trait words), two quirks,
    eight talents (revealed at 6), a birth wealth class (sets parents' jobs and
    wealth, starting money and pocket money), a fully layered avatar (12 hairstyles,
    eye colours, facial hair, glasses, freckles, builds) that visibly ages (child
    proportions, greying, balding, wrinkles, tired/ill face), and a five-step
    creation flow (identity -> birthplace -> family reveal -> appearance with an
    age preview -> confirm). Older saves are backfilled deterministically.
  - Stat consequences: hidden stress and fitness; happiness has real downward
    pressure (money worries, loneliness, poor health, stress) and very high values
    settle; health, looks and pay respond to fitness/illness; burnout and
    wake-up-call events.
  - Player health: 20 conditions (acute illnesses/injuries with hospital bills,
    chronic and mental conditions), diagnosis decisions for the serious ones,
    treatment with region-aware cost (public / mixed / private systems, employer or
    private insurance), conditions that raise your mortality and name your cause of
    death.
  - Bug sweep: baby gender reveal + name suggestions, GPA initialised, legacy
    college events folded into the school system, duplicate events removed.
- **v2.1 "Getting Hired" (done).** The Jobs revamp: separate part-time, full-time
  and gig work; legal working ages by region (`RegionDef.workAge`); 16 part-time and
  35 full-time job templates in 11 fields (`data/jobs.ts`); a generated employer for
  every listing (`data/companies.ts` - name, size, culture, benefits, commute,
  rating); a job detail popup with live requirement checks; Apply -> a chained
  interview popup drawn from a 110+ question bank (`data/interviews.ts`: genuine,
  situational, curveball, nonsense and first-job questions) scored by personality,
  smarts, looks, experience, skills and the interviewer's sense of humour (jokes can
  flop, lies can be caught); offers with negotiation, "we'll be in touch" answered
  next year, rejection feedback and a per-employer cooldown; 11 gigs with a
  reputation and a yearly cap (`data/gigs.ts`); part-time pay, school/work trade-off
  and work history. Engine: `engine/jobs.ts`.
- **v2.2 "Growing Up" (done).** K-12 as a system (`engine/education.ts`,
  `data/education.ts`): a school entity per stage (public / private / magnet /
  boarding / alternative, with a quality score), per-subject grades from smarts,
  talent, effort, school quality, teacher rapport, stress and bullying, a yearly
  report card with GPA, class rank, honour roll and a teacher's note (labels per
  region: letters / GCSE 9-1 / WAEC / 5-point / out of ten), study modes, teacher
  help, a guidance counsellor that sets a track, conduct (detention -> suspension ->
  expulsion to an alternative school), failing a year -> summer school decision,
  diploma / GED / dropout with a regional leaving age (full-time jobs now require a
  diploma), popularity and cliques with yearly effects, bullying both ways (victim
  and bully, with response choices), 17 clubs and teams with tryouts, captains and
  injuries, and how you were raised (strict / nurturing / permissive / neglectful).
  Childhood 0-12: ~32 new events (milestones at 0-4, birthdays, camps, screen time,
  lemonade stand, road trips, presents, sibling forts...) plus chores as a gig from 6.
  Balance pass: childhood happiness and smarts no longer sit near their maximum.
- **v2.3 "Beyond High School" (done).** Higher education rebuilt (`engine/higher.ts`,
  `data/institutions.ts`, `data/majors.ts`, `data/admissions.ts`, `engine/degrees.ts`):
  a per-country entrance exam with prep courses and recommendation letters; 38
  institutions (community, state, private, elite, tech, online, trade) with bars,
  fees and prestige; 32 majors with difficulty, talent, pay and job field; an
  application flow with Safety/Match/Reach odds, merit/need/athletic/arts aid and
  family contributions; funding by cash then a deferred-interest student loan;
  yearly grades, dean's list, probation and dismissal; associate degrees that
  transfer, changing major, transferring, housing, dropping out; honours on
  graduation; trade certificates and paid apprenticeships; grad school (master's,
  MBA, law, medicine, pharmacy, teaching, PhD). Jobs read the result: Doctor/Lawyer/
  Pharmacist/Nurse/Teacher need the right degree, a matching degree/prestige/GPA/
  internships help at interview and on pay. ~14 new campus events; the legacy
  college screen and flat college list are gone.
- **v2.4 "The World" (done).** 12 regions (added Canada, Australia, Germany, France,
  India, Mexico, South Korea: names, education systems, exams, 38 -> 81 institutions,
  region defs) and 61 cities (`data/cities.ts`: tier, cost index, wage index, safety,
  school quality, job strengths). `Character.residence` {city, housing: family / rent /
  own / homeless, rentKey, rent, arrears}, `birthRegion`/`birthCity`, `lifestyle`,
  `moves`, `budget`. `engine/where.ts` (pure lookups: `cityOf`, `cityWage`,
  `livingIndex`, `priceIndex`), `engine/location.ts` (`ensureLocation`, `tickLocation`
  = rent + living costs + property tax/upkeep + housing market + eviction / recovery,
  `moveTo` / `previewMove` / `familyMove`, `rentPlace`, `homeListingsFor`). City wage is
  applied in `effectiveSalary`, city quality in `buildSchool`, city tier/strengths in
  `listingsFor`. UI: Home & Moving hub, Move (city list + preview), Rent, Budget
  & lifestyle; birth-city picker in the creation flow; city shown in the header and
  profile. 18 place events (`data/events/places.ts`). Living costs follow each
  country's wage level so a typical wage stretches about as far everywhere.
- **v2.5 "Across Borders" (done).** `data/countries.ts` (per-country openness, language,
  passport strength, PR / citizenship years, dual-citizenship rule, working holiday),
  `engine/immigration.ts`: citizenships, `immigration` status (student / work /
  investor / holiday / family / permanent / overstay), one pending `visaApp`, six
  routes with requirement checklists + odds (`routeCheck`), `emigrate` / `returnTo` /
  `familyEmigrate`, languages with immersion + lessons, integration meter, visa expiry
  / renewal / sponsor conversion / overstay / deportation (`tickAbroad`),
  `naturalizeCheck` + `naturalize` (dual-citizenship rules), travel with visa-free
  vs tourist visa, remittances. UI: Across Borders hub, country + route screens,
  Passport & languages, Travel, Citizenship, Go home. 10 abroad events. Not built yet:
  refugee/asylum, per-language jobs gating, foreign degree recognition, and partner
  nationality (the marriage route assumes a local spouse).
- **v2.6 "Working Life & Money" (done).** `data/careers.ts` (six-rung ladders, custom
  titles for 12 professions, field aptitudes), `engine/career.ts` (`startRole`,
  performance factors + yearly review, raises, bonuses, auto promotion, `askForRaise` /
  `askForPromotion`, PIP -> dismissal, layoffs by economy / company size / union,
  `loseJob`, unemployment benefits, severance, retirement + state pension, network,
  training, union). `data/economy.ts` (per-country tax brackets + social + child
  credit, unemployment / severance / pension / retirement age), `engine/taxes.ts`
  rewrite (`taxBreakdown`, `marginalRate`, `taxCredit`). `data/businesses.ts` +
  `engine/business.ts` (10 business types, level / staff / reputation, yearly P&L,
  bankruptcy, sale). `engine/wealth.ts` (savings interest, rental property,
  bankruptcy). Three new assets (index fund, bond, crypto). 31 more events
  (`data/events/work.ts`) and 26 field-specific interview questions. Menus: Career &
  Promotion, Business (+ start), Taxes, Property investments, Bankruptcy. Two
  economy fixes: job offers stored a salary that had already been scaled by
  country and city, then scaled again each payday; and prices now inflate ~2%/yr.
- **v2.7 "Body, Mind & Things To Do" (done).** `engine/body.ts` (diet + exercise routine,
  hidden BMI, fitness fade, injuries, check-ups, `bodyRisk`), `engine/addiction.ts`
  (five dependencies, use / hooked / yearly effects, quit by cold turkey / group / rehab,
  relapse, `addictionRisk`, work-performance drag), `engine/mind.ts` (meditation,
  faith, volunteering), `data/hobbies.ts` + `engine/hobbies.ts` (25 hobbies with levels,
  milestones and showcases), `data/achievements.ts` + `engine/achievements.ts` (61
  achievements, bucket list, life score), a family tree, a four-step wedding you plan
  (`data/events/wedding.ts`), and six new person actions (`engine/social.ts`). Menus:
  Body & Fitness, Mind & Habits, Habits & dependence, Hobbies, Achievements, Family
  tree; Game Over now shows the life score and achievements. ~175 new events
  (`lifestyle.ts`, `life-extra.ts`, `life-more.ts`, `wedding.ts`), pool 442. Not built
- **v2.8 "Headlines & Polish" (done).** `engine/notify.ts`: the year's log is scanned for important lines (layoff, promotion, visa, eviction, bankruptcy, overdose, wedding...) and queued as `character.notices`; `components/NoticeModal.tsx` shows them one at a time before any event popup. Menus grouped into sections (`SectionLabel`), richer life-feed icons.
- **v2.9 "Fame & Social Media" (done, an Extensions update).** Six real platforms (YouTube, TikTok, Instagram, X, Twitch, Podcasts), 41 niches with their own ceilings, and a lifelong creator loop. `data/social.ts` (platforms, niches, brands, post types, comment bank), `engine/creatorCore.ts` (state guard, quality, ceilings, fame/image/privacy), `engine/creatorPlay.ts` (shared moves), `engine/creator.ts` (channels, plans, one-off moves, team, buying followers, the yearly tick), `engine/inbox.ts` (offers, collabs, fans, haters, press, scams, family), `engine/socialWorld.ts` (platform popularity, hot niches, the biggest names). Growth is niche ceiling x quality x consistency x a hidden per-channel "appeal" x luck, with a heavy-tailed viral roll scaled by the niche, so fast blow-ups, slow burns and never-quite-big all happen (`scripts/sim-creator-growth.mjs`). Money: ads, memberships, merch, brand deals, team cuts, country tax. `data/events/creator.ts` (62 events including the crisis response), 25 achievements. Screens: Social hub, channel, new channel, create a post, feed with comments, inbox, deals, analytics, trending, team. Design in `FAME.md`. Not built yet (v2.10+): acting, music, modelling, presenting and talent shows; the celebrity NPC world beyond the "biggest names" list; paparazzi and full PR chains; pro sports.
- **v2.10 "Quality of Life & Looks" (done).** `settings.ts` (per-device prefs read synchronously on web: sound, reduce motion, text size which scales `fontSize` in `theme.ts`, shortcuts), `screens/menus/SettingsMenus.tsx`, `engine/saveio.ts` (save as copyable `BB1:` text) with `exportSave`/`importSave` store actions, `ageUpMany` (stops at any pending event, notice or baby), keyboard shortcuts in `HomeScreen`, life-story filters, an Activities tab badge, outfits in `Avatar.tsx` by job field / school / jail / fame, `SceneBanner` + `data/eventScenes.ts` (a category header on every event popup, picked from the event id), `data/stageTint.ts`, low-stat blink, a start screen carousel and a load-save modal.
- **v2.11 "Living Scenes & Random Lives" (done).** `engine/randomLife.ts` (`rollLifeSpec`, `lifeFromSpec`) behind the start screen's Random life + birth-card reveal and game over's "Live another random life"; `components/LifeScene.tsx` (layered SVG scene per `settingFor(character)`, sky by age bucket, parallax from the Life tab's scroll value, clouds, breathing and blinking figure, an `ending` mode for game over); Avatar gradients + `blink` prop; direction-aware menu slide in `HomeScreen`; `AgeRoll` odometer and `MilestoneCard`.
- **v2.12 "People, Work & Money Polish" (done).** `PeopleHub` (circle strip with `Ring` bond rings, "needs you" nudges, face stacks via `MenuRow`'s new `right`), `WorkHub` (career/school/unemployed/jail hero card), `AssetsHub` (`NetWorthChart` from the new `character.wealthHistory`, recorded once a year by `recordWealth`; cash flow bar from `c.budget`), screen shake on bad notices.
- **v2.13 "Memories & Consequences" (done).** `engine/memory.ts` (`remember`/`recall`/`fresh`/`harvestMemories`/`tickMemory`/`memoriesByAge`): memories are created from log-line patterns (`RULES`, run by `harvestNotices` so any code path that logs "You were fired" gets one for free) and yearly state checks in `tickMemory` (degree, married, parent, record, millionaire, deep debt, retired, famous). `data/events/ripples.ts`: ~26 `ripple-*` choice events gated on a memory being old enough (`fresh(c, kind, minYears, maxYears)`); `ageUp` gives a due ripple a 45% draw nudge so consequences actually show up (median 2 years after becoming eligible). A ripple's choice marks its memory `used` and can write an echo memory (`echo: true`, `cause: <memory id>`) so the timeline says "because of...". `components/MemoryTimeline.tsx`, `screens/menus/MemoriesMenu.tsx` (route `memories`, Activities > Growth), game-over "How the money went" + "Turning points". Tests: `scripts/test-ripples.mjs` (every ripple, every choice, no NaN/exceptions, due-event frequency) and `scripts/sim-memories.mjs`.
- **v2.14 "People Who Remember" (done).** `Relationship.mem` (`PersonMem`: what they remember about you, weight w), `goal` (`PersonGoal`), `rival`, `owedStrikes`, `Character.initiativeAge`. `engine/personMemory.ts` (`tell`, `settle`, `standing`, `grudgeOf`, `warmthOf`) and `engine/initiative.ts`: `tickMinds(c)` runs after `tickRelatives` each year: notices missed/attended events, tracks debts, runs goal lifecycles (`GOALS`; a stake you put in pays 1.3-2.8x on success or is lost), drips rival damage, then starts at most ONE of: `pCollect` (you owe), `pDeadbeat` (they owe you), `pGrudge`, `pGoalAsk`, `pRival`, `pScheme` (`SCHEMES`), `pIntro` decisions (registered with `registerDecision`, so they queue, save and stop fast-forward like funerals). Hooks: money-request and give-money record `helped`/`turned_down`/`lent`; `askChance` adds `standing(r)/60`; repayment odds depend on traits. UI: `PersonSheet` "On their mind" card + RIVAL / YOU BACK THEM chips, `PeopleHub` needs-you rows. Ruptures and big wins also go on the Memories timeline. Tests: `scripts/sim-people.mjs` (runs every decision and choice, then N full lives; target ~5 initiatives per life, ~10% of adult years).
- **v2.23 "The Life" (done).** Crime rebuilt as a path. `engine/ugState.ts` (`c.under`: heat, rep, dirty, priors, arrests, crew, fronts, syndicate, fugitive, informant; `dirtyCash(c)` is the explainable-vs-not part of `c.money`, capped at what you have). `engine/crime.ts`: `crimeOdds` (heat, rep, priors, lookouts), `crimeBlock` (needs: job/smarts/rep), `recordCrime`, `commitCrime`, `buildArrestEvent(crime, c, ctx)` is now bail/custody -> plea (deal / trial / give up the crew / skip town), `convict`, `informOnCrew`, `goFugitive`; priors lengthen sentences. `data/crimes.ts` gained hack, embezzle, extort, carjack plus `heat/harm/needs/gain`. `engine/underworld.ts`: `tickUnderworld` (after `tickBothEnds`: heat decay, fronts income, one underworld decision a year), `layLow`, `goStraight`, fronts (`FRONT_DEFS`, `buyFront`), `launder`/`launderOptions`, `suspicion`, decisions `ugRaid`, `ugWealth`, `ugRival`, `ugGuilt`, `ugFamily`, `ugCaught`, `ugArrest`. `engine/crew.ts`: crew (`recruitPool`, `recruit`, `dismiss`, `setCut`), `SCORES` (warehouse, jewellery, armoured, vault) via `startScore` (approach + a random complication, then resolve), `tickCrew`, decisions `ugCut`, `ugBetray`, `ugTrouble`, `ugOffer` (syndicate), `ugOrder`, `ugRetaliate`. `engine/prison.ts`: `startPrison`/`tickPrison`/`releaseFromPrison`/`tickReentry`, `c.prison`, `c.reentry`, decisions `jlGang`, `jlFight`, `jlProgram`, `jlContra`, `jlInform`, `jlLetter`, `jlParole`, `rxFirst`. `lifeEngine` runs `tickPrison` and then surfaces the next queued decision while jailed (it used to skip everything), `tickReentry` after release; `jobs.requirements` holds back skilled jobs while on reentry. Ambitions `kingpin` and `secondchance`; six achievements; `Ancestor.time/kingpin` feed the Legacy note. UI: `screens/menus/UnderworldMenus.tsx` (`StandingCard`, `PrisonCard`, `CrewMenu` route `crew`, `LaunderMenu` route `launder`), `CrimeTab` rewritten around them. Test: `scripts/sim-underworld.mjs`. Not done: crimes by crew members affecting the player's own record, witness protection, a prison economy beyond the books, a death-in-prison event, politics/corporate paths.
- **v2.22 "The Family Line" (done).** `engine/legacy.ts`: `heirsOf(c)` (living children not placed for adoption, with their `c.estate.lines` inheritance), `ancestorOf`/`lineOf` (up to six ancestors, most recent first), `continueFamilyLine(c, heirId)` (builds the next life with `createCharacter`: heir becomes the mother/father, class from the heir's `wealth` with an inheritance floor/top-up, personality blended 40% from the ancestor and talents 35%, same surname/region/birth city, `c.legacy {generation, ancestors, inherited, trust}`), `tickLegacy` (after `tickAmbition`: the 40% trust pays out at 18; the `lgName` decision once at 17-21: carry the name / make your own way / give half the trust away if the family was rich), `legacyNote`. Store action `continueLine(heirId)` (keeps `worldState`). UI: "Carry on the family line" card on `GameOverScreen`, `screens/menus/LegacyMenus.tsx` (route `legacy`, Activities > Growth, only shown when `c.legacy` exists). Test: `scripts/sim-legacy.mjs`. Not done yet: heirs other than children, playing the grandchild directly, a family tree across more than six, cross-generation records screen.
- **v2.21 "Something to Live For" (done).** `engine/ambitions.ts`: `AMBITIONS` (tycoon, philanthropist, roots, scholar, famous, freedom, comeback; each stage is a `test(c, world)` read straight from state, so nothing is faked), `c.ambition {key, stage, since}`, `c.ambitionsDone`, `tickAmbition` (after `recordWealth`: advances stages in order, mood + memory per stage, completion bonus; offers `amOffer` at 21/31/41), `suggestions` (each def's `fits`), `donate` (adds to `givingTotal`), `chooseAmbition`/`dropAmbition`. UI: `screens/menus/AmbitionMenus.tsx` (route `ambition`, Activities > Growth). `engine/depth.ts` `tickBothEnds` (after `tickAmbition`; one rich or poor-life decision a year at 22%/28%): wealthy (nw >= $400k x li) get `rlTip`, `rlHangers`, `rlScam`, `rlSecurity`, `rlBoard`; strugglers (worry >= 50, not homeless) get `pvNeighbour` (adds a friend), `pvTraining`, `pvPawn`, `pvShark` (an 80% loan), `pvKindness`. Test: `scripts/sim-ambitions.mjs`.

- **v2.20 "The Long Game" (done; piece 3 of the Money overhaul).** `engine/planning.ts`: `tickTaxSeason` (after `tickHardship`; tax paid this year >= 2500 x livingIndex queues `txFile`, otherwise a tiny auto refund; `c.taxStyle {k, age, paid}` makes it automatic until 5 years pass or tax jumps 60%), `filingOptions` (standard 3%, accountant 9.5% minus fee, itemise 6.5% with a smarts-based mistake chance, fudge 17% with `c.audit` and a 28% next-year `txAudit`: pay back x1.5 or lawyer 40% win else x2 penalty and a fraud record over a threshold, don't-file penalty 10% and -10 credit), `retirementOutlook` (projected pot at retire age, state pension, needs = 80% of yearly costs, years covered -> Comfortable / On track / Behind / Far behind), `tickRetirementLife` (retiree top-up from the pot, `rtNudge` near retirement age or when health < 35 at 58+, `rtBroke` when the pot is empty at 66+: move in with a child / sell and downsize / state aid / odd jobs). `finance.tapFund` now also draws a retiree's pot (no penalty after 60) before a payment is missed. `engine/estate.ts`: `setWill` (`c.will.to` family / partner / charity / split), `settleEstate` (called at death in `ageUp`: 30% tax above ~$1M x livingIndex, heirs from children then siblings, else charity, charity adds to `givingTotal`, stored on `c.estate`), `tickFamilyMoney` (`fmCare` elderly parent 14%/yr aged 28-66, `fmBoomerang` grown child 7%/yr with `c.boomerang` costing ~12% of yearly costs for two years). UI: outlook card + will card in `RetireMenu`, estate card on the game-over screen, audit warning on `TaxMenu`. Test: `scripts/sim-planning.mjs`. Note: fighting/surrender deaths don't call `settleEstate`, so no estate card there.

- **v2.19 "Hard Times & Safety Nets" (done; pieces 2b of the Money overhaul + the homelessness overhaul).** `engine/hardship.ts`: `worryTarget` (cushion months, debt/income, missed payments, no income, arrears, homeless, dependants, garnishment) smoothed into `c.worry` each year by `tickHardship` (after `tickDebt`), which applies mood/health/stress/work-perf/partner-argument effects; rainy-day fund `c.fund {balance, auto}` (`depositFund`, `withdrawFund`, `setAutoSave`, interest = savings rate + 0.4%, auto-save from take-home, counts in `totalNetWorth`); `tapFund` (in `finance.ts`) is called from `tickDebt` and `tickLocation` so a shortfall is covered before a payment/rent is missed; `hdBill` decision (medical/dental/appliance/theft/fine, one a year at 20% for adults living independently: fund / cash / card / payment plan / do without). `engine/street.ts`: `c.street` (`Street`: years, id, sleeps, contact, waitlist) created by `tickStreet` whenever `residence.housing === "homeless"` (the old block in `tickLocation` is gone); `setSleep` (rough / shelter bed, 55% +25% with contact / couch / car), `streetAct` (labour, food, id, outreach, waitlist), yearly effects per sleeping spot, own-steam exit with deposit + ID, decisions `hsFriend`, `hsHelper`, `hsRobbed`, `hsCold`, `hsGig`, `hsOffer`, `hsPlace` (programme room: `residence.subsidy`, rent 55% of a shared room, exempt from the rent floor). `jobs.canApply` refuses applications without ID. UI: `WorryCard` + `FundMenu` (route `fund`) in AssetMenus, `StreetCard` at the top of Home & Moving. Test: `scripts/sim-hardship.mjs` (sim lives are given a job at 22 so worry numbers mean something). Still to do: 3) taxes & retirement as decisions, inheritance and helping family.

- **v2.18 "Places & Wheels" (done; piece 2a of the Money overhaul).** `engine/car.ts` (new): `tickCar` (after `tickAssets`: 12% depreciation, condition wear 6-12/yr, insurance + big-city parking into `budget.upkeep`, breakdown chance rises as `cond` falls), `insuranceCost` (age < 25 x1.7, record x1.3, claim surcharge x1.3), `serviceCar` (+25 cond, once a year), `commuteFactor` (no car + a job: poor transit x0.9, fair x0.96, good x1, applied to gross income in `lifeEngine`), `transitOf` (city tier), `settleCarLoan`. Decisions `eCarBreak` (repair / patch / scrap) and `eCarCrash` (claim / pay yourself / hit-and-run risk). `assets.ts`: `carLoanTerms` (10% down, 5 years, `quotedApr(0.07, score)`), `canFinanceCar` (score >= 560, one car loan at a time), `buyCar(c, listing, financed)` creates a `kind: "auto"` loan with `collateral: "car"`, `sellCar` settles it first. `debt.ts`: a car loan with 2 misses = repossession; car loans are excluded from consolidation/counselling. `engine/housing.ts` (new): `spaceHave`/`spaceNeed`/`spaceLabel` (cramped -2 mood +3 stress, roomy +1), `tickHousing` (owner roots +1/+2 mood and -2 stress; adults at home 25+ -2; bodged-repair `home.damage` comes back at 60%), `ownRunningCost` (~1.8%/yr), `renovate` (6% of value for +10%, once per 5 years, `home.reno`), decisions `hLeak` (leak/storm: proper / patch / ignore) and `hRent` (22% hike: accept / negotiate / downsize / move home). UI: rebuilt `CarMenu` (transit text, condition, running costs, loan status, service, buy outright vs finance with terms) and `HomeMenu` (space, running costs, renovate, rent-vs-own blurb). Store: `buyCar(listing, financed?)`, `serviceCar`, `renovate`. Test: `scripts/sim-places.mjs`. Still to do in the Money overhaul: 2b) money-worries meter + emergency fund (surprise bills and layoffs hurt more with no cushion), 3) taxes & retirement as decisions, inheritance and helping family.

- **v2.17 "Debt That Bites" (done; piece 1 of the Money overhaul).** `engine/finance.ts`: `rateAdj`/`quotedApr` (score tiers), `annuity`, `loanStatus`, `creditTier`, mortgage constants. `engine/debt.ts` rewritten: loans/cards/mortgages priced by score; `tickDebt` pays from `max(0, money)` and anything short is MISSED (`loan.missed`, late fee 8%, score -25-10n, `creditNote` records the why); 2 misses queue `dCollect` (settle 60% / payment plan / ask a friend, which writes `ledger` and a person memory / ignore); 3 misses (4 for student loans) = `defaulted`, `c.garnish` takes 25% of net pay in the income step (`takeGarnish`), balance grows 4%/yr; mortgage: `home.apr`, `home.missed`, negative money after all bills = a missed year, `dForeclose` notice, second miss = `foreclose()` (sold at 85%, -80 score, back to family or a studio via `afterSellHome`); overdraft costs 10% of the red; debt stress (stress +8 and mood -3 in trouble, +4 over 45% debt-to-income). Ways out: `consolidate` (min score 560, 3% fee, 5-year loan), `startCounselling` ($300, apr cut to 8%, penalties waived, no new credit 3 years, +10 score per clean year, only before a default), `payDownLoan` payoff (+12 score), Payday Advance listing (score < 640 only, 90%). `assets.ts`: `canBuyHome`/`mortgageRate` (refused < 580), `tickAssets` accrues interest when `home.apr` is set (old saves keep the old interest-free behaviour). `location.ts` `canRent`: score < 580 doubles the deposit, < 500 refuses everything but a shared room. Bankruptcy clears garnish/counselling. UI: rebuilt `LoansMenu` and the `HomeMenu` listings. Test: `scripts/sim-debt.mjs`. Still to do in the Money overhaul: 2) bills & security (car insurance/repairs/commute, money-worries meter, emergency fund), 3) taxes & retirement as decisions, inheritance.

- **v2.16 "Empire & Luxury" (done).** The flagship `c.business` is untouched; `c.empire` (`{holdings, ipo?, sold, lastEvent?}`) layers on top. `engine/empire.ts`: `holdings`, `addHolding(c,key,name,'fresh'|'buy')` (max 4, `empireUnlocked` = flagship level 3+ or $300k), `hireManager(c,id,tier)` (capable/strong/star; creates a real coworker person, job "General manager", skill and salary on the holding, loyalty = the person's `level`), `holdingOutlook` (managed: revenue x(1+(skill-50)/200) minus salary; unmanaged: x0.62 and stress), `holdingAction`, `sellHolding`, IPO (`ipoCheck` needs flagship L4+ and raw value >= $2M; `goPublic(c,0.15|0.25|0.4)`, `ipo.index` random walk, `takePrivate`), `groupValue` (what net worth counts: raw, or own% x index x 1.25 premium when listed), `tickEmpire` (after `tickBusiness`; combined tax, 60% draw to you x `ownShare`, bankruptcies, stress, share price, then at most one decision a year). Decisions: `eRaise`, `eSkim`, `eOffer`, `eTrouble` (lawsuit / rival / audit), `eBoard`. `business.ts` gained `valueOfBiz`, `ownShare` and a `founderOverride` on `outlook`. `engine/luxury.ts` + `data/luxury.ts`: 9 items with price/upkeep/status/appreciation, `statusParts` (items + wealth + giving), `tickLuxury` (drift, upkeep, repossession if you can't pay, happiness from status, the `eGala` decision), `c.luxuries`, `c.givingTotal` (read by v2.17 Ambitions). Screens in `screens/menus/EmpireMenus.tsx`: `empire`, `holding` (id), `acquire` (key), `luxury`; entries from Business, the Work hub and Money > What you own. Test: `scripts/sim-empire.mjs`.

- **v2.15 "People & Relationships Overhaul" (done).** The `PersonSheet` modal is gone: `screens/menus/PersonPage.tsx` (route `person`, param `id`) has a hero + stage chip and Overview / History / Do together tabs (`SegmentedControl`), the money pickers and the action grid (`components/PersonActions.tsx`). `engine/bonds.ts` is pure reads: `stageOf` (stage word + blurb by type and bond), `historyFor` (merges `r.history`, `r.giftLog`, your memories that name them, "met"), `thisYear`, `lostTouch`, `sortPeople`. New Relationship fields `history`, `favorite`, `met`; history lines come from `tell()` (any memory with |w|>=1), `addNews`, and a wrapper around `runPersonAction` for the actions that mean something (`HISTORY_KEYS`). `screens/menus/RelationshipMap.tsx` (route `relmap`): elliptical layout, distance blends bond with rank, relaxation so nodes don't overlap, dashed lines for rivals/drifted/estranged. `PeopleHub`: "This year", "Explore > Relationship map", "Lost touch"; `PeopleTab`: sort chips, stage chips, stars. Store action `toggleFavorite`.
  yet: pets as relationships, social media / fame, and a real sports-league system.

Still owed from 2.0: talents `technical`/`verbal`/`social`/`artistic` are only read
by lessons so far (school subjects and interviews read them in 2.1); hidden
`reputation` arrives with jobs.


### Update: Foundations — event pool + relationships

**Event pool (in progress).** BitLife's actual gameplay loop is thin — most
of its depth is repeated stat-check popups. The plan to beat that: a much
bigger, better-organized pool of events with real branching choices, split
by category so it can keep growing without turning into a 2000-line file:

- `src/data/events/childhood.ts` — ages 0-12
- `src/data/events/teen.ts` — 13-17
- `src/data/events/romance.ts` — dating, breakups, marriage, divorce
- `src/data/events/family.ts` — siblings, parents, kids, extended family
- `src/data/events/health.ts` — illness, mental health, accidents
- `src/data/events/money.ts` — windfalls, scams, bills, side hustles
- `src/data/events/career.ts` — workplace drama, interviews, promotions
- `src/data/events/random.ts` — random luck, weird encounters
- `src/data/events/senior.ts` — retirement, legacy, aging
- `src/data/events/index.ts` — combines them into the `EVENTS` pool the
  engine actually draws from

Target for this pass: roughly triple the pool (25 → ~90+ events).
Long-term target: 150-200+, matched to how much life-stage breadth the
game has (more systems below = more events per stage).

**Relationships depth (done).** Dating, breakups, a cheating mechanic,
marriage (proposal → wedding as its own beat), divorce, parenting choices,
siblings, grandparents. A real multi-option dating *pool* (choosing between
several potential partners at once, not just one candidate per event) is
still open for later.

**Collapsible relationship rows (done).** The Relationships list
(`PeopleTab.tsx`) used to show every action for every person, all the
time — fine at 5 relationships, already a lot at 15+. Now each row is
collapsed by default (icon, name, relation type, level, chevron) and
expands independently on tap to reveal its action set — a `Set<string>`
of expanded IDs in `PeopleTab`, not an accordion, so any number of rows
can be open at once. A new `RelationshipRow` component owns a rotating
chevron (`Animated.Value`, 0→180deg) and a fade-in (`Animated.timing`,
200ms) on the revealed action row; the action buttons themselves are
unchanged (Spend Time/Talk/Messages for most relations, Messages-only for
exes) — only the reveal mechanism changed. Room to grow the action set
per relation type is still exactly here: an expanded row is where a
"Give a gift," "Have a difficult conversation," or type-specific action
later would go without recluttering the collapsed view.

**Exes + texting (done).** BitLife just deletes an ex from your life the
moment you break up (`alive: false`) — a real bug in our own earlier code
too, now fixed: breaking up, getting caught cheating, or divorcing changes
`Relationship.type` to `"ex"` instead of killing the relationship, so they
stick around as a real, contactable person (`src/data/events/romance.ts`).
Exes get their own action set — Text, Call, Booty Call, Send a Gift
(`src/engine/relationships.ts`) — each with randomized outcomes/flavor
lines (`src/data/textLines.ts`) and real relationship/happiness/money
effects; a relationship level of 75+ reconciles an ex back to `"partner"`
automatically (as long as you don't already have one), so "hitting them
up" can genuinely go somewhere, not just flavor text.

**Texts, for everyone (done).** Every relationship — not just exes — has
a message thread (`Relationship.messages`, capped at 40, oldest trimmed)
viewable via a real iPhone-style thread modal (`TextThreadModal.tsx`:
bubbles, contact header, age-stamped). Populated by whatever you send
*plus* **ambient texts** that appear on their own (a small per-year chance
per relationship, `ambientMessageTick()` inside `ageUp()`) so there's
always something to scroll through even for people you never explicitly
contact — funny/messy/scandalous flavor, not always plot-relevant, per the
BitLife vibe.

**Explicitly deferred** (per direct ask): NPCs *initiating* contact
unprompted (an incoming call/text that demands a response, rather than
ambient flavor sitting in a thread you check on your own time) — that's a
real interactive system, not just content, and needs its own design pass.
Email, similarly — noted, not started.

**A result popup after every effectful action (done).** Not just event
choices — every button-press action in the game. `gameStore.ts`'s
`applyToCharacter()`/`applyToCharacterWithWorld()`/`applyChained()` wrap
every action (venues, lessons, dating, jobs, crime, assets, relationship
actions, School's roster actions, all of it): each captures whatever new
lines the engine call pushed to `yearLog` and surfaces them via a new
`actionResultLines` store field, rendered by `ActionResultModal.tsx` — a
dismissible "here's what happened" popup, instead of the player having to
go check the Life tab's log. `chooseEventOption` shows the same popup for
an ordinary (non-chained) event's `resultText`, which already existed but
was only ever shown for the Crime chain sequence before — every event
choice gets it now. Deliberately **not** shown after `ageUp()` itself
(the "This year" card already covers a natural year passing) or while a
`pendingEvent` chain continues (the next `EventModal` screen covers that
instead) — `applyChained()` is what several actions beyond crime now use
for a real multi-step choice, see Activities' Hookup redesign below.

**Still to build in this update** (not started):

- **Full stat visibility on any character**, not just your own — tapping
  into a relationship should show their real name, age, and the same stat
  sliders (smarts/health/looks/money/sanity/generosity/religiousness)
  your own character has, not just a relationship-level number.
- **Relationship action menus that actually vary by type and closeness** —
  more options per relationship type (what you can do with a parent vs. a
  coworker vs. a romantic partner should look different), and some actions
  gated behind a minimum relationship level instead of everything being
  available from day one.
- **Friends you actually choose** — right now a friend, once implied by
  school/work/activities, would just exist; add a real prompt ("Do you
  want to be friends with [name]?") instead of auto-adding them.
- **Family depth** — actually being *in* the parents' house growing up
  (play, tend the garden, sibling interactions that matter), step-parents
  and step-siblings when a parent remarries, and eventually extended
  family (grandparents, aunts/uncles, cousins) once that layer of the
  family tree exists.
- **Teenage life content** — sleepovers, throwing/attending parties,
  sneaking out, sneaking someone in, and a teen-pregnancy branch once
  age-appropriate — new events in `data/events/teen.ts`.

### Update: Money & World

**Cars & real estate (done).** A real net worth beyond cash-in-hand:
`src/data/assets.ts` (catalogs — 5 car tiers, 5 home tiers, age-gated) and
`src/engine/assets.ts` (`buyCar`/`sellCar`/`buyHome`/`sellHome`/
`netWorth`/`tickAssets`) as their own new "Assets" tab
(`AssetsTab.tsx`). Buying a home is a real 20%-down mortgage amortized
straight-line over 15 years, deducted automatically inside `ageUp()`
alongside a flat yearly car-upkeep cost — both can push money negative
(no bankruptcy/foreclosure system yet, so overspending has a real, visible
consequence instead of being clamped away). `netWorth()` counts car value
and home equity, not just cash — verified exactly: net worth was
identical before and after a $65k car + $340k home purchase, since the
cash spent is offset by the asset value gained. Selling a car returns 65%
of its value (depreciation); selling a home returns the actual equity
(value minus remaining mortgage). Two pre-existing flavor events that
used to fire regardless of reality now check it: `car-repair` requires
actually owning a car, `rent-increase` requires *not* owning a home (you
can't get a rent hike on a mortgage) — both were live inconsistencies
this update surfaced and fixed, not new content.

**Debt & credit score (done).** Personal loans and a revolving credit
card, both real interest-bearing debt: `src/data/loans.ts` (catalogs,
gated by age + credit score — a Medium/Large personal loan and the
better card tiers require a real score, not just cash on hand),
`src/engine/debt.ts` (`takeOutLoan`/`openCreditCard`/`chargeCard`/
`payDownLoan`/`tickDebt`), a new "Credit & Loans" card in the Money tab.
Personal loans use the same straight-line simplification the home
mortgage already does, just with real interest baked into the total
(simple interest, spread evenly over the term). The credit card is a
real revolving balance: interest accrues on the outstanding balance
every year, then an automatic minimum payment (5% of balance or $25,
whichever is bigger) gets deducted — same "no bankruptcy system, so
overspending has a real, visible consequence" precedent the mortgage
already set. `creditScore` (300-850, additive-optional field like
`WorldState` on old saves, defaults 650) moves on real signals, not a
hidden roll: +2/year per loan paid on time, -3/year while a card sits
above 70% utilization, +15 on full payoff, -15 the year your money goes
negatively into the red. `netWorth()` now subtracts total loan balance
— verified exactly end to end (a $2,000 loan's balance/payment/payoff
schedule and a credit card's interest-then-minimum-payment math both
matched hand-computed values every year, and the displayed net worth on
screen matched `money + assets - debt` to the dollar).

**Stock market (done).** Six fictional companies (`src/data/stocks.ts`
— no real tickers, no real market data, entirely simulated) with prices
that move every year (`src/engine/stocks.ts`'s `tickMarket`, called
inside `ageUp()`): a modest baseline drift (+2%/yr, like a real index'
long-run average) shifted by the active `WorldState` condition (+6%
boom, -8% recession) plus a random shock scaled to each stock's own
volatility. Prices are **shared, world-level state** (`WorldState.stocks`,
seeded in `createInitialWorldState()`), the same reasoning `WorldState`
itself already uses — everyone in a save watches the same market, and a
future generation (Legacy DLC) will inherit the same ongoing one instead
of a fresh one. `buyStock`/`sellStock` support partial sells (real
cost-basis tracking per holding, for a real gain/loss figure, not just a
current-value number) and are gated to age 18+ (a "too young to open a
brokerage account" message below that, same pattern as the car/home
gates). A new "Investments" card in the Money tab shows owned positions
(shares, current value, gain/loss in green/red) above a market list
(price, this-year's % change in green/red, a quick "Buy $500 worth"
button sized to whatever that buys in whole shares). `totalNetWorth()`
(new composed export in `lifeEngine.ts` — `netWorth()` itself stays
car/home/debt-only, doesn't know stocks exist) adds portfolio value on
top of the existing net worth calculation; `GameOverScreen` and the
Money tab both switched to it. Verified exactly end to end: buy/sell/
partial-sell math down to the dollar, a rejected over-limit sell, and
the displayed net worth on screen matching `money + assets - debt +
portfolio` by hand — including catching and fixing a real bug the first
version of this check surfaced (`portfolioValue()` returned fractional
cents since stock prices carry cents, silently breaking the
whole-dollar convention every other number in the game follows; now
rounds like everything else).

**Income taxes (done).** `src/engine/taxes.ts`'s `incomeTax()` — real
progressive brackets (a simplified, flattened version of actual US
federal single-filer brackets: 10/12/22/24/32/35/37%, each rate only
applying to the income inside that bracket, not the whole salary) —
now actually withheld every year a job pays out, instead of the
pre-tax `effectiveSalary()` figure landing straight in `character.money`
like it used to. The yearly income log line spells out gross/tax/
take-home rather than hiding the math (`$95,000 working as a Nurse —
$16,208 to taxes, $78,792 take-home`, for example). The Career tab
shows both the gross figure per listing (unchanged, still what
`effectiveSalary()`/boom/recession scale) and take-home underneath it,
plus a take-home line on the current-job card. Verified exactly:
$18,000 (crosses 2 brackets) and a $250,000 test salary (crosses every
bracket) both matched hand-computed tax to the dollar. Only wages are
taxed — side hustles, investment windfalls, and stock sale proceeds
stay untouched, the same kind of scope cut the rest of this system
already makes (no real amortization curve on the mortgage either).

**Retirement savings (done).** A real 401(k)-style account
(`src/engine/retirement.ts`, `Character.retirement`): a contribution
rate (0-50%, adjustable in 1% steps in the Money tab) comes off gross
income **pre-tax** — the same pre-tax mechanic a real 401(k) uses,
genuinely tying into the income-tax system built two updates ago rather
than just being flavor, since the contribution actually shrinks the
taxable income `incomeTax()` runs on. The employer matches 50% of the
first 6% contributed (real-world-typical structure), added on top for
free. Growth is tied to the same simulated market everything else
invests in — each year the balance moves by the *average* of that
year's per-stock price change (the same numbers `tickMarket` just
computed), like a simple index fund, rather than its own separate RNG
model. Withdrawing before age 60 costs a real 10% early-withdrawal
penalty; withdrawing after doesn't (withdrawals aren't taxed again on
the way out, unlike a real 401(k) — a deliberate scope cut, not an
oversight, matching how nothing else in this system re-taxes stock
sale proceeds either). `totalNetWorth()` now includes the balance.
Verified exactly: pre-tax contribution shrinking taxable income by the
right amount, employer match staying capped at 6% even at a 20%
contribution rate, growth matching the actual market move that tick to
the dollar, and both withdrawal penalty paths.

This closes out the "money & world" update's whole open list from
three updates ago (stock market, debt/credit, taxes, retirement) — the
connective tissue from here is content, not new systems: more of the
event pool leaning on what already exists (a windfall event offering
"put some in retirement," a side hustle interacting with credit,
etc.), not another financial mechanic.

**World state (done).** A shared, persistent-per-save `WorldState`
(`src/types.ts`, `src/engine/worldState.ts`) ticks inside `ageUp()` —
Recession/Boom/War-Draft/Pandemic, at most one active at a time, each with
a randomized duration. It survives `restart()` and a new `startNewLife()`
unchanged (verified: starting a second life after game-over keeps the
same world year/history), which is the deliberate foundation for the
future Legacy DLC — your kid will inherit the same ongoing world, not a
fresh one. Effects: `effectiveSalary()` scales pay ±15% during
boom/recession (job list + actual income both reflect it);
`investment-tip`/`side-hustle`/`promotion-chance` shift their odds/
thresholds under boom/recession; a passive health tick during pandemic;
four new personal choice events gated on an active condition
(`src/data/events/world.ts`): `draft-notice` (war, age 18-25),
`recession-layoff-scare`, `boom-job-offer`, `pandemic-vaccine`. A "World
News" card on the Home screen shows the active condition and its
elapsed/expected duration — visible, not hidden math, per the whole
point of this update (BitLife's RNG feels arbitrary because you can't see
it coming). `lottery-ticket` deliberately stays untouched (pure luck, not
economically linked) — not every money event needs a world hook.
No job-availability shrinking yet (salary multiplier only) — a
reasonable v1 cut, not an oversight.

**Future tie-in, noted not scoped**: once the Crime & Punishment DLC
exists, tie its laws/penalties to `WorldState` too (a legal-climate
condition mirroring Recession/Boom), so a crime committed during a
"crackdown" carries different stakes than the same crime in an ordinary
year.

**Jobs and assets, made real (not started).** Two things this update
deliberately left thin, now scoped for a follow-up pass:

- **Real hiring** — an actual short interview scene (a few dialogue-style
  choices, odds shaped by smarts/looks/the relevant skill from an
  Activities lesson) instead of a flat success roll, and a real contract
  shown on offer (salary, at-will vs. term, benefits) instead of a job
  just appearing in a list. More job variety generally. Salary and
  availability keep pulling from `effectiveSalary()`/`WorldState`, now
  additionally shaped by the region system below once it exists. If the
  character rushed a Greek house (School, For Real below) and the
  interviewer happens to be from the same one, a real shot at getting
  hired on the spot, bypassing the normal odds entirely — a genuine
  "who you know" mechanic, not just flavor.
- **Multiple jobs, real hours** — `Character.job: Job | null` becomes
  `Character.jobs: { job: Job; hoursPerWeek: number }[]`, a real
  architecture change. A weekly-hours view lets a character split time
  across more than one job (a hard cap around 80hrs/week total); stacking
  hours past a real threshold starts draining happiness/health — the
  "juggling three jobs is rough" experience, not just a bigger paycheck
  for free. Minimum working age varying by *where* the character is
  (the real child-labor-law variance by state/country) is exactly what
  the region system below is for — this item is what actually consumes
  that once it exists, not a separate thing to build.
- **Real cars and homes** — actual makes/models/years replacing the
  current 5-tier abstraction, new-vs-used pricing, mileage that
  accumulates and maintenance that's a real recurring cost (and can
  trigger a breakdown event), and actually taking a car out for a drive
  as its own Activities entry. Housing gets more real variety
  (apartment/condo/house, not just a price tier) with property tax pulled
  from the region system below.

### Update: Where You're From — region, names, appearance, law & economy (v1 slice done)

**v1 slice shipped**: five real regions — US, UK, Nigeria, Japan, Brazil
(`src/data/regions.ts`) — each a real, load-bearing `RegionDef`, not
flavor text. `src/data/names.ts` restructured from one 14-name generic
pool into `NAME_POOLS`, a region-keyed pool of first/last names per
culture (real, respectfully-sourced names, not invented); the same
restructure directly fixed the "unnamed sibling/friend" bug (below), since
those event sites now generate real names instead of a hardcoded
placeholder phrase. A new region picker sits on `StartScreen` alongside
gender; `Character.originRegion` (optional, so old saves default cleanly
to `"us"` via `getRegion(undefined)`) threads through: starting family
wealth (`startingWealthRange` per region), a real state/local tax layer
stacked multiplicatively on top of `taxes.ts`'s federal-shaped brackets
(Japan's real flat local inhabitant tax, the US's blended state average,
UK/Nigeria/Brazil's real "no separate regional income tax" structure), a
job-market multiplier stacked on top of (never replacing) `WorldState`'s
existing boom/recession multiplier, and real regional drinking/gambling
ages gating the Bar/Club/Casino venues in Activities (`data/activities.ts`
already had a comment anticipating exactly this seam). Every numeric
approximation carries an inline comment marking it as a game-flavor
approximation, not a tax/legal citation. **Explicit decision, not an
oversight**: each region's real age of consent is stored in the data for
completeness but deliberately never wired into any gameplay gate — the
lowest one in a 5-region table would otherwise open romantic/hookup
content at an inappropriate age depending on where a character happens to
be born, which is the wrong call regardless of factual accuracy; every
actual age-gate in the game stays hardcoded at 18 regardless of region.
Verified via Playwright: real region-appropriate names/starting wealth,
identical salaries netting different take-home pay by region (local tax +
job multiplier both landing correctly), a UK character able to drink at
18 where a US character couldn't, and an old-format save with no
`originRegion` field loading cleanly.

**Deferred to a later slice**, matching the original scope cut below:
moving/immigrating as an adult, region-specific school-system shape (K-12
vs. tracked/vocational), per-region job tables in `data/jobs.ts` (the job
multiplier is the whole lever for now), per-substance drug legality
(single `drugsIllegal` flag today), driving-age/marriage-age retrofits
into existing event flows (only the Activities venue gate uses legal ages
so far), and expanding past 5 regions — **next candidates: India, Mexico,
South Korea, Germany** (picked to cover the biggest population/cultural/
tax-structure gaps the current 5 miss, not yet started). A real
appearance system beyond region-derived skin tone (the new `Avatar`
component, see the Presentation update below) and `appearanceFlavor`
text is still open too.

Original ask, for reference:

Character creation was bare: a gender picker and two free-text name
fields, defaulting to one small, culturally narrow hardcoded pool
(`src/data/names.ts` — about a dozen first names per gender, 15 last
names total) with no concept of where a character is *from*. The ask, now
broadened past just cosmetics: add a real **country/region of origin** to
character creation, and make it a load-bearing piece of the sim, not
flavor —

- **Names**: hundreds of real, region-appropriate first/last names per
  culture, not one pool reused for everyone regardless of origin.
- **Appearance**: `Stats.looks` is currently just a 0-100 number with no
  description behind it at all — no appearance system exists yet, visual
  or textual. Whatever gets built (starting with descriptive flavor text
  tied to origin, since there's no avatar/portrait system yet) needs to
  be demographically plausible for the chosen region, not randomized
  independent of it.
- **Cost of living & starting wealth** — the region a character is born
  into sets a cost-of-living tier (cheap/mid/expensive) that shapes
  starting family wealth and everyday prices; being born into a poor
  region and a rich one shouldn't feel the same.
- **Taxes** — a real jurisdiction layer on top of `src/engine/taxes.ts`'s
  existing federal-style brackets: a state/region tax rate stacked on top
  (some regions genuinely have none), and eventually sales tax on
  activities/shopping. US-shaped first (federal + state), generalized to
  other countries' flat/different systems as more regions get built out.
- **Law** — drinking age, smoking age, gambling age, driving age, age of
  consent, marriage age, and what's even illegal (drug legality
  especially) all vary by region — this is the piece that makes the
  Crime & Punishment DLC and the Activities update below (bars, casinos)
  region-aware instead of one hardcoded ruleset for everyone.
- **Job market** — average income and job availability shift by region,
  layered on top of (not replacing) `WorldState`'s existing boom/
  recession multiplier, so a recession hits a poor region harder than a
  rich one.
- **School system shape** — feeds directly into the "School, For Real"
  update below: US-style K-12 + 4-year college vs. other countries'
  tracked/vocational structures.
- Later: actually **moving/immigrating** as an adult — a visa/citizenship
  process, a new region's cost-of-living and laws applying going forward,
  leaving family behind.

This is a real content-research phase, not a quick data add — doing
regional naming, appearance, tax, and legal data respectfully means
actually sourcing accurate per-region information, not guessing, and it
can genuinely ship in slices (start with 4-5 real regions covering a
range of cost-of-living/tax/law, expand the list over time) rather than
needing every country on day one. Touches character creation UI (a
region/country picker on `StartScreen`), the `Character` model (a new
origin field), and becomes a required input to `taxes.ts`,
`worldState.ts`'s salary multiplier, and the Activities/School/Crime
updates around it. **v1 slice done, see above; full scope remains open.**

### Update: Activities — something to actually do (done)

The single biggest fix for "it's boring": a real panel of places to go
and things to do on a given year, instead of Age Up being close to the
only button that matters. `src/data/activities.ts` (catalog) /
`src/engine/activities.ts` (engine logic) split, same pattern as
`assets.ts`/`jobs.ts`, surfaced as a new "Activities" tab
(`ActivitiesTab.tsx`) between Life and People. The old 3-button Gym/
Library/Doctor row on the Life tab is gone — Gym and Library are now two
of the real venues below (same numbers as before), and Doctor moved into
this tab as its own quick action.

- **Venues (13)**: Park, Beach, Place of Worship, Library, Museum, Gym,
  Movies, Mall, Concert, Spa, Bar, Club, Casino — each with a flat age
  gate and real stat effects (health/happiness/smarts/looks, whichever
  fit), most free or a flat cost. Bar has a 15% rough-hangover chance on
  top of its base effect; Casino is a real gamble (45% win, payout
  1.2-3x the buy-in, 55% lose it all) — both resolve their random branch
  immediately, no separate event needed. Age gates are a flat number for
  now (`VENUES` in the catalog), same placeholder-until-real-regions
  reasoning as `lifeStage.ts` always used — real per-region drinking/
  gambling ages land with "Where You're From." **Scope cut**: no new
  `religiousness`/`sanity`/`generosity` stats yet (Worship's effect is
  happiness-only, described narratively) — those are a bigger surgery
  touching `StatBar`/`GameOverScreen`/every event, belongs to a
  dedicated stat-expansion pass, not bundled into this one.
- **Lessons (5)**: Music, Singing, Art, Martial Arts, Acting — each adds
  to a new `Character.skills` map (`SkillKey` in `types.ts`), shown with
  the existing `StatBar` component (it already falls back to a generic
  color/icon for a label it doesn't recognize, so no new UI component
  was needed). A 10% chance per lesson of a bonus "breakthrough" for
  extra skill. These skills don't do anything yet beyond display — they're
  real infrastructure for Fame & Flashbulbs' special careers, not wired
  to a payoff until that pack exists.
- **Dating**: "Browse Dating App" generates a real pool of 3 candidates
  (`generateDatingCandidates()` — random name, a flavor "vibe" line, an
  appeal score) to choose between, finally landing the "a real multi-
  option dating pool" item Foundations had flagged as deferred; pursuing
  one rolls a match chance off their appeal and creates a real partner
  relationship on success. Blind Date is the same single-candidate coin
  flip the old random event used, now player-initiated instead of waiting
  on the dice. All three gate at 18+. **Scope cut**: no STD risk modeled
  — noted, not built.
- **Hookup (revised)**: now a real two-step choice instead of resolving
  instantly — "Use protection" or not comes first (`buildHookupProtectionEvent`
  in `engine/activities.ts`, the same chained-`LifeEvent` pattern
  `commitCrime`'s arrest sequence set the precedent for), *then* the
  existing outcome (single: a small happiness swing either way; partnered:
  the real cheating mechanic, 50/50 caught-or-not). Going unprotected
  while fertile rolls a real 14% pregnancy chance per encounter.
- **Fertility and pregnancy, made real**. A real `usingBirthControl`
  toggle and a permanent `sterilized` flag (vasectomy/tubal ligation,
  $800, one-time), both on `Character`. Every path that can start a
  pregnancy — Hookup going unprotected, the `have-a-kid`/`unplanned-
  pregnancy` events, and IVF/Insemination/Donor (`tryConception`) — now
  funnels into one shared `Character.pregnant` flag instead of a baby
  appearing the instant a choice is made. `unplanned-pregnancy` is a
  real reveal moment with a genuine choice, **"Keep it" or "It's not the
  right time"** — the latter ends the pregnancy with a real, non-graphic
  emotional consequence (no baby), handled the same plain, stated-not-
  dramatized way the game already treats death and jail; termination
  itself isn't depicted, matching how nothing else sensitive in this game
  gets graphic either. The birth itself happens the *following* `ageUp()`
  — a real child relationship is created immediately (so events that look
  for a kid don't break) with a placeholder name, and `Character.pendingBabyId`
  holds up a new `NameBabyModal` (a real text-input prompt, blocking
  further play the same way `EventModal` does) before the game continues
  — no more nameless "Your child" appearing out of nowhere.
- **Vacations**: three tiers (Weekend Getaway/Beach/International) with
  real cost and a happiness/health boost scaled to tier; if the
  character has any alive family (partner, kids, or parents), the trip
  boosts their relationship levels too, which is what "family trips"
  from the original ask turned into — a variant of the same system
  rather than a separate one, since there's no parents'-house/childhood-
  activity system yet for a kid-taking-a-trip-with-their-parents version
  of this. **Scope cut**: cost doesn't scale by destination/region yet
  (flat per tier) — real distance/cost-of-living scaling is explicitly
  blocked on the region system in "Where You're From" below, which
  didn't exist when this was built (it exists now as a v1 slice, but this
  hasn't been wired up to it yet).
- **Surrender** (done): a real, confirmed voluntary end-of-life choice —
  a new "End of the Road" card at the bottom of Activities. Built as a
  chained `LifeEvent` (`engine/surrender.ts`, same pattern Hookup's
  protection choice uses): "Are you sure you want to end things here?
  This can't be undone." with "No, keep going" / "Yes, I'm sure", and
  only the latter sets `alive = false`. Stated plainly in the log, never
  depicted — same tasteful register as death, jail, and pregnancy-
  termination above. Building this surfaced a real gap: `chooseEventOption`
  in `gameStore.ts` had no `character.alive` check after resolving a
  choice (the only two prior death paths, `ageUp` and `attack`, each had
  their own bespoke check) — without the fix, "Yes, I'm sure" would have
  left a dead character stuck on the home screen instead of reaching Game
  Over. Fixed to mirror `attack()`'s existing check exactly.

Playwright-verified end to end (temporary `window.__store` driving, no
UI-only bugs found): every venue's cost/effect, Bar's hangover branch,
Casino's win and lose branches, a lesson raising `skills`, both Dating
App and Blind Date match/no-match branches, birth control toggling,
sterilization blocking conception, and a vacation boosting family
relationship levels. Re-verified after the pregnancy revision: the full
protection-choice → pregnancy-reveal → "Keep it" chain through the real
UI, `tryConception` setting `pregnant` on success instead of an instant
child, `have-a-kid`'s result now showing "You're expecting" as a popup
instead of resolving silently, and the birth → `pendingBabyId` →
`NameBabyModal` → a real chosen name landing on the child relationship,
also through the real UI end to end.

### Update: School, For Real (done)

Education today is an abstraction — grades happen off-screen, there's no
one to interact with. This update makes it a real place, four real
stages each with its own event pool, plus infrastructure a few other
systems now lean on. Deliberately scoped to K-12 + undergrad —
professional/grad school (med school, law school) stays where it already
lives, as its own multi-year beat inside Fame & Flashbulbs below, since
those are career-track detours more than a base-game stage everyone goes
through. Shape of each stage (school system, working-age gates) varies by
the region system above once it exists.

**New infrastructure this update needs:**

- `Character.gpa` (0.0–4.0) — starts tracking once elementary begins,
  genuinely consequential from middle school on (shifts tryout/club odds,
  later feeds college admission and academic probation).
- `Character.clique` — set at a specific middle-school event, can shift
  in high school.
- `Character.schoolActivities: string[]` — clubs/sports/teams currently
  enrolled in; a club tied to an existing Activities-lesson skill (Band →
  Music, Art Club → Art) actually boosts that skill, not flavor-only.
- Two new `RelationType`s, `"classmate"` and `"teacher"` — real named
  NPCs (2-3 classmates + 1 teacher/professor per stage), generated on
  entering each stage. A **School tab roster** lists them separately
  from the main People tab so they don't get lost among family/friends/
  exes as the list grows; when a stage ends, a classmate you were close
  to (`level` high) graduates into a regular `friend` relationship, the
  rest just fade off the roster rather than cluttering it forever.
  **Faculty-only actions**: Suck Up (relationship up, small chance of a
  real grade nudge), Insult (relationship craters, real chance of
  detention or getting reported yourself), Report — someone or something
  (a classmate cheating/bullying, a party, a fight) — helps your standing
  with whoever you reported to, costs you with whoever you reported and
  their friends. A real trade, not a free action.
- `Character.flags: string[]` — a genuinely generic "remember what
  happened" store any event in any life stage can set or check
  (`"rushed-kappa"`, `"expelled-once"`, `"reported-a-friend"`). This is
  bigger than School — it's the same shape of system the Zau Region
  project uses for its story beats — but School is what actually needs
  it first (a rush choice echoing in a job interview years later, a
  clique choice changing how a later event reads), so it gets built here
  and becomes standing infrastructure for every system after it.
- **Fighting** — a new "Attack" action on any NPC card, not School-
  exclusive. Rolls off `health` as the physical-capability proxy (no
  dedicated Strength stat yet); branches into a clean win, a real back-
  and-forth (both take a health hit), or it gets broken up first.
  Consequences scale with age and severity, and on a rare tail-end roll
  it can escalate to real tragedy — the other person dies (a manslaughter
  charge through Crime & Punishment, see its juvenile-justice addition
  below) or you do (ends the life like any other death, cause "killed in
  a fight") — handled the same plain, non-dramatized way the game
  already treats death and jail.
- **Design rule for this whole update**: anything a character can
  initiate on their own (skip class, throw a party, start a fight) is
  also something an NPC can invite/drag them into via a random event —
  build both entry points, not one or the other.

All 52 events built across `src/data/events/school-elementary.ts`/
`school-middle.ts`/`school-high.ts`/`school-college.ts`, `src/data/school.ts`
(college/major/housing/club/greek catalogs), and `src/engine/school.ts`
(roster generation/retirement, GPA, clubs, faculty actions, college
enroll/change-major/drop-out/graduate, seduction). `src/engine/fighting.ts`
holds the new Attack action. New `SchoolTab.tsx` between Activities and
People. Playwright-verified end to end (temporary `window.__store`
driving): elementary/middle/high/college rosters generate real named
classmates + a teacher/professor on stage entry and correctly retire on
exit; `clique` gets set from Lunch Table; club-join raises the tied
skill; every fighting branch (win/lose/broken-up, plus a forced tragedy
roll and a forced assault charge); juvenile arrest → capped sentence →
release onto a real ankle monitor → the record auto-sealing at 18, all
with real numbers matching by hand; college enroll/change-major/rush →
hazing → a real `greekHouse`/seduce-faculty/multiple degrees stacking
correctly across a second enrollment.

**Elementary (ages 5-10)** — 10 events: First Day of School (make a
friend right away / stick close to the wall), Show and Tell (bring
something cool / forget it's your day), Recess Pushed (push back / tell
the teacher), Spelling Bee (study hard / wing it), Class Pet Duty (accept
/ decline), Birthday Party Invite (go / can't go), The Quiz Peek (cheat,
a real caught-or-not branch / don't), Someone's Getting Picked On (step
in / look away), Lost Tooth (pure flavor), Field Trip (museum/zoo/farm,
flavor plus a small stat bump).

**Middle School (ages 11-13)** — 12 events: Lunch Table (the one that
actually sets `clique` — Jocks/Nerds/Artsy/Loners), First Crush, Group
Project Slacker, The Group Chat (speak up / stay quiet), Tryouts (sets a
real `schoolActivities` entry on success), Pick a Club (Band/Art/Chess/
Drama/Robotics), Growing Pains (soft, non-graphic), First Phone/First
Account (flavor now, real infrastructure for the future social-media
layer in Fame & Flashbulbs), Detention, Clique Pressure (go along /
refuse), Middle School Dance, Report Card (auto-effect — this is where
`gpa` starts being a real tracked number).

**High School (ages 14-17)** — 16 events: Where You Land Freshman Year,
Varsity Tryouts (boosted odds if the matching middle-school club/sport
happened), Run for Student Council, Ask Someone to Prom, Prom Night,
Homecoming, Sneaking Out, Parents Are Out of Town (a real party — a
button, not just a random event, per the dual-entry-point rule), Cheating
on a Test (real GPA stakes), Skip Class (button + invite, same rule),
Bullying (escalated version, either side of it), Guidance Counselor Talk
(foreshadows college, sets a soft preference flag), Job vs. Clubs (a real
tradeoff against the existing part-time-job jobs), A Teacher Notices You
(good or bad, a real `teacher` relationship), Senioritis, Graduation Day
(`once: true`, GPA decides honors, closes the stage).

**College (ages 18+)** — real menus first, not pop-ups: pick a school
(Community/State/Private/Ivy-tier, real cost + prestige + a harder GPA
bar to stay in the higher you go), pick a major, pick housing (dorm/
Greek house/off-campus apartment/commute). **Multiple degrees are real**
— `Character.degrees: { school; major; online }[]` instead of one slot,
so going back for a second one at any adult age is a genuine option;
**online/remote** is a real modifier, not strictly worse — cheaper, no
housing cost, can hold a job at the same time, trades off the on-campus
event set (no roommate/rush/dorm-life beats) instead of being purely
inferior.

14 events: Roommate Luck, Rush Week, A Hazing Moment (a real risky choice
inside rush), All-Nighter Before Finals, Office Hours (a real mentor
relationship with a professor), Group Project (college stakes), Spring
Break (its own flavor trip here, not literally calling into the
Activities module — a scope simplification, not a hookup between the
two systems), Failed a Class (retake / drop), Change Your Major (real
time/money cost), Thinking About Dropping Out (a genuine fork — closes
`educationStage` with no degree), Academic Probation (low GPA — improve,
or the next event is real expulsion, inline, distinct wording from
voluntarily dropping out), Campus Party, Internship Offer (a taste of
the future Career depth — a real, smaller-scale version of the
Greek-house hiring edge lives here directly, boosting the offer's own
odds; the bigger one described in "Jobs and assets, made real" above,
for every real job interview, is still unbuilt), Graduation. Plus
**Seduce/Hookup with a Dean or Professor** — 18+ (everyone in college
is), built the same way the Activities Hookup already is: no graphic
content, just real outcome-driven consequences — it can genuinely help
(favoritism, a grade break) or become a real scandal risk depending on
the roll.

**A real pacing bug this update's own testing caught**: Graduation was
originally `once: true` and gated on raw age (18+) — with multiple
degrees now real, `once` would have silently blocked a second
enrollment's graduation from ever firing again, and the raw-age gate let
it win the very first eligible year almost every time, skipping most of
the other 13 events. Fixed by gating on real years enrolled
(`Character.collegeStartAge`, ≥3 years in) instead of age, dropping
`once` (re-enrolling clears `inCollege`, which is what actually stops it
from repeating within one enrollment), and tuning its weight down to
match Rush Week's rather than dominating the draw.

**Scope cuts, honestly**: Attack lives on the School tab's own roster
for now (classmates/teachers), not yet on the People tab's family/friend
cards — extending it there is a fast follow, not built in this pass.
Report only ever targets a random current classmate, not a specific
picked one or a non-person incident. Roommate Luck/Rush Week/A Hazing
Moment stay `once: true` globally, so a second college enrollment later
in life doesn't replay them — multiple degrees deliver on "you can go
back," not "every beat replays identically each time."

### Update: Presentation & the native build

Visual polish (icons/animations/transitions), sound, then the actual
iOS/Android build once the web version is content-rich. Still free, no
IAP, per the rule at the top of this doc. This update never really
"finishes" — every DLC pack below gets its own presentation pass as it
lands (its own icons, its own screens), same as this one did for the base
game.

**Pulled forward and started early** (2026-09-22) — the plain-dark-cards
look was actively hurting usability well before the rest of this update's
turn, so the first slice landed now rather than waiting: a real design
system (`src/theme.ts` — color/spacing/radius/type tokens), a proper
font (Nunito, self-hosted via Google Fonts, loaded behind the same gate
as save hydration so nothing renders in the fallback face), real vector
icons (`@expo/vector-icons`) replacing raw emoji everywhere in
interactive chrome, and two reusable primitives (`Card`, `Button`)
applied across every screen and modal.

**Next slice (done)**: real animations — `StatBar` fill eases via
`Animated.timing` instead of snapping, with a value-pulse on change; tab
switches cross-fade; the age number pulses on `ageUp()`; the Age Up
button and every `Button` press spring-scale down; `EventModal` enters
with a scale+fade spring (remounts per-event via a `key={event.id}` so
the entrance replays every time, not just the first). A first sound pass
landed alongside it: four short tones synthesized by
`scripts/generate-sounds.mjs` (self-generated, zero network/licensing
dependency) played via `expo-audio` — Age Up, an event choice, any ex
action (text/call/booty-call/gift), and game over (which pre-empts the
Age Up cue on the turn a character actually dies).

**Versioning (done).** A real version number (`src/version.ts`'s
`APP_VERSION`) and an in-game changelog (`CHANGELOG`, newest first),
surfaced via a small "v1.0.0 · What's New" link on the Start screen
that opens `WhatsNewModal`. The point: make this feel like a real,
actively-shipped game with real builds, not a pile of invisible
features. Convention going forward — bump the minor version and add a
changelog entry when a Core Update or DLC pack lands, bump the patch
version for a real fix; the current entry (1.0.0, "The money update")
retroactively covers the whole Money & World push plus the collapsible
relationships UI, since versioning started after those already shipped.

**Next slice (done)**: the "major UI improvement" pass, part of the same
batch that shipped the region system and Surrender above. Real character
representation for the first time — `components/Avatar.tsx`, an original,
simple layered SVG portrait (circle head, rounded-rect shoulders, a preset
hair silhouette, dot eyes; deliberately geometric rather than
photorealistic, so it needs no external art and carries no copyright risk
— the alternative to using BitLife's actual assets, which was explicitly
declined). Skin tone comes from the character's region's palette
(`data/regions.ts`, flavor only, not a demographic assignment), hair
style/color from the frozen `avatarSeed` rolled at creation, so the look
is stable across reloads. Mounted on `HomeScreen`'s header (was just
text), `GameOverScreen`'s badge (replacing a static flower icon), and a
live preview on `StartScreen` that updates as the gender/region pickers
change. New dependency `react-native-svg`, verified compatible with the
real Expo *web export* specifically (not just the dev server) via a full
production build + static serve + Playwright pass, per this project's own
"a production build is worth re-checking" convention. Also: the four
near-duplicate modals (`EventModal`/`ActionResultModal`/`NameBabyModal`/
`WhatsNewModal`) got consolidated onto a shared `components/ModalBase.tsx`
(one place for the overlay/card/badge/entrance-animation chrome instead of
four copy-pasted ones — `NameBabyModal` picked up a real entrance
animation for free as a result), the `shadow` token that had existed in
`theme.ts` since the first restyle but was never actually applied got
spread into `Card`/`ModalBase` for real elevation, and every tab's
section headers were formalized onto the shared icon+title `headerRow`
shape with a real per-tab accent color pulled from the stat-color palette
(health/happiness/smarts/looks) instead of defaulting to primary green
everywhere.

**Refinement pass (done, v1.6.0)** — direction from the user: before adding
anything new, the game had to stop feeling empty, boring and cluttered and
reach a BitLife-or-better level of polish. An audit of a 32-year-old
character's screens found: the Life tab showed 3 lines while 92 events sat
unseen, the four stat bars filled a whole card on one tab, seven cramped
bottom tabs plus a full-width button, flat undifferentiated lists on every
other tab, and romance events naming partners literally "Your partner".
Fixed: **Life is now a by-age story feed** (hero card for the current year
with keyword-tagged icons, a world-news banner only when there's news, and a
paged "Your story so far" timeline; a new `Character.lifeLog` archives each
year on `ageUp()` so actions/income survive, old saves fall back to
`fullLog`). **Stats are a compact always-visible strip** under a gradient
header (avatar ring, occupation, region, money pill). **Seven tabs became
five** — Life, Activities (Fun + Crime via a segmented control), People,
Work (Career + School), Money. **Age Up is a gradient pill** showing the age
you're about to become. **People** is grouped (Partner/Family/Friends/Exes)
with a face for everyone (`PersonAvatar`, derived from name so no extra
saved data), relationship-strength bars, and MARRIED/ENGAGED chips.
**Career** has a job hero with gross/take-home tiles and requirement chips;
**Money** has a net-worth hero (cash/invested/debt) over five collapsible
sections with live summaries; **Crime** shows odds bars, reward/sentence
facts and tier-coloured cards; the **Start** screen got a gradient backdrop,
region flags and a bigger live avatar. New reusable kit: `GradientBg`
(react-native-svg), `Section`, `SegmentedControl`, `Chip`, `StatStrip`.
Lesson: on web, an absolutely-positioned gradient paints over un-positioned
`<input>` elements regardless of DOM order — content needs its own
`zIndex` layer above it. Verified with before/after screenshots of every
screen and a real click-through (14 Age Up taps, popups, tab switching,
expanding a person).

**Feel pass (done, v1.7.0)** — user feedback after testing v1.6.0: not
every year should throw a popup (it was repeating and not varying), the
color scheme could be better or come in several themes, and the game needed
animations, transitions, smoothness and reactions. **Quiet years**: about
1 year in 5 now passes with no decision popup (a quiet year right after a
quiet year is much rarer), with per-life-stage flavor lines so it reads as
a real year; measured 83% popup years over 347 simulated years. **No
repeats**: `Character.recentEvents` puts every event on an 8-year cooldown
(falling back to repeats only if the pool would be empty), so the same few
events stop looping. **Themes**: `theme.ts` now holds five hand-tuned
palettes — Midnight (the refreshed default), Ocean, Sunset, Forest and a
light Daylight — chosen from a picker (palette button in the header and on
the Start screen) that previews each one; all hardcoded colors were moved
onto tokens (new gradient/love/teal/shade/overlay tokens). Styles are built
once at startup, so picking a theme saves it and reloads — progress is saved
every action so nothing is lost; web only for now (native would need an
async read before first render). **Motion** (`src/motion.tsx`): staggered
FadeInUp entrances on the Life feed, People/Career/Crime lists and popup
choices; the Life hero replays every Age Up; tab content slides in; tab
icons bounce; money counts up with a floating +/- delta; stat numbers pop
and float their changes; the avatar pops each birthday and its face now
reacts to happiness (smile/neutral/frown, eyebrows tilt when sad); milestone
birthdays (1, 5, 10, 13, 16, 18, 21, 25, 30, ...) get confetti and a banner.
Bugs the tests caught: an SVG `origin` prop that isn't valid on web, and a
milestone banner that stranded itself on screen when aging again cancelled
its timer.

**Relationships expansion — Phase 0, Foundations (done, v1.7.1)** — first
step of the approved plan (see the plan file / "people who feel real"). Every
person in your life now goes through one factory, `engine/people.ts`
`newPerson()`/`addPerson()` (age via `bornOffset`, real `gender`, `traits`,
`job`, `health`, hidden `favor`/`fertility`, `status`), and old saves are
backfilled deterministically on load (`ensurePeople()`, seeded by person id
+ avatar seed, so a reload never rerolls anyone). New `engine/mortality.ts`
(the player's `deathChance` moved here), `engine/decisionQueue.ts` (a
serializable `Character.decisions` queue of descriptors that outranks random
events in `ageUp()` and is restored on reload — nothing queues into it yet).
`Character.sanity` (hidden, default 75) and `fertility` exist. Modal upgrade:
`EventModal` scrolls, shows a `who` header, and supports `sublabel`/
`disabled`/`tone` on choices; `LifeEvent.logText` controls what lands in the
log. `PersonAvatar` uses the person's real gender (seeded by id), People tab
rows show age · job. Bug fixes: `parent-passes` named the wrong parent and
ignored age; `sendGift` accepted negative amounts; sibling lookups ignored
`alive`; `children()` counted placed/adult kids for minor-kid events; exes
drifted into a relationship on the first warm text (now rarer, needs level
85); `bootyCall` had no age or contact guard (18+ for both, hardcoded);
ambient texts ignored blocked/estranged people; faded-out classmates/teachers
were marked `alive: false` (that flag now only ever means a real death — they
are removed instead); `getSterilized` copy assumed a gender.

**Relationships expansion — Phase 1, Interactions core + teen dating (done,
v1.8.0)** — `engine/interactions.ts` is the one place everything you can do
with a person lives: `actionsFor(c, r)` is the pure catalog the UI renders
(available / used-up / locked-with-reason, with `used/cap` pips) and
`runPersonAction()` performs one (store: `personAction(relId, key, amount?)`,
chained through `applyChained` so conversations/pickers come back as popups).
Yearly caps per person (talk 3, spend time 3, go out 2, party 1, sleepover 2,
gift 3, give 3, ask 2, ask-out 1) with `dim()` diminishing returns
`[1, .75, .5, .3, .2]`, stored in `Relationship.yr` (resets when the player's
age changes). **Talk** → `engine/conversations.ts` + `data/conversations/*`
(95 scenes across parent/sibling/friend/partner/child/grandchild/coworker/
classmate/ex, 2-4 choices each, `{n}/{he}/{him}/{his}` tokens with they/them
grammar fixes, a `seen` list so scenes don't repeat). **Gifts** →
`data/gifts.ts` (123 items with taste tags + audience) and `engine/gifts.ts`:
ten offers per person per year seeded by id + age (stable within a year,
different across years/people, mixed across price tiers by how much money you
have), hidden per-person tastes (3 likes / 2 dislikes), reactions ×2 / ×1 /
×0.4 with a repeat-gift penalty, and what you learn shows up as a hint next
year. **Money**: `AmountPicker` (drag slider, log-scaled when the range is
wide, ± steppers, 25/50/Max chips); ask success uses favor/level/amount vs the
person's capacity/what you already owe, shown to the player only as
"Likely / Could go either way / Unlikely"; borrowing writes `Relationship.
ledger` and giving to someone you owe pays it down. **Outings** (`data/
outings.ts`): separate venue lists for minors / adults / couples / parties /
sleepovers. **PersonSheet** replaces the expanding cards (hero, chips, animated
bond bar, ledger, categorised action grid, Messages). The sheet steps aside
while a popup is open and returns refreshed. **Teen dating from 13**:
`romanceAllowed()` = adults with adults, or 13-17s with 13-17s within a year -
never across 18; classmates/friends get **Ask Out**; `data/events/
teen-romance.ts` (a classmate asks you out, you have a crush, school dances
solo/as a couple, drifting apart); teen couples get dates → hold hands (needs
a date) → first kiss (needs two dates, bond ≥ 60) and nothing beyond that;
**Break Up** turns a partner into an ex (divorce costs money and can't be
undone), which unlocks the Exes group at any age. Hardcoded gates: party is
adults-only, sleepovers never cross the age-18 line, booty call requires both
18+, the old fake `first-crush` event in teen.ts was removed. **Real bug found
by the test**: a popup's choice closures captured the character object from
when it opened, but the store swaps in a shallow copy afterwards, so plain
fields like `money` written by a popup choice were silently lost — popup
effects now use the character passed at resolve time (`effect(cc)`). Verified
by a 120-life sim (0 age-gate violations, 0 errors) + Playwright UI tests
(sheet, talk, gift, slider drag, ask, outings, caps, teen couple → ex).
Deferred to later phases per plan: news feed, aging/dying relatives, funerals,
intimacy/pregnancy/adoption (18+), ex stalking/restraining orders, kid
parenting + pressure.

**Relationships expansion — Phases 2 + 3, Lifecycle, news feed, death and
funerals (done, v1.9.0)** — `engine/relatives.ts` `tickRelatives()` runs every
`ageUp()`: relatives' health drifts with age, they develop conditions (`engine/
mortality.ts` `CONDITIONS`: hypertension, diabetes, cancer, heart disease,
stroke, COPD, kidney disease, arthritis, dementia, depression - each with an
onset age/chance, a mortality multiplier and, for the serious ones, a treatment
cost), roll a death chance (`relativeDeathChance`: your own `deathChance` ×0.6,
× their conditions capped at 8, ×0.55 if treated, ×1.8 for 60+ in a pandemic,
a tiny `MINOR_DEATH_RATE` under 18), drift apart if a year passes with no
contact (per-type rate, family floors at 12; a friend under 20 for 3 years
becomes "distant"), repay what they owe you, and generate news. **News**:
`data/news.ts` templates → `Character.yearNews` → archived on
`YearRecord.news`; a budget of 4 non-death items a year (6 for a serious
diagnosis in the family) so it never floods; LifeTab has an **Around you**
card (avatar + kind icon) and archived years show their news too. **Decisions**
(`engine/decisions.ts`, registered into `decisionQueue.ts`): `funeral`,
`crisis` (serious diagnosis) and `request` (money ask). All three commit their
effects only on the terminal choice, so a reload mid-chain re-offers them and
can never double-charge - the funeral is a two-step chain (pick a send-off →
say a few words) that only pays on the eulogy step. **`killRelative()`** is
the single death entry (marks deceased via `markDeceased`, grief hit scaled by
closeness, `griefYears` lingering sadness, obituary line + news, queues the
funeral for family/partner/kids and friends at bond ≥ 80). Funeral tiers: county
$600, cremation $1,500, traditional $9,000, lavish $24,000, donate to science
(free, mourners −3), let the family handle it (free, mourners −8); a minor at a
funeral gets three coping choices and no costs. **Estates**: hidden wealth² →
a parent's estate goes to the surviving parent, you inherit from the last parent
(split with living siblings) and from a married partner. **Memorial**: PeopleTab
"In memory" group (collapsed) → PersonSheet in memorial mode with Leave Flowers
($25) and Remember Them. The random `parent-passes` event is gone (real
mortality replaces it); a fatal fight now goes through `markDeceased`. Balance
sim over 220 lives across all five regions: 2.8 funerals/life (max 5), parent
dies when you are ~43 (P10 30, P90 56), 1.1 diagnoses and 4.4 money requests per
life, ≤ 8 news items in the busiest year, save ≈ 129 KB at ~78, zero exceptions.
Playwright: funeral options, two-step commit, estate maths, donate/family
options, reload mid-decision, two deaths queued in order, minor branch, memorial
sheet.

**Relationships expansion — Phase 4, Intimacy, pregnancy, adoption (done,
v1.10.0)** — `engine/intimacy.ts`. Everything here is gated on **both people
being 18+** (hardcoded, never a regional setting) and intimacy is
fade-to-black text only. **Fertility**: `fertilityFactor = ageCurve × (0.35 +
0.65·fertility/100) × (0.6 + 0.4·health/100)` with separate curves for a
biologically female / male person (`Bio`, fixed by gender, picked once by id for
nonbinary; `Character.bio`/`Relationship.bio`), and conception per encounter
`0.30 × Fa × Fb × mult` (condom ×0.08, birth control ×0.05, both ×0.01,
trying ×1.8; sterilized or same-bio = 0). Measured over 900 fresh couples each:
unprotected at 30 = 15.7%, condom 1.2%, trying 28.8%, unprotected at 42 = 2.1%.
**Make Love** (partner sheet, cap 3/yr) shows a protection popup only when a
baby is actually possible (options disabled when nobody is on birth control), a
"not in the mood" roll from the hidden `favor` + bond, and chains the reveal on a
pregnancy. **Reveal**: when you carry - keep / plan an adoption / not right now;
when your partner carries - four things you can say, and *their* decision
(`partnerDecides`, shaped by what you said, bond and mood) decides; opposing them
costs bond. `Character.pregnancy {carrier, carrierId, otherParentId,
conceivedAge, plan}` replaces the old `pregnant` boolean (old saves migrate in
`ensurePeople`). **Birth** is the year after (`tickPregnancy` in `ageUp`, with a
miscarriage roll: 7%, +8% at 35+, +5% low health, 3% via surrogate): a kept
baby is a real child with `coParent` and the naming prompt; a planned adoption
queues an `adoption` decision (open / semi-open / closed - initial bond 60 /
45 / 30, a closed one is `hidden`). **Placed children**: only *Write to Them*
(2/yr) and, for open adoptions, *Visit Them* ($150, 1/yr); closed/semi-open
children who reach 18 have a 6%/yr chance of a `reunion` decision (meet /
write back / not ready). **Also rerouted**: the random hookup uses the same
model with a generated one-night partner (`ex`, bond 20) if it leads to a
pregnancy; `have-a-kid` (a year of trying) and `unplanned-pregnancy` events
only fire for couples where a baby is possible; Assisted Conception picks a
carrier (you if female-bio, else a female-bio partner, else "you'd need a
surrogate") and gained **Surrogacy** ($60,000, 50%). Age-gate tests: no Make Love
at 17+17, 20+17, 17+25; hookup/IVF refused at 17; 18+18 allowed. Verified
(`Playwright`, forced RNG): every branch above incl. reload mid-pregnancy,
adoption kinds, reunion, miscarriage, legacy migration, same-gender + surrogacy.

**Relationships expansion — Phase 5, Exes + restraining orders (done,
v1.11.0)** — `engine/exes.ts`. The ex toolkit unlocks the moment you have an ex,
**at any age**: Text / Call (3 and 2 a year), Chit-chat (the ex conversation
scenes), Gift, Argue (a 3-way popup), Look Them Up (a stalking chain: social
media / drive by / show up at their door for adults; social media / ask a mutual
friend / leave it for minors), Ask to Get Back Together (only where a romance is
allowed at your two ages, and never while you're with someone), Block / Unblock.
**Adult-only, hardcoded**: Booty Call requires both of you 18+ (and reuses the
Phase 4 protection popup + pregnancy model; with a current partner there's a 30%
chance you're caught and it ends; with none there's a 15% chance it rekindles).
**Hidden numbers**: `Character.sanity` (default 75; craziness = 100 - sanity;
stalking −1/−2/−3, arguing/spiralling −1/−2, jail −3/yr, grief/misery −1, drifts
back toward ~72; **therapy** $120 = +8, in Activities) and a per-person
`craziness(r)` derived from their id + traits (never stored). **Harassment**:
`Relationship.harass` rises with unwanted contact (texting/calling/gifting/asking
someone whose bond is under 30, plus stalking), halves each year, and `incidents`
counts escalations. **Orders**: each year `threat = harass × (1 + max(0, 60 −
sanity)/60)` and `p = clamp((threat − 4) × 0.12, 0, 0.9)` (measured: harass 6 at
healthy sanity = 24%, at sanity 20 = 72%) queues an `orderServed` decision with
five answers - comply (2 years, 4 with 4+ incidents), contest with a public
defender (30%), hire a lawyer $2,500 (60%), write an apology (40%, only if the
bond is still ≥ 15), or ignore it. While an order is in force every contact action
is locked with "Restraining order until <age>" (Block stays); if you chose to
*ignore* it the actions stay open but any contact triggers a real arrest via
`buildArrestEvent` (a synthetic "violating a restraining order" crime, same
machinery as fights). A volatile ex (craziness > 65, bond < 40) can start
harassing you (`exHarassment`: ignore / block / confront / **file your own order**
$150 / change numbers $400); an order you hold is sometimes violated. Also: the
old text-thread modal is now a read-only history (every action lives on the
person sheet so the same limits, orders and age gates always apply), `coworker`
people are generated on every job change (close ones become friends when you
switch jobs) and adults can ask one out. Playwright (forced RNG, 37 checks): ex
options at 14 / 18+18 / 18+17 / 17+18, minor vs adult stalking choices, harassment
counting, the order odds at both sanity levels, comply / contest win+lose / letter /
ignore, lock behaviour, violation arrest, expiry, volatile-ex harassment + your own
order, ask back (teen ex, partnered), cheating caught, coworkers, therapy.

**Relationships expansion — Phase 6, Kids + pressure (done, v1.12.0)** — the
end of the plan. `engine/kids.ts`. **Age brackets** (`bracketOf`): baby 0-2,
toddler 3-5, child 6-12, teen 13-17, adult 18+. **Parenting** (your own
children only, capped per year): Play Together (≤ 8), Read a Story (1-10), Help
with Homework (6-17: smarts +3), Discipline (4-17: a 4-way choice - talk it
through / ground them or time-out / take the phone or a toy away / let it slide;
nothing physical is on the menu) - hidden `Relationship.kid {smarts,
discipline, resent, path, partnered, grandKids}` shapes how they turn out
(created at birth, backfilled for old saves). **Pay for College** ($10,000, 17-24).
**Pressure** exists only where it's the child's own call and it is consequence-
driven, never coerced: *Encourage College* (guidance, 16-24), *Push for a Job*
(20-50, only if they have none), *Nudge to Settle Down* and *Push for Marriage*
(only from the region's `marriagePressure.minChildAge`: US 25 / UK 26 / Nigeria
23 / Japan 26 / Brazil 24, and marriage only once they're partnered). A child
complies with a chance built from bond, discipline, resentment and the region's
`strength` (US 0.2, UK 0.15, Nigeria 0.7, Japan 0.5, Brazil 0.45): measured
compliance for "settle down" at bond 70 = 40% in the US vs 59% in Nigeria. Even a
yes costs 2 bond; a refusal costs 7 (job/college) or 5 + (1 − strength) × 8
(settle/marriage) - so refusing stings more where the culture expects it less
(US −11, Nigeria −7) - and adds `resent`, which lowers later compliance and fades
over time. **Growing up** (`tickKids`): at 18 they pick college / work / a gap
year (news), graduate at 22, and on their own time partner up (22-36), marry
(24-40) and have babies (24-42, max 4 per child) - which creates real
`grandchild` people (`coParent` = your child) and a news item. Family-planning
events were split into **have-a-kid** (first baby) and **have-another-kid** so
couples get the conversation again: measured over 150 committed couples who tend
the relationship, 1.4 children on average (28% child-free), and a store guard now
stops any person action from overwriting a popup that's still waiting.
Full-game **monkey test**: 90 lives with random actions on random people
(16,620 actions across every system: talking, gifts, money, outings, exes, orders,
adoption, parenting, memorials...) and random popup answers - 0 exceptions, 0
age-gate violations (no adult-only option ever offered to a minor pair, no
pregnancy under 18), no out-of-range bonds, lives to 94, save 18 KB.

**Relationships expansion complete (v1.7.1 → v1.12.0).** Ideas for later:
in-laws and extended family, a "family tree" view, cheating/marriage counselling,
weddings you plan and pay for, wills, pets as relationships, more conversation
scenes (95 now), rematch scaling for teen exes.

**Still open for later in this update**: a mute/volume toggle (there's no
settings surface at all yet to put one on), a custom app icon/splash
screen (still Expo's generic defaults), and a deeper visual pass beyond
this slice — more avatar variety (only a few hair presets/skin tones
exist per region so far), and richer per-screen layout beyond the
mechanical headerRow/accent-color pass.

---

## DLC Packs

Each of these is a whole new system, big enough to design, build, and
verify as its own unit — the "DLC" framing is purely organizational (see
"How this roadmap is organized" above). All free, all unlocked from the
start once built, same as everything else.

### DLC: Crime & Punishment — v1, v2 + juvenile justice done, prison activities still open

**v1 (done).** A real Crime tab with eight crimes across three tiers
(petty/moderate/serious — `src/data/crimes.ts`), each with a real success
chance (`successChance()` in `src/engine/crime.ts` — your smarts shifts
it, not a flat roll) and a real reward range on success. Getting caught
doesn't auto-resolve: it produces a synthetic "arrest" `LifeEvent` reusing
the exact same `pendingEvent`/`EventModal` machinery `ageUp()` already
uses for random events, so no separate UI was needed for it. Jail is its
own branch inside `ageUp()`: no job income (naturally, since the job was
cleared), no random civilian events, a dedicated sentence tick instead
(`tickSentence()` — countdown, a 15% parole roll once you've served half,
release), and real hardship (extra happiness loss every year, a 10%
chance of a fight). A criminal record follows you for real: `data/jobs.ts`
gained `requiresCleanRecord` on the trust-based jobs (teacher, nurse,
doctor, lawyer, accountant, bank teller), and `availableJobs()` filters
them out.

**v2 — the court/lawyers pass (done).** What v1 punted on. The arrest
choice is now a real two-step court sequence instead of a single "pay
bail" screen: **plead guilty** for a certain, halved sentence, or **fight
the charges**, which chains a second choice screen — *"who's defending
you?"* — Public Defender (free, worse odds), Hired Lawyer, or Top Lawyer
(both cost real money scaled to the crime's tier, and shift the
conviction-avoidance chance), each filtered out of the list entirely if
you can't afford it. The trial verdict is a real roll (crime tier + lawyer
quality + your smarts + whether a `crackdown` is active), landing on
either full acquittal (no record, a happiness boost) or conviction at the
*full*, unreduced sentence — meaningfully worse than taking the guilty-
plea deal, which is the actual risk/reward the choice is built on.

This needed a real engine capability that didn't exist before: **chained
choice events**. `EventChoice.effect` can now optionally return a
follow-up `LifeEvent` (`void | LifeEvent`, so all ~100 existing events
are untouched — they just don't return anything), and `resolveEvent`
passes it back up so the store sets it as the *next* `pendingEvent`
instead of clearing it. Same `EventModal`, next screen. This is now the
standing pattern for any future player-initiated action that needs a
real multi-step choice, not just crime.

A `WorldState` **crackdown** condition joined Recession/Boom/War/Pandemic
(same shape, `src/engine/worldState.ts`) — while active, both the
initial success chance to commit a crime *and* the trial's conviction
chance get worse, the stakes-raising tie-in v1 had noted as planned.
**Expungement** closes the loop v1 left open: `recordCleanYears` ticks up
every year outside jail (naturally starts counting from release, not
conviction, since the tick is skipped while `c.inJail`), resets to 0 on
any new conviction, and once it hits 7, a "Petition to expunge" action
appears in the Crime tab (a real filing fee, a real smarts-shifted
success chance) that can clear the record for good.

Verified exactly (deterministic `Math.random` overrides): the guilty-plea
sentence math, the chained trial event appearing with the right
crime-tier-scaled lawyer costs, conviction/acquittal credit-score deltas,
lawyer-tier affordability filtering down to just the Public Defender,
expungement's exact fee and gating, and the clean-years clock ticking
correctly outside jail.

**Still open, not forgotten**: prison itself still has no activities
beyond the automatic sentence tick (no yard time/library/cellmate
choices) — the next natural slice for this pack whenever it's picked
back up.

**Juvenile justice (done, built alongside School, For Real).** An arrest
used to be identical for a 15-year-old and a 40-year-old — same court/
lawyer/prison sequence, same record. `buildArrestEvent()` (now exported
from `engine/crime.ts`) caps the rolled sentence at 3 years and sets
`isJuvenileRecord` for anyone under 18, in both the guilty-plea and the
trial-conviction path — computed once at the top before any label text
is built, so what's shown always matches what's applied. `tickSentence`
gives a juvenile release a real 50% shot at coming out on an **ankle
monitor** instead of walking free (`onAnkleMonitor`/`monitorYearsLeft`,
ticked every non-jail year by `tickAnkleMonitor` — mostly counts down,
an 8% curfew-violation chance adds time back on). `tickJuvenileRecordClear`
seals the record automatically at 18, instead of needing the adult
path's 7 clean years. The main on-ramp is the new Fighting action from
School, For Real — a bad high school fight escalating into an assault
charge is the intended way a player actually reaches this system, not a
cold "commit a crime" menu pick. Fighting's rare tail-end death outcome
(`engine/fighting.ts`) routes through the *adult* manslaughter/murder
branch of this same system regardless of the fighter's age (via two
synthetic `CrimeDef`s reusing the exact same arrest/trial/lawyer
machinery, the standing pattern this file already noted for exactly this
kind of reuse), since that's the one outcome too serious for the
juvenile track's lighter handling to make sense. Verified exactly: a
forced assault charge on a 16-year-old capped the sentence, flagged it
juvenile, released onto a real ankle monitor, and sealed itself at 18 —
all matching by hand.

### DLC: Mind & Body — not started

Health and personality depth. `Stats.health` already exists as a core
stat (Core Update: Foundations) — this pack is what turns it from a bare
number into real systems: diagnosable conditions instead of an abstract
health number, mental health (therapy, depression/anxiety as their own
arcs, not just flavor text), addiction mechanics, hospital visits with
real choices, and life expectancy that's actually shaped by health
history, not just a dice roll against age.

Also where permanent **personality traits** belong (Introvert,
Short-Tempered, Workaholic, Charismatic, etc.) — rolled or earned through
childhood events, and actually load-bearing: they should shift which
event choices are available, how fast skills grow, and how a character
reacts to trauma, not just be a label. This is a genuine gap in the
current build.

### DLC: Fame & Flashbulbs (formerly "Career & Fame") — not started

The Career tab and job ladder already exist as part of the base game —
this pack is the depth pass on top: full ladders with real
promotions/demotions/firing, starting your own business, and school arcs
that are their own multi-year beat (med school, law school, grad school)
instead of one "college" checkbox (the base-game "School, For Real"
update covers K-12 and undergrad; this is where the professional-track
detours live). The military path that used to live in this list is now
its own pack, **Enlisted**, below.

The renamed half of this pack is the fame track: real special careers —
actor, musician, pro fighter/boxer, athlete, influencer, gamer,
streamer — each built out with its own progression when its turn comes,
not just a job title with a bigger paycheck. Built on top of the
Activities update's lessons (a music/acting/art lesson skill is the real
gate into the matching fame career, not a coin flip). **Social media**
slots in here too, as its own slow-build layer once picked up: posting,
follower counts, going viral (good or bad), feeding back into the fame
track rather than existing on its own.

### DLC: Enlisted — not started

A real military path: enlisting, ranking up, deployment, and the
consequences of a full-length service career — pulled out of Fame &
Flashbulbs into its own pack since it's a different shape of career
(rank/duty/deployment beats promotion/firing), and it already has a real
hook to build on: the War/Draft `WorldState` condition (Money & World
update above) currently only produces a single draft-notice event — this
pack is what actually gives enlisting somewhere to go once you're in.

### DLC: The Hill — not started

Politics as a real career track: city council, mayor, state/national
office, all the way up — campaigns, scandals, approval rating, the
works. A genuinely different shape of career from a normal job ladder
(you're elected, not hired/fired), which is why it's its own pack rather
than a line item in Fame & Flashbulbs.

### DLC: Paws (formerly "Pets & Hobbies") — not started

Adoptable pets with their own real care loop (feeding, vet visits,
breeding, losing them) — rescoped down to just pets now that hobbies has
a home elsewhere: building a skill through a lesson lives in the base
Activities update, and turning that skill into a career lives in Fame &
Flashbulbs. Renamed so the pack name actually says what it is.

### DLC: 'Til Death — not started

The deeper relationship-lifecycle pack: weddings as their own real beat
(not just a "you got married" line), a divorce that can actually turn
into a custody battle over the kids, and a real will/inheritance system
for when a character dies — who gets the money and the house, and
whether that's contested. (Fertility — birth control, IVF, insemination,
a donor, vasectomy/tubal ligation — already lives in the base Activities
update, not here, since it's a during-life choice rather than an
end-of-life one.) Connects directly into Legacy below: a will is what a
next generation actually inherits.

### DLC: Legacy — first version shipped in v2.22

Play as your kid after death (a real family tree across generations), an
achievements/records screen, stats worth bragging about ("longest life,"
"richest," "most kids"). Depends on `WorldState` already surviving across
lives (done, see Money & World above) — that was built specifically so a
new generation inherits the same ongoing world instead of a fresh one.
Also depends on 'Til Death's will/inheritance system above — what your
character leaves behind is what the next generation actually starts
with.


## Planned next (from the 2026-12 planning chat)

Ideas that came out of an outside list of "what makes a life sim feel like a real game", sorted
against what already exists.

Already built: dynamic layered avatars (age lines, health tint, outfits, shading), floating stat
deltas, confetti, spring pop-ups and screen shake, sounds, and checking the UI with Playwright.

Queued next, in this order (the user's call, 2026-12):
0. ~~Ambitions~~ shipped in v2.21. ~~Legacy~~ shipped in v2.22 (first version). ~~Crime path~~ shipped in v2.23. Next candidates: Paths That Play Differently (politics, corporate ladders), Stardom, a journal theme, pets, a family-records screen across generations.
0b. **Depth everywhere, rich and poor** (taken piece by piece after Ambitions): things to do, stuff happening and random events at every wealth level, including a real **homelessness overhaul** (shelters, sleeping rough, day labour, getting an address back, the people you meet) and richer lives for the wealthy beyond buying things.

Planned, in this order:
1. **Memories & Consequences.** Hidden memory tags on the character (`dropped_out`, `betrayed_a_friend`,
   `viral_scandal`, `bankruptcy`...), set by event choices and read by events 10-30 years later so early
   choices come back. A Memories tab with a scrollable life timeline (turning points, net worth graph,
   links from a choice to what it caused), also shown on the game-over screen.
2. **People Who Remember.** People remember specific things you did (a loan you never repaid, a birthday you
   missed, a favour), have goals of their own, and start things: ask for money, start a rivalry, invite you
   into a scheme, introduce you to someone.
3. **Paths That Play Differently.** Crime (heat meter, crew loyalty, territory), politics and corporate
   (a network of favours with named people), and a deeper business/fame loop (launches, scandals).
4. **Stardom.** Actor, musician, model, presenter, talent shows, agents, awards (v2.10 in FAME.md).
5. **A tactile theme.** An optional journal/scrapbook theme with paper texture and handwritten accents.


## v3.0 overhaul (in progress, on the `overhaul` branch)

See `OVERHAUL.md` for the master plan and progress log. Phase 0 (seeded RNG, golden lives) and Phase 1 (status layer, ledger, one death path, year pipeline, Director, save v2, `npm run verify`) are done as 3.0.0-alpha.1. Next: Phase 2, the new UI shell and design system.
