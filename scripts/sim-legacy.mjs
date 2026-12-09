// Legacy (v2.22). node --import ./scripts/register-ts.mjs scripts/sim-legacy.mjs 100
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { settleEstate } from "./../src/engine/estate.ts";
import { heirsOf, continueFamilyLine, lineOf, tickLegacy, legacyNote, ordinal } from "./../src/engine/legacy.ts";

const N = Number(process.argv[2] ?? 100);
let fails = 0;
const ok = (cond, msg) => { if (!cond) { console.log("FAIL:", msg); fails++; } };
const chk = (o, path, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(path); else if (o && typeof o === "object") for (const k of Object.keys(o)) chk(o[k], path + "." + k, out); };
const world = createInitialWorldState();

const elder = (money, kids = 2) => {
  const c = createCharacter("Mara", "Okoro", "female", "us", undefined, { birthCity: "us-austin" });
  c.age = 84; c.alive = false; c.causeOfDeath = "Old age"; c.yearLog = []; c.fullLog = []; c.money = money;
  c.job = { title: "Surgeon", kind: "career", salary: 1, years: 1 };
  for (let i = 0; i < kids; i++) c.relationships.push(newPerson(c, { type: "child", age: 50 - i * 4, lastName: "Okoro", id: "kid" + i, level: 80 - i * 10 }));
  return c;
};

ok(ordinal(2) === "2nd" && ordinal(3) === "3rd" && ordinal(4) === "4th" && ordinal(11) === "11th" && ordinal(22) === "22nd", "ordinals");

// no children, no heirs
{
  const c = elder(50000, 0); settleEstate(c, 50000);
  ok(heirsOf(c).length === 0, "no kids means no heirs");
  ok(continueFamilyLine(c, "nope") === null, "unknown heir returns null");
}
// a rich estate makes a rich child
{
  const c = elder(3_000_000); settleEstate(c, 3_000_000);
  const hs = heirsOf(c);
  ok(hs.length === 2, "two heirs");
  ok(hs[0].inherited > 800_000 && !hs[0].pending, "heir inheritance read from the estate: " + hs[0].inherited);
  let rich = 0;
  for (let i = 0; i < 40; i++) { const n = continueFamilyLine(c, hs[0].rel.id); if (["comfortable", "wealthy"].includes(n.background.wealthClass)) rich++; }
  ok(rich === 40, "a million-dollar inheritance lifts the family at least to comfortable: " + rich + "/40");
  const n = continueFamilyLine(c, hs[0].rel.id);
  ok(n.age === 0 && n.alive, "new life starts at birth");
  ok(n.lastName === "Okoro", "surname carries: " + n.lastName);
  ok(n.legacy.generation === 2, "generation 2");
  ok(n.legacy.ancestors[0].name === "Mara Okoro" && n.legacy.ancestors[0].net > 2_000_000, "ancestor recorded with net worth");
  ok(n.legacy.trust === Math.round(hs[0].inherited * 0.4), "trust is 40% of the inheritance");
  const par = n.relationships.find((r) => r.name === hs[0].rel.name);
  ok(!!par && (par.type === "mother" || par.type === "father"), "the heir became the parent");
  ok(n.relationships.length >= 2, "has two parents");
  ok(n.birthCity === c.birthCity, "same birth city");
  ok(/Okoro family/.test(n.fullLog[0].text) && (n.memories ?? []).some((m) => m.kind === "legacy_born"), "birth is written down");
  ok(!!legacyNote(n), "has a legacy note");
  const bad = []; chk(n, "n", bad); ok(bad.length === 0, "finite " + bad.join());
}
// a poor estate makes a lean childhood
{
  const c = elder(0); settleEstate(c, 0);
  const h = heirsOf(c)[0]; h.rel.wealth = 10;
  const n = continueFamilyLine(c, h.rel.id);
  ok(n.legacy.trust === 0 && n.legacy.inherited === 0, "no inheritance, no trust");
  ok(["struggling", "working"].includes(n.background.wealthClass), "a poor heir stays poor: " + n.background.wealthClass);
}
// the line keeps growing and is capped at six
{
  let c = elder(500_000); settleEstate(c, 500_000);
  for (let g = 2; g <= 9; g++) {
    const h = heirsOf(c)[0];
    const n = continueFamilyLine(c, h.rel.id);
    ok(n.legacy.generation === g, "generation " + g);
    n.age = 80; n.alive = false; n.causeOfDeath = "Old age"; n.yearLog = [];
    n.relationships.push(newPerson(n, { type: "child", age: 50, lastName: n.lastName, id: "k" + g }));
    settleEstate(n, 400_000); c = n;
  }
  ok(c.legacy.ancestors.length === 6 && lineOf(c).length === 6, "line is capped at six");
}
// the trust pays at 18 and the name decision fires once
{
  const c = elder(2_000_000); settleEstate(c, 2_000_000);
  const n = continueFamilyLine(c, heirsOf(c)[0].rel.id);
  const trust = n.legacy.trust; n.age = 17; const m0 = n.money; n.yearLog = [];
  tickLegacy(n, world);
  ok(n.money === m0 && !n.legacy.trustPaid, "trust waits for 18");
  ok(n.legacy.asked && (n.decisions ?? []).some((d) => d.kind === "lgName"), "name decision queued at 17+");
  n.age = 18; tickLegacy(n, world);
  ok(n.money === m0 + trust && n.legacy.trustPaid, "trust pays at 18");
  tickLegacy(n, world); ok(n.money === m0 + trust, "trust pays once");
  ok((n.decisions ?? []).filter((d) => d.kind === "lgName").length === 1, "decision queued once");
  const ev = nextDecisionEvent(n, world);
  ok(!!ev && ev.choices.length === 3, "rich name decision has three choices: " + ev?.choices.length);
  const before = n.givingTotal ?? 0;
  ev.choices[2].effect(n, world);
  ok((n.givingTotal ?? 0) > before && n.legacy.trust < trust, "giving half the trust counts as giving");
  ok((n.decisions ?? []).length === 0, "decision finished");
}
{
  const c = elder(0); settleEstate(c, 0);
  const n = continueFamilyLine(c, heirsOf(c)[0].rel.id);
  n.age = 18; tickLegacy(n, world);
  const ev = nextDecisionEvent(n, world);
  ok(!!ev && ev.choices.length === 2, "a modest family gets two choices");
  ev.choices[1].effect(n, world); ok(n.legacy.choice === "own", "choice recorded");
}

