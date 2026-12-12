// A degree shows up in the job listings: every major gets several fitting full-time openings (the same ones each time
// you look), unrelated ones are still there, and nothing throws. node --import ./scripts/register-ts.mjs scripts/test-job-fit.mjs
import { createCharacter } from "./../src/engine/lifeEngine.ts";
import { createInitialWorldState } from "./../src/engine/worldState.ts";
import { listingsFor, requirements } from "./../src/engine/jobs.ts";
import { MAJORS } from "./../src/data/majors.ts";

const w = createInitialWorldState();
let fails = 0, thin = [];
for (const major of MAJORS) {
  let minFit = 99, maxFit = 0, qualified = 0, unrelated = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const c = createCharacter("P", "T", "female", "us", seed * 77);
    c.age = 22 + (seed % 5); c.hasCollegeDegree = true; c.stats.smarts = 85; c.educationStage = "graduated"; c.diploma = "diploma";
    c.degrees = [{ major, school: "State University", year: c.age - 1, level: "bachelor", gpa: 3.4 }];
    const a = listingsFor(c, w, "fulltime"), b = listingsFor(c, w, "fulltime");
    if (JSON.stringify(a.map((l) => l.key)) !== JSON.stringify(b.map((l) => l.key))) { console.log("NOT DETERMINISTIC", major); fails++; }
    const fit = a.filter((l) => l.fit);
    minFit = Math.min(minFit, fit.length); maxFit = Math.max(maxFit, fit.length);
    qualified += fit.filter((l) => requirements(c, l.job).every((r) => r.met)).length;
    unrelated += a.filter((l) => !l.fit).length;
    if (a.filter((l) => !l.fit).length < 6) { console.log("TOO FEW UNRELATED", major); fails++; }
  }
  if (minFit < 3) thin.push(`${major} (min ${minFit})`);
  console.log(`${major.padEnd(24)} fitting ${minFit}-${maxFit}, applicable avg ${(qualified / 12).toFixed(1)}`);
}
// no degree: nothing is marked as a fit
{
  const c = createCharacter("P", "T", "male", "us", 5); c.age = 25;
  if (listingsFor(c, w, "fulltime").some((l) => l.fit)) { console.log("FIT WITHOUT A DEGREE"); fails++; }
}
if (thin.length) { console.log("THIN MAJORS:", thin.join(", ")); fails++; }
process.exit(fails ? 1 : 0);
