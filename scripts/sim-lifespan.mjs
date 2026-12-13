// Where do lives end, and what wears health down on the way? Prints, per age band, the average health and the biggest
// reasons health moved (from the stat notes), plus causes of death and how many lives reach 70/80/90.
// node --import ./scripts/register-ts.mjs scripts/sim-lifespan.mjs 100
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { listingsFor, acceptJob, canApply } from "./../src/engine/jobs.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 100);
const BANDS = [[0, 29, "0-29"], [30, 49, "30-49"], [50, 59, "50-59"], [60, 69, "60-69"], [70, 79, "70-79"], [80, 120, "80+"]];
const band = (a) => BANDS.find((b) => a >= b[0] && a <= b[1])[2];
const hs = Object.fromEntries(BANDS.map((b) => [b[2], { sum: 0, n: 0, why: {} }]));
const deaths = [], causes = {}, byAge = {};
let exceptions = 0; const CC = {};
function drive(c, w, ev) {
  let g = 0;
  while (ev && g++ < 40) {
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const r = Math.random(); const good = o.filter((x) => x.ch.tone === "good");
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
  try {
    for (let y = 0; y < 110 && c.alive; y++) {
      getJob(c, w);
      const res = ageUp(c, w);
      const b = hs[band(c.age)];
      if (c.alive) {
        b.sum += c.stats.health; b.n++;
        for (const n of c.statNotes?.health ?? []) { const k = n.reason.replace(/^Diagnosed with .*/, "Diagnosed with something").replace(/^Living with .*/, "Living with a condition").replace(/^Recovered from .*/, "Recovered").replace(/, worsening$/, ", worsening"); b.why[k] = (b.why[k] ?? 0) + n.delta; }
      }
      if (c.alive && [40, 50, 60, 70, 80].includes(c.age)) { const cs = c.conditions ?? []; const e = (CC[c.age] ??= { n: 0, cond: 0, severe: 0, hp: 0, treated: 0 }); e.n++; e.cond += cs.filter((x) => !['flu','injury','infection'].includes(x.key)).length; e.severe += cs.filter((x) => ['cancer','heart disease','stroke','dementia','kidney disease','copd'].includes(x.key)).length; e.hp += c.stats.health; e.treated += cs.filter((x) => x.treated).length; }
      if (!c.alive) break;
      drive(c, w, res.pendingEvent ?? nextDecisionEvent(c, w));
      for (let q = 0; q < 8; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx); }
      c.notices = [];
    }
    deaths.push(c.age); causes[c.causeOfDeath ?? "?"] = (causes[c.causeOfDeath ?? "?"] ?? 0) + 1;
    byAge[Math.floor(c.age / 10) * 10] = (byAge[Math.floor(c.age / 10) * 10] ?? 0) + 1;
  } catch (e) { exceptions++; if (exceptions < 3) console.log("THROW", e.message); }
}
const q = (p) => { const s = [...deaths].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
for (const [, , name] of BANDS) {
  const b = hs[name]; const top = Object.entries(b.why).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 5).map(([k, v]) => `${k} ${(v / Math.max(1, b.n)).toFixed(1)}`).join(", ");
  console.log(`${name.padEnd(6)} avg health ${(b.sum / Math.max(1, b.n)).toFixed(0)} (${b.n} yrs) | per year: ${top}`);
}
console.log(`lifespan p10 ${q(0.1)} p25 ${q(0.25)} p50 ${q(0.5)} p75 ${q(0.75)} p90 ${q(0.9)}; reach 70: ${(100 * deaths.filter((d) => d >= 70).length / deaths.length).toFixed(0)}%, 80: ${(100 * deaths.filter((d) => d >= 80).length / deaths.length).toFixed(0)}%, 90: ${(100 * deaths.filter((d) => d >= 90).length / deaths.length).toFixed(0)}%`);
for (const [a, e] of Object.entries(CC)) console.log(`at ${a}: alive ${e.n}, conditions ${(e.cond / e.n).toFixed(2)}, severe ${(e.severe / e.n).toFixed(2)}, treated ${(e.treated / e.n).toFixed(2)}, health ${(e.hp / e.n).toFixed(0)}`);
console.log("by decade", JSON.stringify(byAge));
console.log("causes", JSON.stringify(causes), "exceptions", exceptions);
