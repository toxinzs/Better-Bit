// One command that says whether the game still holds together (overhaul phase 1d).
//
//   npm run verify              everything
//   npm run verify -- --quick   skip the type check and use smaller sims
//
// Runs: type check, golden lives, save/migration tests, invariants, then every
// simulation. Exits non-zero if anything fails, so it can gate a commit.
import { spawnSync } from "node:child_process";

const quick = process.argv.includes("--quick");
const N = quick ? 12 : 30;
const node = (args) => spawnSync("node", ["--import", "./scripts/register-ts.mjs", ...args], { encoding: "utf8", timeout: 600000 });
const results = [];

function run(name, res, extraFail) {
  const out = (res.stdout ?? "") + (res.stderr ?? "");
  const lines = out.trim().split("\n");
  const failed = res.status !== 0 || /FAIL:|FAILURES|THROW|NaN in|EMPTY RESULT/.test(out) || (extraFail && extraFail(out));
  results.push({ name, failed, tail: lines.slice(-1)[0]?.slice(0, 110) ?? "", out });
  console.log(`${failed ? "FAIL" : " ok "}  ${name.padEnd(22)} ${lines.slice(-1)[0]?.slice(0, 90) ?? ""}`);
}

if (!quick) {
  const t = spawnSync("npx", ["tsc", "--noEmit"], { encoding: "utf8", timeout: 600000 });
  run("types", t, (o) => /error TS/.test(o));
}
run("golden lives", node(["scripts/golden.mjs"]));
run("saves", node(["scripts/test-saves.mjs"]));
run("save-slots", node(["scripts/test-slots.mjs"]));
run("invariants", node(["scripts/test-invariants.mjs", String(N)]));
for (const s of ["sim-debt", "sim-empire", "sim-people", "sim-arcs", "sim-talk", "sim-family", "sim-dating", "sim-casual", "sim-affair", "sim-affair-life", "sim-union", "sim-career", "sim-friends", "sim-kids", "sim-ageing", "sim-spending", "sim-grandkids", "sim-youth", "sim-youth-life", "sim-school-life", "sim-college", "sim-murder", "sim-marriage", "sim-youngparent", "sim-places", "sim-hardship", "sim-planning", "sim-ambitions", "sim-legacy", "sim-underworld", "sim-memories", "sim-creator-growth", "sim-creator-lives"]) {
  run(s, node([`scripts/${s}.mjs`, String(N)]));
}
run("test-ripples", node(["scripts/test-ripples.mjs"]));
run("test-job-fit", node(["scripts/test-job-fit.mjs"]));
run("test-creator-events", node(["scripts/test-creator-events.mjs"]));

const failed = results.filter((r) => r.failed);
console.log(failed.length ? `\nVERIFY: ${failed.length} of ${results.length} failed` : `\nVERIFY: all ${results.length} checks passed`);
for (const f of failed) { console.log(`\n--- ${f.name} ---`); console.log(f.out.trim().split("\n").slice(-25).join("\n")); }
process.exit(failed.length ? 1 : 0);
