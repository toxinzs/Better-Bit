// Old saves: load real saves made by older versions of the game and play them forward in the current build.
//   node --import ./scripts/register-ts.mjs scripts/test-oldsaves.mjs <dir of *.json saves> [yearsToPlay]
// (Saves are produced by checking out an old commit and running its own engine; see the DEPTH notes.)
import fs from "fs";
import path from "path";
import { ageUp, resolveEvent } from "./../src/engine/lifeEngine.ts";
import { nextDecisionEvent } from "./../src/engine/decisionQueue.ts";
import { parseSaveObject, serializeSave, parseSave } from "./../src/engine/saveSchema.ts";
import { grandkidsOf } from "./../src/engine/grandkids.ts";
import "./../src/data/arcs/index.ts";

const dir = process.argv[2];
const YEARS = Number(process.argv[3] ?? 35);
if (!dir || !fs.existsSync(dir)) { console.log("usage: test-oldsaves.mjs <dir> [years]"); process.exit(2); }
const bad = (t) => typeof t === "string" && /undefined|NaN|\[object|\{he\}|\{she\}|\{him\}|\{his\}|\{He\}|\{They\}|\{n\}|\$\{/.test(t);
const nan = (o, p, out) => { if (typeof o === "number" && !Number.isFinite(o)) out.push(p); else if (o && typeof o === "object") for (const k of Object.keys(o)) nan(o[k], p + "." + k, out); };
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const byVer = {};
let fails = 0, badText = 0, exceptions = 0, loaded = 0, played = 0, died = 0;
const problems = [];
const note = (m) => { fails++; if (problems.length < 25) problems.push(m); };

for (const f of files) {
  const ver = f.split("-")[0];
  const v = (byVer[ver] ??= { n: 0, ok: 0, years: 0, died: 0 });
  v.n++;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const r = parseSaveObject(raw);
    if (!r.ok) { note(`${f}: did not load (${r.error})`); continue; }
    const { character: c, worldState: w } = r.file;
    loaded++; v.ok++;
    const startAge = c.age;
    // everything the UI reads must already be sane right after loading
    const n0 = []; nan(c, "c", n0); if (n0.length) note(`${f}: NaN right after load at ${n0[0]}`);
    // a save round trip must be lossless enough to reload
    const again = parseSave(serializeSave(c, "home", w, "test"));
    if (!again.ok || again.file.character.firstName !== c.firstName) note(`${f}: re-save did not reload`);
    if (!c.alive) { continue; }
    let y = 0;
    for (; y < YEARS && c.alive; y++) {
      const res = ageUp(c, w); if (!c.alive) break;
      let ev = res.pendingEvent ?? nextDecisionEvent(c, w), g = 0;
      while (ev && g++ < 30) {
        const t0 = ev.text?.(c, w); if (bad(t0)) { badText++; if (badText < 6) console.log("BAD TEXT", f, ev.id, String(t0).slice(0, 100)); }
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        const pick = o[Math.floor(Math.random() * o.length)];
        ev = resolveEvent(c, w, ev, pick.idx);
        const t = pick.ch.resultText?.(c, w); if (bad(t)) { badText++; if (badText < 6) console.log("BAD RESULT", f, String(t).slice(0, 100)); }
      }
      for (const l of c.yearLog) if (bad(l)) { badText++; if (badText < 6) console.log("BAD LOG", f, l.slice(0, 100)); }
      c.notices = [];
      const nn = []; nan(c, "c", nn); if (nn.length) { note(`${f}: NaN at age ${c.age}: ${nn[0]}`); break; }
    }
    v.years += y; played++;
    if (!c.alive) { v.died++; died++; }
    // the grandchild helpers the UI uses must not throw on a life that grew its family under the old rules
    grandkidsOf(c);
  } catch (e) { exceptions++; note(`${f}: THROW ${e.message.split("\n")[0]} @ ${(e.stack ?? "").split("\n")[1]?.trim().slice(0, 100)}`); }
}
console.log(`old saves: ${files.length} files, ${loaded} loaded, ${played} played forward (${YEARS}y max), ${died} died on the way`);
for (const [k, v] of Object.entries(byVer)) console.log(`  ${k.padEnd(6)} ${v.ok}/${v.n} loaded, ${v.years} years played`);
console.log(`bad text ${badText}, exceptions ${exceptions}`);
for (const p of problems) console.log("PROBLEM:", p);
process.exit(fails || badText || exceptions ? 1 : 0);
