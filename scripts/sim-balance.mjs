// Whole-life balance: how often the game stops you, what it asks, and where lives end up.
// node --import ./scripts/register-ts.mjs scripts/sim-balance.mjs 150
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { listingsFor, acceptJob, canApply } from "./../src/engine/jobs.ts";
let solid = () => []; try { ({ solid } = await import("./../src/engine/friends.ts")); } catch {}
import { netWorth } from "./../src/engine/assets.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 150);
const BANDS = [[0, 17, "0-17"], [18, 29, "18-29"], [30, 49, "30-49"], [50, 69, "50-69"], [70, 120, "70+"]];
const band = (a) => BANDS.find((b) => a >= b[0] && a <= b[1])[2];
const bucket = (id) => {
  const base = String(id ?? "").replace(/-[a-z0-9]{6,}$/, "");
  if (/^wk/.test(base)) return "work";
  if (/^fr/.test(base)) return "friends";
  if (/^un|^union/.test(base)) return "partnership";
  if (/^af/.test(base)) return "affair";
  if (/^yp/.test(base)) return "young-parent";
  if (/^ripple/.test(base)) return "ripple";
  if (/^p[A-Z]|^pv|^pgoal|^pg/.test(base)) return "people-initiative";
  if (/^arc|^ar[A-Z]/.test(base)) return "arc";
  if (/^ug|^jl|^cr|^crime/.test(base)) return "underworld";
  return "other";
};
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{n\}|\$\{/.test(t);
let badText = 0, exceptions = 0;
const pops = Object.fromEntries(BANDS.map((b) => [b[2], []])); // per-year popup counts
const share = {}; let totalPop = 0;
const stat = Object.fromEntries(BANDS.map((b) => [b[2], { h: 0, hp: 0, st: 0, n: 0 }]));
const life = { scenes: {}, ages: [], earlyDeaths: 0, cause: {}, divorces: 0, affairs: 0, kids: 0, partnered30: 0, partnered50: 0, bankrupt: 0, employed: 0, empYears: 0, lonelyYears: 0, adultYears: 0, solid40: [], cash: { 30: [], 50: [], 65: [] }, nw: { 30: [], 50: [], 65: [] }, maxQ: 0, solidAt: {}, chains: 0, quietYears: 0, delays: [], stale: {}, queued: 0, qSum: 0, qN: 0, busyYears: 0, years: 0 };
const kindsByBand = Object.fromEntries(BANDS.map((b) => [b[2], {}]));

function drive(c, w, ev, yearBox) {
  let g = 0;
  while (ev && g++ < 40) {
    if (g > 1) { yearBox.chain = (yearBox.chain ?? 0) + 1; }
    else { yearBox.n++; { const kid = String(ev.id).replace(/-[a-z0-9]{6,}$/, ""); life.scenes[kid] = (life.scenes[kid] ?? 0) + 1; } const b = bucket(ev.id); share[b] = (share[b] ?? 0) + 1; totalPop++; kindsByBand[band(c.age)][b] = (kindsByBand[band(c.age)][b] ?? 0) + 1; }
    const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 100)); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const r = Math.random();
    const good = o.filter((x) => x.ch.tone === "good");
    const pick = r < 0.5 ? o[0] : r < 0.75 ? (good[0] ?? o[0]) : o[Math.floor(Math.random() * o.length)];
    ev = resolveEvent(c, w, ev, pick.idx);
  }
}
const getJob = (c, w) => {
  if (c.job || c.retired || c.age < 18 || c.age >= 63 || c.inCollege || c.inJail) return;
  try { for (const l of listingsFor(c, w, "fulltime")) { if (canApply(c, l).ok) { acceptJob(c, l, l.job.salary, l.job.salary); break; } } } catch {}
};

