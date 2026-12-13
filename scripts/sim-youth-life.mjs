// Childhood from the inside: which youth scenes arrive at which ages, and that the serious ones never come too early.
// node --import ./scripts/register-ts.mjs scripts/sim-youth-life.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 300);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const kindOf = (id) => String(id ?? "").replace(/-[a-z0-9]{6,}$/, "");
const MIN = { ylVape: 13, ylDrinks: 14, ylPills: 16, ylJoyride: 16, ylCurfew: 13, ylPhone: 10, ylChat: 10, ylShopdare: 11, ylFight: 12, ylCheat: 14, ylLow: 12, ylQuit: 14, ylHonour: 15, ylCross: 15, ylSkipday: 13 };
const seen = {}; const ages = {};
let badText = 0, exceptions = 0, violations = 0, lives = 0, labelled = 0, grounded = 0, found = 0, quitHooked = 0, honour = 0;
for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", ["us", "uk", "canada", "australia"][i % 4]);
  const w = createInitialWorldState();
  try {
    for (let y = 0; y < 19 && c.alive; y++) {
      const res = ageUp(c, w);
      let ev = res.pendingEvent, g = 0;
      while (ev && g++ < 40) {
        const k = kindOf(ev.id);
        if (/^yl/.test(k) || k.startsWith("yl")) {
          const kk = "yl" + k.slice(2, 3).toUpperCase() + k.slice(3);
          seen[kk] = (seen[kk] ?? 0) + 1; (ages[kk] ??= []).push(c.age);
          const key = Object.keys(MIN).find((m) => m.toLowerCase() === k.toLowerCase());
          if (key && c.age < MIN[key]) { violations++; console.log("TOO EARLY", key, c.age); }
        }
        const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 100)); }
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        const pick = o[Math.floor(Math.random() * o.length)];
        ev = resolveEvent(c, w, ev, pick.idx);
        const t1 = ev?.text?.(c, w); if (bad(t1)) { badText++; console.log("BAD RESULT", ev.id, String(t1).slice(0, 100)); }
      }
      for (const l of c.yearLog) if (bad(l)) { badText++; console.log("BAD LOG", l.slice(0, 100)); }
      c.notices = [];
      if (c.youth?.grounded) grounded++;
    }
    lives++;
    if (c.youth?.label) labelled++;
    if (c.age >= 18) { /* sealed at 18 */ }
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
console.log("scene            seen/life  ages");
for (const [k, v] of Object.entries(seen).sort((a, b) => a[0].localeCompare(b[0]))) {
  const a = ages[k]; console.log(`${k.padEnd(14)} ${(v / lives).toFixed(2).padStart(8)}   ${Math.min(...a)}-${Math.max(...a)}`);
}
console.log(`lives ${lives}, labelled by 18: ${labelled}, years grounded: ${(grounded / lives).toFixed(2)}/life, bad text ${badText}, exceptions ${exceptions}, age violations ${violations}`);
const total = Object.values(seen).reduce((t, v) => t + v, 0) / lives;
console.log(`youth scenes per life: ${total.toFixed(1)}`);
let fails = 0;
const chk = (ok, m) => { if (!ok) { fails++; console.log("FAIL", m); } };
chk(exceptions === 0, "no exceptions"); chk(badText === 0, "no bad text"); chk(violations === 0, "serious scenes never early");
chk(labelled / Math.max(1, lives) > 0.9, "most lives get a label by 18");
chk(total >= 6 && total <= 20, "6-20 youth scenes in a childhood");
chk(Object.keys(seen).length >= 18, "at least 18 distinct scenes seen");
chk(!ages.ylPills || Math.min(...ages.ylPills) >= 16, "pills 16+");

// reachability: the rare scenes do fire when the life is in the state that calls for them
{
  const want = { ylLow: (c) => { c.stats.happiness = 22; c.stress = 80; }, ylCross: (c) => { c.youth.rebel = 90; c.youth.kind = 20; }, ylForged: (c) => { c.gpa = 1.6; },
    ylJunior: (c) => { c.youth.kind = 85; }, ylPills: (c) => { c.youth.rebel = 85; c.youth.kind = 70; }, ylJoyride: (c) => { c.youth.rebel = 85; c.youth.kind = 70; }, ylHonour: (c) => { c.youth.good = 9; c.youth.kind = 80; } };
  const hit = {};
  for (const [k, prep] of Object.entries(want)) {
    let got = 0;
    for (let i = 0; i < 120 && got === 0; i++) {
      const c = createCharacter("R", "Test", "male", "us"); const w = createInitialWorldState();
      while (c.age < 14 && c.alive) { const r = ageUp(c, w); c.notices = []; let e = r.pendingEvent, g = 0; while (e && g++ < 30) { const o = (e.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break; e = resolveEvent(c, w, e, o[0].idx); } }
      if (!c.alive) continue;
      for (let y = 0; y < 4 && c.alive && got === 0 && c.age < 18; y++) {
        c.youth ??= { rebel: 28, kind: 50, trust: 72, secrets: [], beats: [] }; prep(c); c.youth.beats = c.youth.beats.filter((b) => !b.startsWith(k.slice(2) + "@"));
        const r = ageUp(c, w); c.notices = [];
        let e = r.pendingEvent, g = 0;
        while (e && g++ < 30) { if (String(e.id).replace(/-[a-z0-9]{6,}$/, "").toLowerCase() === k.toLowerCase()) got++; const o = (e.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled); if (!o.length) break; e = resolveEvent(c, w, e, o[0].idx); }
      }
    }
    hit[k] = got;
  }
  console.log("reachable when called for:", JSON.stringify(hit));
  for (const [k, v] of Object.entries(hit)) { if (!v) { fails++; console.log("FAIL", k, "never fires even when the life calls for it"); } }
}
console.log(fails ? `FAILED ${fails}` : "sim-youth-life: OK");
process.exit(fails ? 1 : 0);
