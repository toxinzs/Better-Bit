# BetterBit 3.0 — The Overhaul (master plan)

Status: **DRAFT for discussion. Nothing in this plan is built yet.** This file is the source of truth for the overhaul. Update it as decisions are made, and read it at the start of every overhaul session.

Goal: not a content update. A new game built on the same idea: new architecture, new systems, every old system rebuilt to talk to every other one, a new look, new animation, a new UI. After it ships, 2.x should feel like a prototype.

## 1. Principles

1. **Things must matter.** Every number the player sees must change something somewhere else. A stat nothing reads gets cut or wired up.
2. **One truth per concept.** Money, wanted status, housing, health and relationships each live in one place that everything else reads. No system keeps its own private copy.
3. **Systems are rules, not scripts.** Events and decisions declare what they need ("only if broke and not in jail") and a shared layer decides if they fire. Nobody hand-checks `inJail` in 12 files.
4. **Always playable.** Each phase ends with a game that runs, passes its sims and gets published to the beta artifact. We never sit on a half-broken main.
5. **Prove it before moving on.** A phase isn't done until the sims, the invariants and a browser pass say so.
6. **Plan survives memory loss.** Decisions live in this file, not in anyone's head.

## 2. What the audit found (why the overhaul is needed)

- Newer systems (worry, street, legacy, ambition, prison, reentry, fund, underworld) are read by only 1 to 7 other files. Older fields (stress 41, social 21, business 13) are read everywhere. Result: islands.
- Dirty money is invisible to taxes, net worth, debt, estate and worry.
- Fugitives can't flee abroad. Immigration, abroad and location never check wanted status.
- Deaths in fighting and surrender skip the estate and legacy path entirely (an actual bug).
- Crew members aren't people. PeopleHub and PersonPage don't know they exist.
- Family, romance, senior and wedding events ignore jail, reentry and crime status.
- About 30 yearly ticks run in one hard-coded chain. About 10 separate once-a-year throttle fields. No shared pacing, so a bad year can stack 5 decisions and a quiet year gives none.
- Character has about 174 flat fields. The save is one blob under `@better-bit/save/v1` with no schema version and no migrations.
- About 100 menu routes in one union. Old tab screens and new drill-down screens coexist. The memory system's 28 regex rules predate most new systems.

## 3. Architecture pillars (the invisible half)

### A1. Life Status layer
A single module of selectors every system and event reads: `isBroke`, `isWanted`, `isIncarcerated`, `onPaper` (parole/reentry), `isHomeless`, `isIll`, `isGrieving`, `isFamous`, `familyStanding`, `lifeStage`, `wealthTier`, `stressTier`. Events declare `needs: [...]` and `blockedBy: [...]` in terms of these.

