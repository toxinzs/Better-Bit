// Real enrolment: lives apply at 17/18, take an offer, and live through university. Do the college scenes fire, do
// graduations happen, and do load / prizes / a mentor really change how strong the application is?
// node --import ./scripts/register-ts.mjs scripts/sim-college.mjs 200
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { quickApply, admitProbability, applicationWindow } from "./../src/engine/higher.ts";
import { institutionsFor } from "./../src/data/institutions.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 200);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const kindOf = (id) => String(id ?? "").replace(/-[a-z0-9]{6,}$/, "");
let badText = 0, exceptions = 0, lives = 0, applied = 0, offered = 0, enrolled = 0, graduated = 0, dropped = 0, blocked = 0;
const seen = {};
const byLoad = { light: [], standard: [], heavy: [] };
const profBands = { low: [], high: [] };
const drive = (c, w, ev) => {
  let g = 0;
  while (ev && g++ < 40) {
    const k = kindOf(ev.id); if (/^sl(orient|finals|prof|money|burnout)/.test(k)) seen[k] = (seen[k] ?? 0) + 1;
    const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 100)); }
    const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
    if (!o.length) break;
    const good = o.filter((x) => x.ch.tone === "good");
    ev = resolveEvent(c, w, ev, (good[0] ?? o[0]).idx);
  }
};
for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", ["us", "uk", "canada", "australia"][i % 4]);
  const w = createInitialWorldState();
  c.stats.smarts = Math.max(c.stats.smarts, 55);
  try {
    let tried = false;
    for (let y = 0; y < 27 && c.alive; y++) {
      const res = ageUp(c, w);
      drive(c, w, res.pendingEvent);
      c.notices = [];
      if (!tried && c.age >= 17 && c.age <= 19) {
        const win = applicationWindow(c);
        if (!win.ok) { if (c.age === 19) blocked++; continue; }
        tried = true; applied++;
        const sl = c.schoolLife;
        const pool = institutionsFor(c.originRegion).filter((x) => !x.trade && x.tier !== "community");
        const mean = pool.reduce((t, x) => t + admitProbability(c, x), 0) / Math.max(1, pool.length);
        byLoad[sl?.load ?? "standard"].push(mean);
        (profBands[(sl?.profile ?? 0) + (sl?.awards ?? 0) * 8 >= 8 ? "high" : "low"]).push(mean);
        const ev = quickApply(c);
        if (ev) { const o = ev.choices.filter((ch) => /\d+ years/.test(ch.sublabel ?? "")); if (o.length) offered++; drive(c, w, ev); }
        if (c.higher) enrolled++;
      }
    }
    lives++;
    if ((c.degrees ?? []).length) graduated++;
    if (c.flags?.includes?.("dropped-out-college")) dropped++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
const avg = (a) => (a.length ? (100 * a.reduce((t, v) => t + v, 0) / a.length).toFixed(1) + "%" : "-");
console.log(`lives ${lives}: applied ${applied} (blocked ${blocked}), had an offer ${offered}, enrolled ${enrolled}, graduated ${graduated}`);
console.log("college scenes seen:", JSON.stringify(seen));
console.log(`mean admit chance by load: light ${avg(byLoad.light)} (${byLoad.light.length}), standard ${avg(byLoad.standard)} (${byLoad.standard.length}), heavy ${avg(byLoad.heavy)} (${byLoad.heavy.length})`);
console.log(`by profile: thin ${avg(profBands.low)} (${profBands.low.length}), strong ${avg(profBands.high)} (${profBands.high.length})`);
console.log(`bad text ${badText}, exceptions ${exceptions}`);
let fails = 0; const chk = (ok, m) => { if (!ok) { fails++; console.log("FAIL", m); } };
{
  // the same applicant, only the school year changed
  const mk = () => { const c = createCharacter("A", "A", "male", "us"); c.age = 17; c.gpa = 3.4; c.stats.smarts = 65; return c; };
  const pool = institutionsFor("us").filter((x) => !x.trade && x.tier !== "community");
  const mean = (c) => pool.reduce((t, x) => t + admitProbability(c, x), 0) / pool.length;
  const base = mk(), heavy = structuredClone(base), light = structuredClone(base), prof = structuredClone(base); // the very same person
  heavy.schoolLife = { load: "heavy", awards: 0, profile: 0, beats: [] };
  light.schoolLife = { load: "light", awards: 0, profile: 0, beats: [] };
  prof.schoolLife = { load: "standard", awards: 2, profile: 40, beats: [] };
  console.log(`same applicant: base ${(100 * mean(base)).toFixed(1)}%, heavy ${(100 * mean(heavy)).toFixed(1)}%, light ${(100 * mean(light)).toFixed(1)}%, prizes+profile ${(100 * mean(prof)).toFixed(1)}%`);
  chk(mean(heavy) > mean(base) && mean(base) > mean(light), "heavy > standard > light for admission");
  chk(mean(prof) > mean(base), "prizes and a profile raise admission");
}
chk(exceptions === 0, "no exceptions"); chk(badText === 0, "no bad text");
chk(applied / Math.max(1, lives) > 0.5, "most lives reach the application window");
chk(enrolled > 0, "some lives enrol");
chk((seen.slorient ?? 0) > 0, "orientation fires for enrolled students");
console.log(fails ? `FAILED ${fails}` : "sim-college: OK");
process.exit(fails ? 1 : 0);
