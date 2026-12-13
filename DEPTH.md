# DEPTH: rebuilding the game so everything matters

The look is done. The problem the look can't fix is that most of the game is *thin*: a person is a
name, a job, a health number and two trait words; a year is a pile of unrelated popups; an
interaction nudges a number and leaves nothing behind. This is the plan to fix that from the ground
up, system by system, while keeping every old save loading and `npm run verify` green.

## Principles

1. **Two kinds of content.** *Anchors* are required every life: the best friend, the talk with a
   parent, leaving home, the real conversation with a partner, the parent who tells you something,
   the reckoning at the end. They have an age window and the Director makes sure they happen.
   *Pursuits* are things a deep life tends to collect (a falling-out, a favour, a business, a vice,
   a feud) that start because of who the people are and what has already happened.
2. **A thread, not a popup.** Anything important is an *arc*: it starts, goes quiet, comes back two
   years later with a different question, and ends one way or another. Every beat is written into
   both people's memory as a *Moment*, so the person page reads like a relationship.
3. **People are people.** Everyone has a *Persona* (what they value, how they fight, what they want,
   what they're afraid of, where they come from, one secret). Every system that makes someone react
   asks the persona, not a dice roll.
4. **Everything touches everything.** A system doesn't get to be an island. Each arc outcome must
   change at least one other system (a friend's word helps your next interview, a grudge shows up
   at a funeral, a parent's last words come back, a debt becomes a memory becomes a conversation).
5. **Nothing is decorative.** If it's on a page, the engine reads it.

## The pieces

| Piece | What it is | Where |
|---|---|---|
| Persona | Deterministic per-person character, derived from id + traits + role. No save field. | `engine/persona.ts` |
| Moments | Typed shared events written to both histories and to your own timeline. | `engine/arcs.ts` `moment()` |
| Arcs | Multi-stage stories with choices, timers, persona-aware text and outcomes. | `engine/arcs.ts`, content in `data/arcs/` |
| Anchors | Arcs with an age window the Director guarantees. | `ArcDef.anchor` |
| Ripples | An outcome that reaches another system (`wordFor` -> job odds, last words -> funeral, ledger, memory). | arc `apply` hooks, `jobs.preparedness`, `decisions.funeral` |
| Sims | Every stage x every choice x 8 personas, plus whole lives that count which anchors landed. | `scripts/sim-arcs.mjs` |

## Status

**Slice 1 (3.0.0-alpha.7): people.** Persona, arcs engine, six anchors (The Best Friend, The Talk,
Leaving Home, The Real Conversation, Something Unsaid, The Reckoning), two pursuits (The Falling-Out,
The Favour), persona + stories on the person page, two real ripples (a favour's payoff raises job
odds; a parent's last words are read at their funeral).

**Slice 2 (3.0.0-alpha.9): interactions.** Situation tags (`engine/situation.ts`), response styles that
land differently on different people (`engine/styles.ts`), what you know about a person
(`engine/knowing.ts`), 32 tailored scenes (`data/conversations/tailored.ts`), four new actions and a
context-aware Spend Time (`engine/deeds.ts`), the person page showing only what you've learned,
`scripts/sim-talk.mjs` in verify. Events that claimed a friend but made none now create one.

**Slice 2b (3.0.0-alpha.11): do right by them.** Advice by topic and by who is giving it, favours
you do and ask (a loan creates a real debt), outings scored against who they are with a place that
is really theirs once you know them, gifts that weigh temper, values and circumstance
(`engine/helping.ts`, `engine/venues.ts`, `engine/gifts.ts`).

**Slice 3a (3.0.0-alpha.12): love and family.** Whether someone wants kids is part of who they are
(`engine/family.ts` `kidsStance`), you find out in The Question of Kids (an anchor) and the answer
becomes a plan (`Character.familyPlan`: trying / later / adopt / never) that the year tick lives out.
Trying for a baby is a real yearly roll; two years without one starts Trying (a specialist, IVF,
adoption or stopping); adoption is now a real road (an adopted child joins the family); the first
year as parents is an arc. Moving In and Meeting Their People are arcs too. Person page shows
their stance on kids and your plan. `scripts/sim-family.mjs` is in verify.

**Slice 3b (3.0.0-alpha.13): dating.** Meeting someone, courting them, becoming a couple and the question are stories now. `engine/dating.ts` holds courtship (`stage`, `dates`, `spark`, flags noticed), compatibility (kids, ambition, money, how they like to live), the three-beat date scene, the meeting sources (app prospect, friend set-up, blind date, someone catches your eye) and the yearly cooling. Adults ask out into a courtship; teens keep the old flow. `Ask to Be Exclusive` is gated on dates and spark. Arcs: `whatAreWe` (courting, 3+ dates) and `proposal` (partner, a few years in; quiet, public or test the water; "not yet" leads to a second ask). The old instant-partner events (`met-someone`, `blind-date`, `engagement`) and the dating-app one-click partner are gone. `sim-dating` is in verify. Next: siblings, grandparents, in-laws and the teen years.

**Slice 3c (3.0.0-alpha.14 to .16): the wedding, their family, proposing, and making a move.** Weddings are an eager arc (`wedding`, starts the year after the yes) chaining guests, the day, vows and honeymoon (`engine/wedding.ts`); the partner carries `inlaws` (names + regard) feeding `inlawApproval`, `holidays`, `inlawNeed`. Proposing is a player action (`engine/proposal.ts`): ring shop, then how you ask, with ring fit read off persona; refusals are remembered. Intimacy outside a couple (`engine/casual.ts`, `engine/attraction.ts`): `makeMove` on friends, coworkers and courting people, chance from a first attractiveness model (looks, smarts, money, health, fame weighted by what they value, plus chemistry); the night with a protection choice, a morning-after story, and a non-couple pregnancy system (tell them or not, their reaction, what you become, a lasting `coParenting` arrangement and a secret that can surface). The attractiveness model is deliberately a first version: expand it (their type, style, grooming, hidden chemistry cues and a way to read it) in a later slice. Next: marriage health, cheating and trust, divorce.

**Slice 3d (3.0.0-alpha.17): affairs and young parents.** `engine/affair.ts`: `makeMove` is allowed while partnered (still adults only, both sides) and now reaches bosses (`Relationship.boss`, set on the first coworker of a workplace) and college professors; `takenResistance` makes loyal/faithful/honest people refuse someone who's taken. A night while partnered marks the other person with `affair` (a secret), the morning after offers tell/end/continue, `affairTick` makes secrets surface (urgent `afCaught` decision, odds rise with ongoing/baby/shared workplace) and `afPressure` has the other person demand a choice. Partner reaction (`forgiveScore`: persona + how it came out + what you say) → forgive / probation (`trust`) / `endPartnership` (money split, co-parenting). Fallout for boss (rapport, perf, sometimes fired), professor (inquiry, marks), friends. A partner can stray (`afFound`: confront / leave / pretend). `engine/youngParent.ts`: parenthood at 18-24 gets the family's reaction (`ypFamily`, persona-based, move home / accept help / alone), the first-year crossroads (`ypCrossroads`: school, college or work), a yearly squeeze (childcare cost, stress, grade/work penalties softened by support) and other people's comments (`ypJudge`); 6% of lives are born to parents of 18-23 (`young-parents` flag, less money, two small events). All intimacy remains 18+ for both parties; teen romance stops at a first kiss. Marriage health and drift are still to do.

**Dating is the next piece of this**, kept separate: how you meet, compatibility, the early
dates, exclusivity, the proposal as a thread (right now "Met someone" makes a partner in one click).

## Next slices (in this order)

3. **Family (rest).** Siblings, grandparents, in-laws, raising a child as arcs (the toddler years, the
   teenager who stops talking, the child who leaves, a grandchild).
4. **School.** A year of school as a thread: a teacher who notices, a rival, a subject you're good
   at, a group you fall into; ties into who your friends become.
5. **Work.** A career as arcs: the mentor, the bad boss, the promotion fight, the burnout, the
   thing you could have been; coworkers as full people.
6. **Money & home.** Debt, a house, a business as stories, each wired into people (a loan from a
   friend, a parent who co-signs, a partner who disagrees).
7. **Body & mind.** Health as arcs (diagnosis, recovery, an addiction and who notices).
8. **The wider world.** Places you live, crime, fame: the same treatment.
9. **Director.** Weigh arcs against random events so a year feels authored: tension, release,
   a quiet year earned by a loud one.
10. **The ending.** The reckoning pulls from everything that happened.

**Slice 3e (3.0.0-alpha.19): the affair as a system.** `Relationship.affair` gained `ongoing/heat/risk/cover/paused/promised/loved`. `engine/affairLife.ts` adds the Secret action category (`meetSecret`, `sneakDate`, `textThem`, `coverTracks`, `affairTalk`, `endAffair`; `affairLock` is "n/a" unless `activeAffair`), venues with their own heat/risk, close calls (`afClose`), the partner asking (`afAsk`), and an ending that can be exposed by the other person (`afCaught` with `by:"them"`). `makeMove` is "n/a" while an affair is active. `affairTick` decays heat/risk, lets a paused affair fade, and queues pressure by how the other person feels. PersonPage shows THE AFFAIR. Script: `sim-affair-life.mjs`.

**Slice 3f (3.0.0-alpha.20): partnership health.** `Relationship.union` (`engine/union.ts`): hidden `close`/`spark`/`strain`, named `issues` (aired or not), `promises` checked a year later, `sep` (separation), counselling `tried/helped`, `rebuilding`, `vows`, `mid`, `low`, `qAge` (one partnership decision a year). `strainOf` is recomputed yearly from real state (hours, money, kids, illness, addiction, crime/secrets/affair, in-laws, kids-stance mismatch, moves, cramped home, jail), scaled by persona values and temper. `togetherBump` is what every partner action does to close/spark (fades with repeats, boosted by what they like). `engine/unionLife.ts`: fixes per issue, decisions (`unTalk/unFight/unRut/unMile/unCrisis/unMid/unApart/unApartEnd`), actions (`stateOfUs/getaway/askSpace/comeHome/renewVows`), `counsellingEvent`. All endings route through `endPartnership` -> `divorceFallout`; dead marriages end on paper; `restless()` feeds the stray/temptation rolls. Script: `sim-union.mjs`.

**Slice 3g (3.0.0-alpha.21): the career as a living system.** `Job.wp` (`Workplace`: boss/mentor/rival links, `sat` + `why`, real `hrs`, `flex`, `contest`, `beats`, `rumour`, `protect`) and `Character.work` (`WorkLife`: industry `rep` that follows you between employers, `burn`, `wins`, `leave`). `engine/workplace.ts` (leaf): boss styles from persona (`styleOf`), `ensureWorkplace`, `weeklyHours` (contract + rung + grind/crunch + commute, minus flex), `satFactors`/`tickWorkplace` (satisfaction, burnout model, layoff rumours), and what perks actually do (`matchEligible`, `employerCover`, `overtimePay`, `courseDiscount`, `leaveFactor`). `engine/workLife.ts`: `wkPromo` (promotion as a deal, relocation variant, rival contests), `wkOffer`, `wkRestless`, `wkBurnout`, `wkWarning`, `wkLeave`, `takeTimeOff`, `flexEvent`, `partnerReacts`. `engine/workPeople.ts`: `wkBoss` (six style scenes), `wkMentor`, `wkRival`, `wkClash`, `wkReorg`, `wkReview` and the `workBeats` pipeline step (at most one story a year, boss scenes at least four years apart). Adults only: teen part-time jobs have no workplace. Script: `sim-career.mjs`.

**Slice 3h (3.0.0-alpha.22): friends and the circle.** `Relationship.pal` (`Pal`: origin `how`, their `life` (mate/kids/away/struggle), `stood`, `godchild`, `staying`, `beats`) and `Character.circle` (`Social`: `best`, `lonely` run, `met` per group, `host/made/offered/askedLonely`). `engine/friends.ts`: `roleOfFriend` from persona, `ensurePal` (starting life read off the person's id so drawing the UI never consumes the dice), `isPal/isSolid/solid/pals`, `groupsOf` (friends by where you met; three make a group), `freeTime` (hours, kids, college, stress), `standingOf`, `tickFriends` (their lives move; neglect costs extra when you have no time/they live away/life stages differ; best friend named and mourned; loneliness as a run of years with stress/happiness/health effects, softened for introverts; a circle of 3+ buffers stress and grows `network`). `engine/friendLife.ts`: decisions `frWedding/frBaby/frDivorce/frJobLoss/frCrisis/frMove` (their life), `frFlake/frEnvy/frSide/frWarn/frCover` (the friendship), `frReunion/frSplit` (the group), `frLonely/frReconnect/frLifeline` (when it's thin or you're down), actions `hostGathering` and `makeFriends`, and the `friendYear` pipeline step (one scene a year; a life event outranks the rest). UI: `CircleMenu` (People hub row), a role/life block on friend person pages. Adults only: nothing here runs under 18. Script: `sim-friends.mjs`.

**Slice 3i (3.0.0-alpha.23): balance pass.** New `scripts/sim-balance.mjs [N]` plays whole lives from birth (four regions, auto job-picking, a third of lives partnered at 24, married at 27, kids at 29/32, a mixed choice policy) and reports pacing (one popup per age-up, shares by source, quiet years), happiness/health/stress by age band, lifespan and causes, employment, partnered %, divorces, cash, close friends by age, and decision-queue waits. It is a standalone report (several minutes at 240 lives), not part of `verify`. Findings and tunings: adult random-event share fell from ~74% to ~55% as scripted systems took over, which reads as richer rather than emptier; neglect-only marriages ended almost every time, so `unionTick` now eases drift (`dc -= 0.6` after 3 years, `-2.2` with no contact) and a partnership of 6+ years settles at a closeness floor of 36 unless there is an affair or strain ≥ 55; `tickFriends` lets close friends of 4+ years hold their level half the time. A passive player now keeps ~67% of marriages (attentive ~83%), and close friends sit at ~1.5 at 30 with ~25% lonely adult years.

**Slice 3j (3.0.0-alpha.24): save slots and cloud saves.** Saving is now several lives side by side instead of one live save plus copy/paste. `state/saveManager.ts` owns it: a slot index (`@better-bit/slots/index`) plus `slots/<id>` and `slots/<id>/bk` (rolling backup, one per birthday); the game store's `persist()` just calls `writeActive`, which makes the slot on the first write. Switching life is `openLife`, `restart()` parks the life instead of deleting it, and a pasted code becomes a new slot. The older single-life save is brought across once on first load. Cloud: when the page runs as a claude.ai artifact (`window.claude`, declared as `db` + `user`), each slot is mirrored to the viewer's private store (`data/users/<id>/slot-<id>` plus `-p<n>` pieces; `engine/cloud.ts`), gzip + base64 and cut into 90k-character pieces so a long life fits the 256 KiB document cap (`engine/saveCodec.ts`). Reconciling is a three-way comparison against the last version both sides agreed on (`planSync` in `engine/slots.ts`, pure and tested): one side moved copies across; both moved is a conflict, nothing is overwritten and the player picks, with the loser kept as that slot's backup; deletes leave a marker so a device that still has the life doesn't bring it back. Every cloud write first checks the cloud hasn't moved since this device last agreed (found by the two-device browser test: without it, two devices' autosaves silently overwrote each other). Pushes wait for the first sync so a stale device never overwrites a newer cloud copy. Outside claude.ai everything works on this device alone. Tests: `test-slots.mjs` (plan, codec incl. a save larger than one document, cloud layer against a fake store; in `verify`) and a Playwright pass with two devices sharing a pretend account (sync, hot swap, conflict, delete, reload, old-save migration).

**Slice 3k (3.0.0-alpha.25): kids and family as a living system.** `engine/kidLife.ts` makes a child a person with state on `Relationship.kid` (mood, seen, school, friends, edge toward trouble, a gift, who looks after them, the path chosen at 17, and for grown children home/rift/told/met) and the parent a `Character.parenting` ({warm, firm}, built from choices; steady/soft/strict/distant). Each year `tickChildren` moves a minor's seen/mood/school/friends from `attention(c)` (hours, a second adult, stress, how many are asking), `climate(c)` (strain, a gone parent, money, jail, a recent split) and the parenting kind, charges `kidCost` (age-banded base + daycare/nanny + a backed gift, scaled by region/inflation, 0.6x with a partner in the house) into `budget.upkeep`, and for grown children runs leave/back/meet/rift/sit. `kidYear` then offers at most one of ~23 age-staged scenes (`kd*`: strong ones bypass a queued decision, optional ones are in the SOFT set; cooldown beats on the relationship). Big days (`milestone`) read as present or missed. Scenes are non-sexual and age-appropriate: the teen crush stops at a first note, the mental-health scene has no method detail, the identity scene is respectful. `kids.ts` honours the chosen path at 18. UI: a child block on the person page, a Family menu (People > Your family), new actions talkKid/cheerKid/dayOut. Tests: `sim-kids.mjs` (in verify): being present measurably beats careless (mood ~90 vs ~50), no NaN/bad text, every scene seen, no cost spiral.

**Slice 3l (3.0.0-alpha.26): health and ageing as a living system.** `engine/ageing.ts` adds `Character.ageing` ({frailty 0-100, living own/help/family/care, with, tier, free, falls, screen, keys, poa, hid, wish, farewells}) and `PlayerCondition.stage` (1-3) / `early`. Each year (`ageing` step after `kidlife`): frailty moves toward a target from age, health, fitness and advanced illnesses (care lowers it); a new diagnosis is "caught early" if you had a check-up in the last three years and sometimes "found late" otherwise; long illnesses (dementia, COPD, heart/kidney disease, cancer, diabetes, arthritis, hypertension) progress on their own timetable, treatment/early/fitness slow them, a treated cancer can go into remission; dementia stage 2 ends work and (if hidden) costs money; staying on top of things and being looked after lift health. Medicines (16% of treatment cost a year) and care (home help, care home basic/good, a child's room) are charged into `budget.upkeep`, scaled by the region's healthcare model; if money runs out the retirement pot is drawn, then a willing child takes you in or the state's cheaper bed. `careState.ts` (hostedAway, livingCover) lets `location.ts` skip rent and living costs while in a care home or a child's house; `location.ts` now also carries `budget.upkeep` (kid, medicine, care and car costs were being dropped from the displayed budget). Scenes (`hl*`, one a year): `hlScreen`, `hlFall`, `hlDrive`, `hlMind`, `hlHelp` (options built from who is actually willing: a child with level >= 48, not estranged, rift < 3, i.e. what the parenting years made them), `hlLast` (home / fight / make it count), `hlFarewell` (peace with an estranged child, a day with someone, letters), `hlAlone`. The other direction: `Relationship.care` on a parent (need from age/health/conditions); `hlParent` offers move in / home help / care home (cost split with siblings who are willing, by persona) / visit more / leave it; a parent in care is treated and healthier, in the house costs stress and can strain a marriage. Mortality: `conditionMortality` softened (0.45 of the excess, cap 4) with stage factors; `ageingMortality` (frailty up, care and screening down). UI: Health menu "Growing older" card and condition stages; parent page care line. Tests: `sim-ageing.mjs` (in verify): no NaN/bad text, every main scene seen, careful beats careless on lifespan.

