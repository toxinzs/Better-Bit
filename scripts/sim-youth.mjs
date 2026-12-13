// The first 30 years, year by year: how much stops you, what, and how the life is going.
// node --import ./scripts/register-ts.mjs scripts/sim-youth.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { listingsFor, acceptJob, canApply } from "./../src/engine/jobs.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 200);
const MAXA = 34;
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const row = () => ({ n: 0, pops: 0, quiet: 0, max: 0, chain: 0, hap: 0, hp: 0, st: 0, sm: 0, money: [], emp: 0, school: 0, kinds: {}, dead: 0 });
const A = Array.from({ length: MAXA + 1 }, row);
let badText = 0, exceptions = 0;
const getJob = (c, w) => { if (c.job || c.retired || c.age < 18 || c.age >= 63 || c.inCollege) return; try { for (const l of listingsFor(c, w, "fulltime")) { if (canApply(c, l).ok) { acceptJob(c, l, l.job.salary, l.job.salary); break; } } } catch {} };
const kindOf = (id) => String(id ?? "").replace(/-[a-z0-9]{6,}$/, "");

function drive(c, w, ev, rec) {
  let g = 0;
  while (ev && g++ < 40) {
    if (g === 1) { rec.pops++; const k = kindOf(ev.id); rec.kinds[k] = (rec.kinds[k] ?? 0) + 1; } else rec.chain++;
    const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 100)); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const r = Math.random(); const good = o.filter((x) => x.ch.tone === "good");
    const pick = r < 0.5 ? o[0] : r < 0.75 ? (good[0] ?? o[0]) : o[Math.floor(Math.random() * o.length)];
    ev = resolveEvent(c, w, ev, pick.idx);
  }
}
for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", ["us", "uk", "canada", "australia"][i % 4]);
  const w = createInitialWorldState();
  try {
    for (let y = 0; y <= MAXA && c.alive; y++) {
      getJob(c, w);
      const res = ageUp(c, w); if (!c.alive) { if (c.age <= MAXA) A[c.age].dead++; break; }
      const a = Math.min(c.age, MAXA); const rec = A[a]; rec.n++;
      const box = { pops: 0, chain: 0, kinds: rec.kinds };
      const before = rec.pops, bc = rec.chain;
      drive(c, w, res.pendingEvent, rec);
      const nn = rec.pops - before; if (nn === 0) rec.quiet++;
      rec.max = Math.max(rec.max, nn + (rec.chain - bc));
      for (const l of c.yearLog) if (bad(l)) { badText++; console.log("BAD LOG", l.slice(0, 100)); }
      c.notices = [];
      rec.hap += c.stats.happiness; rec.hp += c.stats.health; rec.st += c.stress ?? 25; rec.sm += c.stats.smarts; rec.money.push(c.money);
      if (c.job) rec.emp++; if (c.inCollege || (c.educationStage && ["elementary", "middle", "high"].includes(c.educationStage))) rec.school++;
    }
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] ?? 0; };
console.log("age  n   popups  quiet%  chain  hap  hp  str  smt  empl%  school%  cash(med)  top kinds");
for (let a = 0; a <= MAXA; a++) {
  const r = A[a]; if (!r.n) continue;
  const top = Object.entries(r.kinds).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k} ${(v / r.n).toFixed(2)}`).join(", ");
  console.log(`${String(a).padStart(3)} ${String(r.n).padStart(4)}  ${(r.pops / r.n).toFixed(2).padStart(5)}  ${(100 * r.quiet / r.n).toFixed(0).padStart(5)}  ${(r.chain / r.n).toFixed(2).padStart(5)}  ${(r.hap / r.n).toFixed(0).padStart(3)} ${(r.hp / r.n).toFixed(0).padStart(3)} ${(r.st / r.n).toFixed(0).padStart(3)} ${(r.sm / r.n).toFixed(0).padStart(4)}  ${(100 * r.emp / r.n).toFixed(0).padStart(4)}  ${(100 * r.school / r.n).toFixed(0).padStart(6)}  ${String(Math.round(med(r.money))).padStart(9)}  ${top}`);
}
console.log(`bad text ${badText}, exceptions ${exceptions}`);
let fails = 0;
{ let n = 0, q = 0, pops = 0; for (let a = 19; a <= 32; a++) { n += A[a].n; q += A[a].quiet; pops += A[a].pops; }
  const qr = q / Math.max(1, n), pr = pops / Math.max(1, n);
  console.log(`adult 19-32: quiet years ${(100 * qr).toFixed(0)}%, popups ${pr.toFixed(2)}/yr`);
  if (N >= 100 && (qr < 0.12 || qr > 0.45)) { console.log("QUIET YEARS OUT OF RANGE"); fails++; }
  if (N >= 100 && pr > 0.9) { console.log("TOO MANY POPUPS"); fails++; } }
process.exit(badText || exceptions || fails ? 1 : 0);
