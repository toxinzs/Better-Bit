// School as something you steer: which school-year scenes arrive, and that they feed the real machinery.
// node --import ./scripts/register-ts.mjs scripts/sim-school-life.mjs 300
import { createCharacter, ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { ensureSchoolLife, setCourseLoad } from "./../src/engine/schoolLife.ts";
import { extracurricularScore, letterStrength } from "./../src/engine/higher.ts";
import "./../src/data/arcs/index.ts";

const N = Number(process.argv[2] ?? 300);
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const kindOf = (id) => String(id ?? "").replace(/-[a-z0-9]{6,}$/, "");
const seen = {}; const ages = {};
let badText = 0, exceptions = 0, lives = 0, withLoad = 0, withFocus = 0, withMentor = 0, withAward = 0, withTrack = 0, early = 0;
const gpaBy = { light: [], standard: [], heavy: [] };
for (let i = 0; i < N; i++) {
  const c = createCharacter("P", "Test", i % 2 ? "female" : "male", ["us", "uk", "canada", "australia"][i % 4]);
  const w = createInitialWorldState();
  try {
    for (let y = 0; y < 23 && c.alive; y++) {
      const res = ageUp(c, w);
      let ev = res.pendingEvent, g = 0;
      while (ev && g++ < 40) {
        const k = kindOf(ev.id);
        if (k.startsWith("sl") && !k.startsWith("slee")) {
          seen[k] = (seen[k] ?? 0) + 1; (ages[k] ??= []).push(c.age);
        }
        const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; console.log("BAD TEXT", ev.id, String(t0).slice(0, 100)); }
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        ev = resolveEvent(c, w, ev, o[Math.floor(Math.random() * o.length)].idx);
        const t1 = ev?.text?.(c, w); if (bad(t1)) { badText++; console.log("BAD RESULT", ev.id, String(t1).slice(0, 100)); }
      }
      for (const l of c.yearLog) if (bad(l)) { badText++; console.log("BAD LOG", l.slice(0, 100)); }
      c.notices = [];
    }
    lives++;
    const s = c.schoolLife;
    if (s) { if (s.beats.some((b) => b.startsWith("Load@"))) withLoad++; if (s.focus) withFocus++; if (s.mentor) withMentor++; if (s.awards > 0) withAward++; gpaBy[s.load].push(c.gpa ?? 3); }
    if (c.track) withTrack++;
  } catch (e) { exceptions++; if (exceptions < 4) console.log("THROW", e.message, (e.stack ?? "").split("\n").slice(1, 5).join(" | ")); }
}
console.log("scene          seen/life  ages");
for (const [k, v] of Object.entries(seen).sort((a, b) => a[0].localeCompare(b[0]))) console.log(`${k.padEnd(14)} ${(v / lives).toFixed(2).padStart(8)}   ${Math.min(...ages[k])}-${Math.max(...ages[k])}`);
const avg = (a) => (a.length ? (a.reduce((t, v) => t + v, 0) / a.length).toFixed(2) : "-");
console.log(`lives ${lives}: chose a load ${withLoad}, favourite subject ${withFocus}, mentor ${withMentor}, a prize ${withAward}, a track ${withTrack}`);
console.log(`final gpa by load: light ${avg(gpaBy.light)} (${gpaBy.light.length}), standard ${avg(gpaBy.standard)} (${gpaBy.standard.length}), heavy ${avg(gpaBy.heavy)} (${gpaBy.heavy.length})`);
console.log(`bad text ${badText}, exceptions ${exceptions}`);

// direct checks of the hooks
let fails = 0;
const chk = (ok, m) => { if (!ok) { fails++; console.log("FAIL", m); } };
{
  const a = createCharacter("A", "A", "male", "us"), b = createCharacter("B", "B", "male", "us");
  for (const x of [a, b]) { x.age = 16; ensureSchoolLife(x); }
  b.schoolLife.profile = 40; b.schoolLife.awards = 2;
  chk(extracurricularScore(b) > extracurricularScore(a) + 10, "profile and awards raise the application");
  a.age = 16; a.educationStage = "high"; setCourseLoad(a, "heavy");
  chk(a.schoolLife.load === "heavy", "course load can be changed in school");
  const kid = createCharacter("K", "K", "male", "us"); kid.age = 8; kid.educationStage = "elementary"; setCourseLoad(kid, "heavy");
  chk((kid.schoolLife?.load ?? "standard") === "standard", "no course load before 11");
  const t = a.relationships.find((r) => r.type === "teacher");
  void letterStrength; void t;
}
chk(exceptions === 0, "no exceptions"); chk(badText === 0, "no bad text");
chk(Object.keys(seen).length >= 12, "at least 12 distinct school scenes seen");
chk(withLoad / Math.max(1, lives) > 0.6, "most lives choose a course load");
chk(withTrack / Math.max(1, lives) > 0.5, "most lives settle on a track");
chk(!ages.slLoad || Math.min(...ages.slLoad) >= 11, "course load from 11");
chk(!ages.slOrient || Math.min(...ages.slOrient) >= 17, "orientation at college age");
chk(!ages.slMock || Math.min(...ages.slMock) >= 15, "mock exams from 15");
console.log(fails ? `FAILED ${fails}` : "sim-school-life: OK");
process.exit(fails ? 1 : 0);