### A2. The Director (one decision scheduler)
Replaces per-system throttles. Systems submit candidate decisions with a priority, a category and a cooldown. The Director picks what fires each year using a budget (so a year isn't flooded or empty), avoids repeats, follows story arcs (a crisis is followed by fallout, not by a random lottery event), and always lets a consequence cut the line.

### A3. One Ledger
All money in one model: accounts (cash, bank, dirty, investments, property, retirement, trust) and liabilities (loans, cards, taxes owed, arrears, child support). Every transaction has a source, a category and a taxable flag. The budget screen, taxes, audit risk, net worth, estate, laundering, divorce settlements and bankruptcy all read it. Fixes dirty-money blindness permanently.

### A4. Tick pipeline
Systems register into named phases instead of being hard-wired in `ageUp`:
`birthday → income → expenses → people → world → consequences → status checks → death → director`. Each system declares what it reads and writes, so order bugs become visible. The pipeline is the only place that calls ticks.

### A5. Character model split
Flat 174 fields become domain slices (`money`, `body`, `mind`, `work`, `family`, `home`, `crime`, `fame`, `legacy`, `meta`). Each domain module owns its slice and exposes selectors. Other domains go through selectors, not raw fields.

### A6. Save v2
Schema version number, ordered migrations, multiple save slots, autosave, **export/import save code** (copy to clipboard, valuable when the only device is a school one), corruption fallback, log compaction. Old saves migrate in; they are never dropped.

### A7. Seeded randomness and test tooling
All rolls go through one seeded RNG, so any bug can be replayed from a seed. One `verify` command runs all sims plus invariants (money adds up, nobody is both dead and employed, ledger balances, no orphaned decisions). Golden-seed lives replay on every change.

### A8. Content engine
Events become data with conditions, tags, weights and consequences, authored in one format. The old event files are ported, not rewritten blind, and every event gets a status requirement so nothing fires out of context.

## 4. World and people

- **Everyone is a Person.** Crew, cellmates, coworkers, officers, neighbours, exes and heirs all use one person model with a relationship, a memory of you, a life of their own (they age, change jobs, move, die), and a PeopleHub page. Remembered across generations.
- **A living world.** Economy cycles (boom, recession, inflation) that move prices, jobs and housing. Era events by year. Policy changes (tax law, minimum wage, laws on crime). City personalities: cost of living, crime rate, job mix, climate. Pandemics, disasters, news.
- **Consequences travel.** An action leaves a trace that other systems notice later, via the existing ripples idea, generalised and tied to the Director.

## 5. Gameplay systems (each rebuilt on the new architecture)

| Domain | What changes |
| --- | --- |
| Money | Ledger-driven budget, credit score that actually gates things, real taxes with audit risk, market sim for investing, housing market, retirement that matters |
| Career | Skills and performance, office politics, industries, layoffs, unions, real ladders. Feeds new Corporate and Politics paths |
| Crime | Keep the v2.23 system, wire it to ledger, taxes, immigration, estate, people, status and the Director |
| Health and mind | One wellbeing model, conditions with real treatment paths, insurance tied to job and ledger, ageing that has teeth |
| Family and love | Family tree across generations, divorce with ledger-based settlement, kids with their own arcs, grief, caregiving |
| Education | Keep depth, connect to career gating, debt, networking and relationships |
| Home and places | Neighbourhoods, housing market, moving consequences, immigration status that interacts with work, crime and tax |
| Legacy and meta | Ambitions, achievements, memories and legacy merge into one **Life Story**: timeline, obituary, life score, ancestor hall, unlocks between lives |

### New paths (candidates, to be chosen together)
Politics, Corporate ladder to CEO, Stardom and fame (actor, athlete, musician, streamer), Military and veterans, Academic and science, Medicine, Law, Pets, Disasters and survival, Scenario/challenge lives.

## 6. Cross-system integration matrix (the original ask)

Every row is a concrete thing that must work by 3.0. This is the acceptance list.

| # | From | To | Behaviour |
| --- | --- | --- | --- |
| 1 | Crime | Taxes/Ledger | Dirty money has a source and is taxable if declared. Unexplained wealth triggers audits. |
| 2 | Crime | Immigration | A wanted player can try to flee abroad. Visas, deportation and extradition read criminal status. |
| 3 | Crime | Estate | Death leaves dirty assets, debts and enemies. Heirs may inherit the fallout. |
| 4 | Crime | People | Crew are Persons with memory and loyalty. They show up later in life. |
| 5 | Crime | Family | Partners, parents and kids react to crime and prison, with ledger and housing consequences. |
| 6 | Prison | Housing/Street | A long sentence loses the home through the ledger. Release into homelessness is a real path. |
| 7 | Prison/Reentry | Jobs/Credit | Record gates jobs, loans, housing and visas, with a clock and expungement. |
| 8 | Hardship | Crime | Debt and worry raise the odds of a crime offer. The Director times it. |
| 9 | Any death | Estate/Legacy | One death path for old age, fight, surrender, crime, accident. Always settles the estate. |
| 10 | Fame | Crime | Famous players have lower anonymity, higher scrutiny and different arrests. |
| 11 | Health | Work/Ledger | Illness and insurance change income, bills and promotions. |
| 12 | Addiction | Everything | Hits work, relationships, ledger and crime risk through status, not special cases. |
| 13 | Business/Empire | Laundering/Taxes | Fronts and holdings run through the real ledger. |
| 14 | Education | Career/Debt/People | Degree, loans, alumni contacts and gaps all feed each other. |
| 15 | World events | Everything | Recession hits jobs, rent and savings. Policy changes taxes. Eras change tech and options. |
| 16 | Family events | Status | Wedding, family and senior events check jail, reentry, wanted and estranged status. |
| 17 | Ambitions | All systems | Ambitions are generated from the player's real situation and judged from the ledger and status. |
| 18 | Legacy | Everything | Ancestors' crimes, wealth, scandals and traits pass down in a family record. |
| 19 | Memory | All logs | Every system writes structured moments. Memories no longer depend on text regex. |
| 20 | Director | All decisions | One pacing authority. No more stacked or empty years. |

## 7. Look, feel and motion

- **Design system first.** Tokens for colour, type, spacing, radius, shadow, motion. One component kit. No screen styles itself.
- **New navigation.** One pattern: bottom tabs for the main areas (Life, Money, People, Do, Me) with drill-down screens that all look the same. The old CrimeTab-style screens are rebuilt.
- **A real home screen.** A life dashboard: current situation at a glance, the thing that needs attention, quick actions, a timeline of the year.
- **Animation.** Screen transitions, number counters, meter fills, card flips for events, a satisfying age-up moment, birthday and death sequences, confetti and consequence effects. Respect reduced-motion.
- **Avatar and scenes.** A layered avatar that visibly ages and changes with outfit, health, wealth and job. Scene illustrations for major beats (home, work, prison, hospital, wedding).
- **Sound (optional).** Small UI sounds and a few music loops, muted by default, behind a setting.
- **Polish.** Onboarding, tutorial hints, settings (text size, colour-blind safe palette, reduced motion), in-game changelog, better empty states.
- **Art direction is a decision.** See open questions.

## 8. Delivery plan

Rules for every batch: work on an overhaul branch, run `verify`, do a browser pass, publish to the **beta artifact**, update this file and the changelog, then check in with the user before the next phase.

| Phase | Name | Contents | Done when |
| --- | --- | --- | --- |
| 0 | Prep | Decisions locked, overhaul branch and beta artifact created, baseline sims frozen, golden seeds recorded, this plan signed off | Baseline numbers saved, plan approved |
| 1 | Foundation | Status layer, ledger, tick pipeline, Director, seeded RNG, save v2 with migration, unified death path, verify tool | Game plays identically to 2.23 from the outside; all old sims pass on the new core; the death bug is gone |
| 2 | New shell | Design system, navigation, home dashboard, shared components, settings, onboarding. Every existing screen ported to the kit | No old-style screen left; same features, new look |
| 3 | Life and motion | Avatar, scenes, animations, age-up and death sequences, optional sound | Game feels alive; reduced-motion respected |
| 4 | System rebuilds | Domain by domain, in this order: Money and Home, Crime wiring, People and Family, Career and Education, Health and Mind, World simulation | Integration matrix rows pass in sims, one domain at a time |
| 5 | New paths | The chosen new paths (see section 5), one per batch | Each path playable start to finish |
| 6 | Life Story | Unified timeline, obituary, life score, ancestor hall, unlocks between lives, challenge lives | A finished life ends with a satisfying summary and a reason to start another |
| 7 | Content pass | Port and rewrite the event library onto the content engine, fill gaps, make writing consistent | Every event has a requirement, a tag and a consequence |
| 8 | Balance and release | Economy balance, difficulty, performance, full sim sweeps, final browser pass, version bump, publish to the main artifact | 3.0 ships |

Phases 1 and 2 are the riskiest, so they get the most care. Phase 4 is the biggest, so it is split into one batch per domain.

## 9. Risks and safeguards

| Risk | Safeguard |
| --- | --- |
| Breaking the game for weeks | Overhaul branch, separate beta artifact, main and the live artifact stay playable until 3.0 |
| Losing old saves | Save v2 migrations, tested against saved 2.x lives; export code as a backup |
| Scope creep | Every idea goes through this file and a phase; nothing is added silently |
| Silent regressions | `verify` tool, golden seeds, invariants, plus the existing sim suite kept alive |
| Losing context between sessions | This file plus ROADMAP.md; update at the end of each batch |
| Web bundle getting huge | Watch bundle size each phase; the artifact limit is 16 MB, and a school Chromebook is slow |
| Can't test the real published artifact | Playwright against the local web build before every publish |

## 10. Decisions

**Locked (user, 2026-12-10):**
- Version: 3.0 (pending an objection).
- Work happens on the `overhaul` branch. A separate **beta artifact** is the playtest channel: https://claude.ai/artifact/337LyvTCMkD3iLQBcXE53B. The live 2.x artifact (https://claude.ai/artifact/BLDd3fZpDaNsdCFZsgDumv) stays untouched until 3.0 is ready.
- Old saves **migrate**; they are never wiped.
- Art direction: "just better". Current avatar/customization reads as low quality and overlaps. Section 11 is the proposed direction.
- Planning is open: any feature or change that makes the game better gets added to this plan rather than refused.

**Still open:** which new paths (section 5), sound yes/no, phone-first layout or web only, anything in 2.x that is off limits.

## 11. Redesign specifics (proposed)

What the current build gets wrong, seen in screenshots of 2.23:
- The avatar is a head-and-shoulders bust in a circle. In the Life scene the bust is planted in the grass like it is standing in a hole, cut off at the chest, with a shadow ellipse over it.
- **Build and Height** exist as options but cannot change a bust, so they do nothing visible.
- Customization is a long scrolling list of text chips. Hair styles are names, not pictures. The live preview scrolls off screen while you choose. Glasses sit on top of the eyes.
- Scene details overlap or clip (fence posts, the sun cut at the screen edge).

Proposed direction:
1. **Full-body layered avatar** drawn as proper vector parts (head, hair front/back, torso, arms, legs, shoes, accessories) on a fixed skeleton, so everything lines up and ages, changes build and height visibly. Consistent line weight, soft shading, same style as the scenes.
2. **Customizer rebuild:** the preview is pinned at the top and never scrolls away. Category tabs (Face, Hair, Body, Clothes, Extras). Visual thumbnail grids, not text chips. Instant preview, undo, randomise per category, save looks. Outfits and cosmetics unlock through the game (job, wealth, fame).
3. **Scenes:** characters stand on a ground line with proper contact shadows. Every scene is composed on a grid with safe zones so props can't collide with the character or the screen edge.
4. **Overlap prevention is tested, not hoped for:** the `verify` tool takes screenshots of key screens at several phone and desktop sizes and fails on clipped or overlapping elements.
5. **UI language:** a 4/8 spacing grid, one icon set (no mixed emoji and icon fonts), three elevation levels, a bigger type scale, solid layered surfaces instead of stacking glass cards, dark and light themes, and a palette that shifts with life stage.
6. **Motion:** shared spring transitions, number counters, meter fills, card flips for events, a proper age-up moment, birthday and death sequences. Reduced-motion respected.


## 12. Progress log

### Phase 0 and Phase 1 (foundation): done, on the `overhaul` branch, in the beta artifact as 3.0.0-alpha.1
- Seeded RNG (`engine/rng.ts`): every gameplay roll and in-game timestamp is replayable from a seed. 600+ `Math.random` calls moved.
- `scripts/golden.mjs`: 40 fixed-seed lives (a third criminal) fingerprinted; the refactors in 1a and the pipeline half of 1b were proven identical before the Director deliberately changed play and the goldens were re-recorded.
- Life Status layer (`engine/status.ts`): 16 statuses, tiers, and `needs`/`blockedBy` on events (romance, teen romance and community events blocked while wanted).
- Ledger (`engine/ledger.ts`): single `totalNetWorth`, `balanceSheet` with clean vs dirty cash. Read model only; routing every transaction through it is Phase 4.
- One death path (`engine/death.ts`): fights and the surrender choice now settle the estate. This fixed a real bug.
- Year pipeline (`engine/pipeline.ts`, 7 phases, ~55 named steps) and Director (`engine/director.ts`, `engine/decisionQueue.ts`: urgent / normal / soft priority, two soft decisions answered a year, a shelf life for stale offers).
- Save v2 (`engine/saveSchema.ts`): versioned envelope, numbered migrations, rolling backup, the original v1 key kept read-only as a fallback, `BB2` share codes (`BB1` still load).
- Tooling: `npm run verify` (types, golden, saves, invariants, 12 sims, ripples, creator events) and `scripts/test-invariants.mjs` (ledger agrees with net worth, every death has an estate, pacing holds, pipeline order).

Honest limits of Phase 1: the Ledger is a read model, the Director paces decisions but does not yet weigh story arcs, and only three event groups use Life Status. Those deepen in Phase 4 and Phase 7.

Beta note: the beta artifact has its own storage. To bring a life over from the live game, use Settings > Copy my save there and paste it into the beta.

### Phase 2 (new shell and look): done, in the beta artifact as 3.0.0-alpha.2
- Avatar engine (`avatar/figure.ts`): a full-body SVG person in head-unit coordinates. Four views (body, fit, bust, head); "body" uses one fixed frame so a baby is small and a tall adult is tall. Hair is layered behind the body. Clothes come from life (job, school, college, jail, fame) before everyday outfit.
- Design system: derived tokens (`cardHi`, `hairline`, `glass`, `glassStrong`, `dock`, `glow`), bigger radii, soft shadows; Card, Button, Chip, Section, MenuRow, ModalBase, StatStrip and the notice/event modals restyled; `AppBackdrop` gives each life stage its own ambient glow.
- Shell: transparent header, glass stat strip, floating dock, raised Age Up orb with an age-progress ring. Same five tabs on purpose (IA change is a later decision).
- Creator (`components/Customizer.tsx`): pinned preview, age chips, Face/Hair/Body/Clothes/Extras tabs of picture tiles that each render the user's own character. Used on the start screen and in-game (Profile, Edit look; `setAppearance` in the store, cosmetic only).
- Saves: every new Appearance field is optional with defaults, so old saves load unchanged. `npm run verify`: 18/18.

### Phase 2b (the defined look): done, in the beta artifact as 3.0.0-alpha.3
- Replaced the glass look with the blended "Better Bit look" (guide artifact): night ground, one amber lamp, cream paper slips (`components/Slip.tsx`) for anything read / chosen / pressed, hairline Outfit numerals, Young Serif only for the narrator. Two themes, Night and Day (day is designed, not inverted); old saved themes map across (`light` becomes `day`).
- The tell: giant thin age numeral over a lit dusk scene, paper slips, and a cream outline plus warm rim light on people only (`outlineFilter()` in `components/Avatar.tsx`, ink outline by day).
- Event popups are polaroid memory cards (`SceneBanner`); the hovered/pressed choice becomes a raised paper slip. Notices, the death screen (quiet, one slip action), Money (thin net-worth numeral, amber sparkline, dotted-leader rows), the Age Up wax seal and the dock were rebuilt.
- Quiet mode (web): prison and bankruptcy-year drain saturation from the whole app. Death screen is a single page.
- Still on the old surface styling inside deeper menus (they pick up the new tokens but weren't individually redesigned): Activities, most hub-local cards, Customizer chrome. A menu sweep belongs to Phase 7.
- Saves untouched; `npm run verify`: 18/18.

### Phase 2c (menu sweep): done, in the beta artifact as 3.0.0-alpha.4
- Screenshot-swept 40+ menus in night and day (`scratchpad/_sweep.mjs` style: push each MenuId through `window.__nav`). Fixed what was off-palette: `SegmentedControl` active state is a paper slip, Crime cards lose the coloured left border and brown button (ember outline), `fonts.extraBold` removed from menus/tabs/modals (semiBold), Profile/Edit-look stage glow is amber.
- Remaining: deeper per-menu layouts still use the generic Card/MenuRow; any menu that needs its own composition (Activities, Social, Empire) is a Phase 7 content/design pass.

### Phase 3 (life and motion), part 1: in the beta artifact as 3.0.0-alpha.5
- Number and card motion: stat numerals and net worth use `CountUp` (now honours Reduce motion); `Drop` (a slip landing with a hint of tilt) for the new year's diary; polaroid settles in (`SceneBanner`).
- Age-up sequence: existing odometer age + new `Ripple` on the seal, a light dip in `LifeScene` when the age changes, diary lines cascade.
- Death sequence: `GameOverScreen` is paced with `Reveal` (black cover, name, years counting up, scene, line, facts, actions); tap skips; Reduce motion shows it all at once.
- Not done (part 2, deliberately): avatar idle/reaction poses and any walking. That needs pose variants in `avatar/figure.ts`.
- `npm run verify`: 18/18.

### Phase 2d (People redesign): done, in the beta artifact as 3.0.0-alpha.6
- `PersonPage` is one scroll, no tabs: full-body `PersonAvatar view="body"` on an amber-lit stage, Young Serif name, stage stamp, big thin bond numeral, narrator blurb, one raised Messages slip, then On their mind (a paper slip), About (dotted leaders), Do together (`PersonActions`), and Between you (diary spine, latest 6 with Show all).
- `PeopleHub`: count numeral + 3-column circle grid, nudges and this-year as dot rows; group lists (`PeopleTab`) are hairline rows with bond bar and numeral.
- `PersonAvatar` gained a `view` prop. `npm run verify`: 18/18.

## Depth (alpha.7): the real overhaul begins

The user's call after alpha.6: the look was never the problem; "EVERYTHING needs to be rebuilt from the ground out with everyone being so deep it's like a game in itself and all interconnected, some stuff required every life and some stuff you'd just want to do anyway." The plan is `DEPTH.md`. Slice 1 (people) is in: `engine/persona.ts`, `engine/arcs.ts`, `data/arcs/index.ts`, six anchors + two pursuits, ripples into job odds and funerals, `scripts/sim-arcs.mjs` in `npm run verify`, persona + stories on the person page. Golden lives re-recorded (arcs add decisions and RNG draws to every life, so every seed changed on purpose).
