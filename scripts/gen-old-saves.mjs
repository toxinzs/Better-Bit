// Make real saves with an OLD version of the game: check the old commit out (git worktree add --detach <dir> <sha>), symlink node_modules into it, then
//   REGIONS=us,uk node --import ./scripts/register-ts.mjs scripts/gen-old-saves.mjs <dir> <tag> [lives]
// writes <tag>-<life>-<age>.json snapshots (ages 3..85) to the scratch dir below; scripts/test-oldsaves.mjs then plays them forward in the current build.
import fs from "fs";
const [, , root, tag, livesArg] = process.argv;
const L = Number(livesArg ?? 3);
const eng = await import(root + "/src/engine/lifeEngine.ts");
const ws = await import(root + "/src/engine/worldState.ts");
let dq = null; try { dq = await import(root + "/src/engine/decisionQueue.ts"); } catch {}
try { await import(root + "/src/data/arcs/index.ts"); } catch {}
const SNAP = new Set([3, 14, 18, 25, 40, 65, 85]);
const out = "/tmp/claude-0/s/532328135714/scratchpad/oldsaves/";
let made = 0, errs = 0;
for (let i = 0; i < L; i++) {
  const c = eng.createCharacter("Old" + i, "Save", i % 2 ? "female" : "male", (process.env.REGIONS ?? "us,uk,canada,australia").split(",")[i % 4]);
  const w = ws.createInitialWorldState();
  try {
    for (let y = 0; y < 90 && c.alive; y++) {
      const res = eng.ageUp(c, w); if (!c.alive) break;
      let ev = res.pendingEvent ?? (dq?.nextDecisionEvent ? dq.nextDecisionEvent(c, w) : undefined), g = 0;
      while (ev && g++ < 25) {
        const o = (ev.choices ?? []).map((ch, idx) => ({ ch, idx })).filter((x) => !x.ch.disabled);
        if (!o.length) break;
        ev = eng.resolveEvent(c, w, ev, o[Math.floor(Math.random() * o.length)].idx);
      }
      c.notices = [];
      if (SNAP.has(c.age)) { fs.writeFileSync(`${out}${tag}-${i}-${c.age}.json`, JSON.stringify({ character: c, worldState: w, screen: "home" })); made++; }
    }
  } catch (e) { errs++; console.log(tag, "gen error", e.message.split("\n")[0]); }
}
console.log(tag, "saves", made, "errors", errs);