// whole lives: live a generation to the end, continue, and live that one too
let continued = 0, errors = 0;
for (let i = 0; i < N; i++) {
  try {
    let c = createCharacter("Gen", "One", i % 2 ? "male" : "female", "us", undefined, { birthCity: "us-austin" });
    for (let gen = 0; gen < 2; gen++) {
      for (let g = 0; g < 120 && c.alive; g++) {
        const r = ageUp(c, world);
        if (!c.alive) break;
        let ev = r.pendingEvent ?? nextDecisionEvent(c, world), guard = 0;
        while (ev && guard++ < 20) {
          const opts = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((o) => !o.ch.disabled);
          if (!opts.length) break;
          ev = resolveEvent(c, world, ev, opts[Math.floor(Math.random() * opts.length)].idx);
        }
        c.notices = [];
        if (c.age === 30 && !c.relationships.some((x) => x.type === "child")) c.relationships.push(newPerson(c, { type: "child", age: 2, lastName: c.lastName, id: "kid" + gen, level: 70 }));
        if (c.age === 24 && !c.job) c.job = { title: "Clerk", salary: 30000 + (i % 6) * 12000, kind: "fulltime", years: 0, company: { name: "Acme" }, perf: 60 };
      }
      const bad = []; chk(c, "c", bad); ok(bad.length === 0, "finite " + bad.slice(0, 3).join());
      const hs = heirsOf(c);
      if (!hs.length) break;
      const next = continueFamilyLine(c, hs[0].rel.id);
      ok(!!next && next.legacy.generation === gen + 2, "continued");
      c = next; continued++;
    }
  } catch (e) { errors++; if (errors < 3) console.log("ERR", e.stack?.split("\n").slice(0, 4).join("\n")); }
}
ok(errors === 0, "no exceptions in whole lives: " + errors);
console.log(`lives continued: ${continued}/${N * 1}`);
console.log(fails === 0 ? "ALL CLEAN" : `${fails} FAILURES`);
process.exit(fails ? 1 : 0);
