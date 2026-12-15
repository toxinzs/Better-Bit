// "Does anything go crazy?": thousands of whole lives across play styles, checking every number and list for out-of-range values.
//   node --import ./scripts/register-ts.mjs scripts/sim-crazy.mjs <lives> <outfile.json> [shard]   (run several shards in parallel, then scripts/sim-crazy-report.mjs)
import fs from "fs";
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { newPerson } from "./../src/engine/people.ts";
import { listingsFor, acceptJob, canApply } from "./../src/engine/jobs.ts";
import { runPersonAction } from "./../src/engine/interactions.ts";
import { netWorth } from "./../src/engine/assets.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 200), OUT = process.argv[3] ?? "/tmp/crazy.json", SHARD = Number(process.argv[4] ?? 0);
const REGIONS = ["us", "uk", "canada", "australia", "nigeria", "japan", "brazil", "germany", "france", "india", "mexico", "southkorea"];
const STYLES = ["random", "first", "kind", "last", "violent", "settler", "settlerkind"];
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const bump = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };
const res = { lives: [], flags: [], badText: 0, exceptions: [], styles: {} };
const flag = (life, kind, detail) => { if (res.flags.length < 400) res.flags.push({ life, kind, detail }); };
const getJob = (c, w) => { if (c.job || c.retired || c.age < 18 || c.age >= 63 || c.inCollege || c.inJail) return; try { for (const l of listingsFor(c, w, "fulltime")) { if (canApply(c, l).ok) { acceptJob(c, l, l.job.salary, l.job.salary); break; } } } catch {} };

function choose(style, ev, c) {
  const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
  if (!o.length) return null;
  if (style === "first") return o[0];
  if (style === "last") return o[o.length - 1];
  if (style === "kind" || style === "settlerkind") return o.find((x) => x.ch.tone === "good") ?? o[0];
  return o[Math.floor(Math.random() * o.length)];
}
function drive(c, w, ev, style, L) {
  let g = 0;
  while (ev && g++ < 40) {
    if (g === 1) L.pops++; else L.chain++;
    const t0 = ev.text?.(c, w); if (bad(t0)) { res.badText++; if (res.badText < 8) console.log("BAD TEXT", ev.id, String(t0).slice(0, 90)); }
    const pick = choose(style, ev, c); if (!pick) break;
    ev = resolveEvent(c, w, ev, pick.idx);
  }
}
const scan = (o, path, out, depth = 0) => {
  if (typeof o === "number") { if (!Number.isFinite(o)) out.push(`${path}=${o}`); return; }
  if (o && typeof o === "object" && depth < 6) for (const k of Object.keys(o)) scan(o[k], path + "." + k, out, depth + 1);
};
const size = (c) => { try { return JSON.stringify(c).length; } catch { return -1; } };

