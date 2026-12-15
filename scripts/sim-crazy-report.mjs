// Aggregate shards written by sim-crazy.mjs:   node scripts/sim-crazy-report.mjs <dir>
import fs from "fs";
import path from "path";
const dir = process.argv[2];
const shards = fs.readdirSync(dir).filter((f) => /^shard-\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
const lives = shards.flatMap((s) => s.lives), flags = shards.flatMap((s) => s.flags), exc = shards.flatMap((s) => s.exceptions), badText = shards.reduce((a, s) => a + s.badText, 0);
const q = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const row = (name, a, f = (v) => Math.round(v)) => console.log(`${name.padEnd(26)} p1 ${String(f(q(a, 0.01))).padStart(10)}  p10 ${String(f(q(a, 0.1))).padStart(10)}  p50 ${String(f(q(a, 0.5))).padStart(10)}  p90 ${String(f(q(a, 0.9))).padStart(10)}  p99 ${String(f(q(a, 0.99))).padStart(10)}  max ${String(f(Math.max(...a.filter(Number.isFinite)))).padStart(11)}`);
const $ = (v) => (Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + "M" : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(0) + "k" : String(Math.round(v)));
console.log(`${lives.length} lives, ${flags.length} range/NaN flags, ${exc.length} exceptions, bad text ${badText}\n`);
console.log("== how long, and how rich ==");
row("age at the end", lives.map((l) => l.age));
row("net worth at the end", lives.map((l) => l.nw), $);
row("peak net worth (decades)", lives.map((l) => l.maxNW), $);
row("peak cash", lives.map((l) => l.maxMoney), $);
row("lowest cash", lives.map((l) => l.minMoney), $);
console.log("\n== people ==");
row("relationships at the end", lives.map((l) => l.people)); row("children", lives.map((l) => l.kids)); row("grandchildren", lives.map((l) => l.grand)); row("great-grandchildren", lives.map((l) => l.great)); row("partners (ever)", lives.map((l) => l.partners));
console.log("\n== how big a life gets (a bigger save is a slower, riskier save) ==");
row("save size at 40 (bytes)", lives.map((l) => l.size[40]).filter((x) => x > 0), $); row("save size at 80", lives.map((l) => l.size[80]).filter((x) => x > 0), $); row("save size at the end", lives.map((l) => l.size.end), $);
for (const k of ["relationships", "memories", "fullLog", "yearLog", "decisions", "yearNews", "jobHistory"]) row("longest " + k, lives.map((l) => l.peaks[k] ?? 0));
row("slowest age-up (ms)", lives.map((l) => l.maxAgeUpMs));
row("pop-ups per life", lives.map((l) => l.pops)); row("chained steps per life", lives.map((l) => l.chain));
console.log("\n== by style ==");
for (const st of [...new Set(lives.map((l) => l.style))]) { const a = lives.filter((l) => l.style === st); console.log(`${st.padEnd(8)} n ${String(a.length).padStart(4)}  age p10/p50/p90 ${q(a.map((l) => l.age), 0.1)}/${q(a.map((l) => l.age), 0.5)}/${q(a.map((l) => l.age), 0.9)}  net worth p50 ${$(q(a.map((l) => l.nw), 0.5))} p90 ${$(q(a.map((l) => l.nw), 0.9))}  kids p50 ${q(a.map((l) => l.kids), 0.5)}  kills ${a.reduce((s, l) => s + l.kills, 0)}  alive at 130: ${a.filter((l) => l.alive).length}`); }
console.log("\n== by region (median age / median net worth) ==");
for (const rg of [...new Set(lives.map((l) => l.region))].sort()) { const a = lives.filter((l) => l.region === rg); console.log(`${rg.padEnd(10)} n ${String(a.length).padStart(4)}  age ${q(a.map((l) => l.age), 0.5)} (p10 ${q(a.map((l) => l.age), 0.1)})  nw ${$(q(a.map((l) => l.nw), 0.5))}`); }
console.log("\n== how lives feel by decade: happiness / stress / health (medians of the lives still alive) ==");
for (const st of ["all", ...new Set(lives.map((l) => l.style))]) {
  const a = st === "all" ? lives : lives.filter((l) => l.style === st);
  console.log(st.padEnd(8) + [20, 30, 40, 50, 60, 70, 80].map((age) => { const v = a.map((l) => l.series?.[age]).filter(Boolean); return v.length ? `${age}: ${Math.round(q(v.map((x) => x[0]), 0.5))}/${Math.round(q(v.map((x) => x[1]), 0.5))}/${Math.round(q(v.map((x) => x[2]), 0.5))}` : `${age}: -`; }).join("   "));
}
const causes = {}; for (const l of lives) causes[l.cause] = (causes[l.cause] ?? 0) + 1;
console.log("\n== how lives end ==\n" + Object.entries(causes).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(100 * v / lives.length).toFixed(1)}%`).join(", "));
const early = lives.filter((l) => l.age < 30); console.log(`dead before 30: ${(100 * early.length / lives.length).toFixed(1)}%  before 18: ${(100 * lives.filter((l) => l.age < 18).length / lives.length).toFixed(1)}%  over 100: ${(100 * lives.filter((l) => l.age >= 100).length / lives.length).toFixed(1)}%`);
console.log(`ended happy/stressed: happy p10 ${q(lives.map((l) => l.happy), 0.1)} p50 ${q(lives.map((l) => l.happy), 0.5)}; stress p50 ${q(lives.map((l) => l.stress), 0.5)}`);
const kinds = {}; for (const f of flags) kinds[f.kind] = (kinds[f.kind] ?? 0) + 1;
console.log("\n== flags ==\n" + (Object.keys(kinds).length ? Object.entries(kinds).map(([k, v]) => `${k}: ${v}`).join(", ") + "\n" + flags.slice(0, 15).map((f) => `  ${f.life} ${f.kind} ${f.detail}`).join("\n") : "none"));
console.log("\n== exceptions ==\n" + (exc.length ? exc.slice(0, 10).join("\n") : "none"));
const odd = lives.filter((l) => l.nw > 5e8 || l.kids > 14 || l.people > 120 || l.age < 5 && false).slice(0, 8);
console.log("\n== eyebrow-raisers (net worth > 500M, 15+ kids, 120+ people) ==\n" + (odd.length ? odd.map((l) => `${l.id} age ${l.age} nw ${$(l.nw)} kids ${l.kids} people ${l.people}`).join("\n") : "none"));