for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", ["us", "uk", "canada", "australia"][i % 4]);
  const w = createInitialWorldState();
  let minCash = 0; const seen = new Map();
  try {
    for (let y = 0; y < 100 && c.alive; y++) {
      getJob(c, w);
      // a third of lives settle down: a partner at 24, married at 27, a child at 29, another at 32
      if (i % 3 === 0 && !c.relationships.some((r) => r.type === "partner" && r.alive) && c.age === 24) { const m = newPerson(c, { type: "partner", age: 25 }); m.level = 70; m.met = 22; c.relationships.push(m); }
      if (i % 3 === 0 && c.age === 27) { const m = c.relationships.find((r) => r.type === "partner" && r.alive); if (m) { m.married = true; m.engaged = false; } }
      if (i % 3 === 0 && (c.age === 29 || c.age === 32)) { const m = c.relationships.find((r) => r.type === "partner" && r.alive); if (m) { const k = newPerson(c, { type: "child", age: 0 }); k.coParent = m.id; c.relationships.push(k); } }
      const res = ageUp(c, w); if (!c.alive) break;
      const box = { n: 0, chain: 0 };
      // the real game shows ONE popup per age-up (a queued decision, a ripple or a random event) plus chained steps
      drive(c, w, res.pendingEvent, box);
      for (const d of c.decisions ?? []) if (!seen.has(d.id)) seen.set(d.id, { age: c.age, kind: d.kind });
      for (const [id, v] of seen) if (!(c.decisions ?? []).some((d) => d.id === id)) { life.delays.push(c.age - v.age); seen.delete(id); }
      for (const [id, v] of seen) if (c.age - v.age >= 3 && !v.counted) { v.counted = true; life.stale[v.kind] = (life.stale[v.kind] ?? 0) + 1; }
      for (const l of c.yearLog) if (bad(l)) { badText++; console.log("BAD LOG", l.slice(0, 100)); }
      c.notices = [];
      const bd = band(c.age); pops[bd].push(box.n); life.chains += box.chain; life.years++; if (box.n === 0) life.quietYears++;
      const s = stat[bd]; s.h += c.stats.happiness; s.hp += c.stats.health; s.st += c.stress ?? 25; s.n++;
      const ql = (c.decisions ?? []).length; life.maxQ = Math.max(life.maxQ, ql); life.qSum += ql; life.qN++;
      if (c.age >= 25 && c.age <= 60) { life.empYears++; if (c.job) life.employed++; }
      if (c.age >= 18) { life.adultYears++; if ((c.circle?.lonely ?? 0) > 0) life.lonelyYears++; }
      if (c.age === 40) life.solid40.push(solid(c).length);
      if ([20, 30, 50, 60].includes(c.age)) (life.solidAt[c.age] ??= []).push(solid(c).length);
      if ([30, 50, 65].includes(c.age)) { life.cash[c.age].push(c.money); life.nw[c.age].push(netWorth(c)); if (c.age === 30 && c.relationships.some((r) => r.type === "partner" && r.alive)) life.partnered30++; if (c.age === 50 && c.relationships.some((r) => r.type === "partner" && r.alive)) life.partnered50++; }
      minCash = Math.min(minCash, c.money);
    }
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
  life.ages.push(c.age);
  life.cause[c.causeOfDeath ?? "alive"] = (life.cause[c.causeOfDeath ?? "alive"] ?? 0) + 1;
  if (c.age < 40) { life.earlyDeaths++; (life.earlyCause ??= {})[c.causeOfDeath ?? "?"] = ((life.earlyCause ??= {})[c.causeOfDeath ?? "?"] ?? 0) + 1; }
  life.divorces += (c.memories ?? []).filter((m) => m.kind === "divorced").length;
  life.affairs += (c.memories ?? []).filter((m) => /cheated/.test(m.kind)).length;
  life.kids += c.relationships.filter((r) => r.type === "child").length;
  if ((c.memories ?? []).some((m) => m.kind === "bankruptcy")) life.bankrupt++;
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
console.log(`\n== popups per age-up (a year asks at most one thing; chained steps counted apart) ==`);
for (const b of BANDS) { const a = pops[b[2]]; console.log(`${b[2].padEnd(6)} mean ${avg(a).toFixed(2)}  p90 ${q(a, 0.9)}  max ${Math.max(0, ...a)}  quiet years ${(100 * a.filter((x) => x === 0).length / Math.max(1, a.length)).toFixed(0)}%`); }
console.log(`\n== where the stops come from (share of all) ==`);
console.log(Object.entries(share).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(100 * v / totalPop).toFixed(0)}%`).join(", "));
for (const b of BANDS) console.log(`  ${b[2]}: ${Object.entries(kindsByBand[b[2]]).sort((a, c2) => c2[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(v / Math.max(1, pops[b[2]].length)).toFixed(2)}/yr`).join(", ")}`);
console.log(`\n== how lives feel (happy / health / stress) ==`);
for (const b of BANDS) { const s = stat[b[2]]; console.log(`${b[2].padEnd(6)} ${Math.round(s.h / Math.max(1, s.n))} / ${Math.round(s.hp / Math.max(1, s.n))} / ${Math.round(s.st / Math.max(1, s.n))}`); }
console.log(`\n== how lives end ==`);
console.log(`lifespan p10 ${q(life.ages, 0.1)} p50 ${q(life.ages, 0.5)} p90 ${q(life.ages, 0.9)}; dead before 40: ${(100 * life.earlyDeaths / N).toFixed(0)}%`);
console.log(`early (<40) causes: ${JSON.stringify(life.earlyCause ?? {})}`);
console.log(`causes: ${Object.entries(life.cause).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(", ")}`);
console.log(`rare scenes per 100 lives: ${["wkReview", "wkOffer", "frWarn", "frLifeline", "hlAlone", "hlFarewell", "hlDrive", "spCrunch", "spGive", "spKeepUp", "spHoliday", "spSplurge"].map((k) => k + " " + (100 * (life.scenes[k.toLowerCase()] ?? life.scenes[k] ?? 0) / N).toFixed(0)).join(", ")}`);
console.log(`\n== lives ==`);
console.log(`employed 25-60: ${(100 * life.employed / Math.max(1, life.empYears)).toFixed(0)}% of years; bankruptcies ${(100 * life.bankrupt / N).toFixed(0)}% of lives`);
console.log(`partnered at 30: ${(100 * life.partnered30 / N).toFixed(0)}%, at 50: ${(100 * life.partnered50 / N).toFixed(0)}%; divorces/life ${(life.divorces / N).toFixed(2)}; affairs/life ${(life.affairs / N).toFixed(2)}; kids/life ${(life.kids / N).toFixed(1)}`);
console.log(`cash median 30/50/65: ${[30, 50, 65].map((a) => Math.round(q(life.cash[a], 0.5))).join(" / ")}; net worth median: ${[30, 50, 65].map((a) => Math.round(q(life.nw[a], 0.5))).join(" / ")}`);
console.log(`close friends by age (mean): ${[20, 30, 40, 50, 60].map((a) => a + ':' + avg(a === 40 ? life.solid40 : life.solidAt[a] ?? []).toFixed(1)).join('  ')}`);
console.log(`close friends at 40: mean ${avg(life.solid40).toFixed(1)} p10 ${q(life.solid40, 0.1)}; lonely adult years ${(100 * life.lonelyYears / Math.max(1, life.adultYears)).toFixed(0)}%`);
console.log(`decisions waited (years from queued to answered): mean ${avg(life.delays).toFixed(2)} p50 ${q(life.delays, 0.5)} p90 ${q(life.delays, 0.9)} max ${Math.max(0, ...life.delays)}; waited 3+ years, by kind: ${Object.entries(life.stale).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + v).join(', ')}`);
console.log(`decision queue: mean ${(life.qSum / Math.max(1, life.qN)).toFixed(2)}, max ${life.maxQ}; quiet years overall ${(100 * life.quietYears / Math.max(1, life.years)).toFixed(0)}%, extra chained steps ${(life.chains / Math.max(1, life.years)).toFixed(2)}/yr`);
console.log(`bad text ${badText}, exceptions ${exceptions}`);
process.exit(exceptions || badText ? 1 : 0);