for (let i = 0; i < N; i++) {
  const style = STYLES[(i + SHARD) % STYLES.length];
  const region = REGIONS[Math.floor(Math.random() * REGIONS.length)];
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", region);
  const w = createInitialWorldState();
  const id = `s${SHARD}-${i}-${style}-${region}`;
  const L = { id, style, region, pops: 0, chain: 0, maxAgeUpMs: 0, size: {}, maxMoney: 0, minMoney: 0, maxNW: 0, peaks: {}, kills: 0, jailYears: 0 };
  const lists = ["relationships", "memories", "fullLog", "yearLog", "decisions", "yearNews", "jobHistory", "notices"];
  try {
    for (let y = 0; y < 130 && c.alive; y++) {
      getJob(c, w);
      if (style === "settler" || style === "settlerkind") {
        if (!c.relationships.some((r) => r.type === "partner" && r.alive) && c.age === 24) { const m = newPerson(c, { type: "partner", age: 25 }); m.level = 70; m.met = 22; c.relationships.push(m); }
        if (c.age === 27) { const m = c.relationships.find((r) => r.type === "partner" && r.alive); if (m) { m.married = true; m.engaged = false; } }
        if (c.age === 29 || c.age === 32 || c.age === 35) { const m = c.relationships.find((r) => r.type === "partner" && r.alive); if (m) { const k = newPerson(c, { type: "child", age: 0 }); k.coParent = m.id; k.level = 70; c.relationships.push(k); } }
      }
      const t0 = Date.now();
      const r = ageUp(c, w);
      const dt = Date.now() - t0; L.maxAgeUpMs = Math.max(L.maxAgeUpMs, dt);
      if (!c.alive) break;
      drive(c, w, r.pendingEvent, style, L);
      for (let q = 0; q < 6; q++) { const nx = nextDecisionEvent(c, w); if (!nx) break; drive(c, w, nx, style, L); }
      if (style === "violent" && c.age >= 20 && c.alive && Math.random() < 0.05) {
        const t = c.relationships.find((x) => x.alive && x.type !== "child" && x.type !== "partner" && c.age - (x.bornOffset ?? 0) >= 18 && !x.hidden);
        if (t) { try { const ev = runPersonAction(c, w, t.id, "murder"); if (ev) { let g = 0, e2 = ev; while (e2 && g++ < 30) { const p = e2.choices?.filter((x) => !x.disabled)[0]; if (!p) break; e2 = resolveEvent(c, w, e2, e2.choices.indexOf(p)); } } } catch (e) { res.exceptions.push(id + " murder " + e.message.split("\n")[0]); } }
      }
      for (const l of c.yearLog) if (bad(l)) { res.badText++; if (res.badText < 8) console.log("BAD LOG", l.slice(0, 90)); }
      c.notices = [];
      // ----- out-of-range checks, every year
      const s = c.stats;
      for (const k of Object.keys(s)) { const v = s[k]; if (typeof v !== "number" || !Number.isFinite(v) || v < -0.01 || v > 100.01) flag(id, "stat-range", `${k}=${v} @${c.age}`); }
      for (const k of ["stress", "sanity", "heat", "rep"]) { const v = c[k]; if (v !== undefined && (!Number.isFinite(v) || v < -0.01 || v > 100.01)) flag(id, "range", `${k}=${v} @${c.age}`); }
      if (!Number.isFinite(c.money)) flag(id, "money-NaN", `@${c.age}`);
      L.maxMoney = Math.max(L.maxMoney, c.money); L.minMoney = Math.min(L.minMoney, c.money);
      if (c.age % 10 === 0 || c.age >= 100) { const nw = netWorth(c); L.maxNW = Math.max(L.maxNW, nw); if (!Number.isFinite(nw)) flag(id, "nw-NaN", `@${c.age}`); }
      if (c.age % 10 === 0) { const bad2 = []; scan(c, "c", bad2); if (bad2.length) flag(id, "NaN", bad2.slice(0, 3).join(",") + ` @${c.age}`); }
      for (const k of lists) { const n = (c[k] ?? []).length; L.peaks[k] = Math.max(L.peaks[k] ?? 0, n); }
      if ([20, 40, 60, 80].includes(c.age)) L.size[c.age] = size(c);
      if (c.age % 10 === 0 && c.age >= 20) (L.series ??= {})[c.age] = [c.stats.happiness, c.stress ?? 0, c.stats.health, c.money];
      if (c.age > 125) flag(id, "too-old", String(c.age));
    }
  } catch (e) { res.exceptions.push(id + " " + e.message.split("\n")[0] + " @ " + (e.stack ?? "").split("\n")[1]?.trim().slice(0, 90)); }
  L.age = c.age; L.alive = c.alive; L.cause = c.causeOfDeath ?? "alive"; L.size.end = size(c);
  L.nw = (() => { try { return netWorth(c); } catch { return NaN; } })();
  L.kids = c.relationships.filter((r) => r.type === "child").length;
  L.grand = c.relationships.filter((r) => r.type === "grandchild" && !r.grand?.great).length;
  L.great = c.relationships.filter((r) => r.type === "grandchild" && r.grand?.great).length;
  L.partners = c.relationships.filter((r) => r.type === "partner").length;
  L.people = c.relationships.length;
  L.kills = c.homicide?.kills ?? 0;
  L.divorces = (c.memories ?? []).filter((m) => m.kind === "divorced").length;
  L.stress = c.stress; L.happy = c.stats?.happiness; L.health = c.stats?.health;
  L.jail = (c.priors ?? 0);
  res.lives.push(L);
  if (L.maxAgeUpMs > 4000) flag(id, "slow-ageUp", `${L.maxAgeUpMs}ms`);
}
fs.writeFileSync(OUT, JSON.stringify(res));
console.log(`shard ${SHARD}: ${res.lives.length} lives, ${res.flags.length} flags, ${res.exceptions.length} exceptions, bad text ${res.badText}`);
