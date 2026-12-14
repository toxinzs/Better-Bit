// Phone-width check: serve the exported build on :8099, then `node scripts/check-phone.mjs 360 740` (also 320 568, 390 844). Screenshots go to the scratch dir below; SKIP=1 skips the school-age screens.
import { chromium } from "/opt/node-tools/node_modules/playwright/index.mjs";
const OUT = "/tmp/claude-0/s/532328135714/scratchpad/pw/";
const W = Number(process.argv[2] ?? 360), H = Number(process.argv[3] ?? 740);
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
await p.goto("http://localhost:8099"); await p.waitForTimeout(6000);
await p.getByText("Random life").click(); await p.waitForTimeout(1200);
await p.getByText("Begin this life").click(); await p.waitForTimeout(1500);
const issues = [];
const detect = (label) => p.evaluate((label) => {
  const vw = window.innerWidth, out = [];
  const inScroller = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if ((s.overflowX === "auto" || s.overflowX === "scroll") && e.scrollWidth > e.clientWidth + 1) return true; } return false; };
  if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
  let n = 0;
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const s = getComputedStyle(el); if (s.visibility === "hidden" || s.display === "none" || s.opacity === "0") continue;
    if ((r.right > vw + 2 || r.left < -2) && !inScroller(el) && r.width < vw * 3) { if (n++ < 3) out.push(`off-screen ${el.tagName} "${(el.innerText || "").slice(0, 40).replace(/\n/g, " ")}" l=${Math.round(r.left)} r=${Math.round(r.right)}`); }
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== "ellipsis" && s.overflowX !== "visible" && (el.innerText || "").length > 3) out.push(`clipped text "${el.innerText.slice(0, 40)}" ${el.scrollWidth}>${el.clientWidth}`);
  }
  return out.slice(0, 6);
}, label);
const reach = (name) => p.evaluate((name) => {
  const btns = [...document.querySelectorAll('[role="button"], div[tabindex="0"]')].filter((e) => e.getBoundingClientRect().height > 30 && (e.innerText || "").trim().length > 2);
  if (!btns.length) return null;
  const last = btns[btns.length - 1]; last.scrollIntoView({ block: "nearest" });
  const r = last.getBoundingClientRect();
  return { ok: r.bottom <= window.innerHeight + 1 && r.top >= 0, bottom: Math.round(r.bottom), vh: window.innerHeight, label: (last.innerText || "").slice(0, 30).replace(/\n/g, " ") };
}, name);
const shot = async (name) => { const o = await detect(name); if (o.length) issues.push(`${name}: ${o.join(" ; ")}`); if (name.startsWith("pop-")) { const rr = await reach(name); if (rr && !rr.ok) issues.push(`${name}: last button not reachable (${JSON.stringify(rr)})`); } await p.screenshot({ path: OUT + name + ".png" }); };
const reset = () => p.evaluate(() => { const st = window.__store.getState(); (st.character?.notices ?? []).slice().forEach((n) => st.dismissNotice?.(n.id)); window.__store.setState({ pendingEvent: null, eventResult: null, milestone: null }); window.__nav.getState().reset(); });
const go = async (route, params, name) => { await reset(); await p.evaluate(([r, pr]) => window.__nav.getState().push(r, pr), [route, params]); await p.waitForTimeout(700); await shot(name ?? route); };

const clearAll = () => p.evaluate(() => { const st = window.__store.getState(); (st.character?.notices ?? []).slice().forEach((n) => st.dismissNotice?.(n.id)); window.__store.setState({ pendingEvent: null, eventResult: null, milestone: null }); });
const queue = async (kind, data, name) => {
  await reset();
  await p.evaluate(([k, d]) => { const s = window.__store.getState(); const c = s.character; c.decisions = [{ id: "t-" + k, kind: k, data: d }]; window.__store.setState({ character: { ...c } }); s.ageUp(); }, [kind, data]);
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(300); if (await p.evaluate(() => !!window.__store.getState().pendingEvent)) break; }
  for (let i = 0; i < 6; i++) { const n = await p.evaluate(() => { const st = window.__store.getState(); const ns = st.character?.notices ?? []; ns.slice().forEach((x) => st.dismissNotice?.(x.id)); return ns.length; }); if (!n) break; await p.waitForTimeout(250); }
  await p.waitForTimeout(700);
  await shot("pop-" + (name ?? kind));
};
// ---- A: a sixteen-year-old in school
await p.evaluate(() => { const c = window.__store.getState().character; c.age = 16; c.educationStage = "high"; c.money = 90000; window.__store.setState({ character: { ...c } }); });
await p.waitForTimeout(3500); await reset();
for (const r of ["growingup", "school", "myschool", "reportcard", "teachers", "schoolsocial", "clubs"]) await go(r);
await queue("slLoad", {}); await queue("slPlan", {}); await queue("ylFound", {}); await queue("slSenior", {});
// ---- B: an old person with four generations
await p.evaluate(() => {
  const st = window.__store.getState(); const c = st.character; c.age = 70; c.educationStage = undefined; c.money = 400000; c.relationships = c.relationships.filter((r) => ["mother", "father"].includes(r.type) === false);
  const mk = (id, name, type, gender, age, extra) => ({ id, name, type, gender, alive: true, level: 70, met: 0, bornOffset: 70 - age, fields: {}, ...extra });
  c.relationships.push(mk("kidA", "Dana Okonkwo-Whitfield", "child", "female", 41, { married: true, job: "Marketing associate", kid: { smarts: 50, discipline: 50, resent: 0, partnered: true, home: "away" } }));
  c.relationships.push(mk("gkA", "Maximilian Okonkwo-Whitfield", "grandchild", "male", 26, { coParent: "kidA", job: "Registered nurse", married: true, grand: { kids: 1, path: "college", rough: 1, beats: [] } }));
  c.relationships.push(mk("gkB", "Wilhelmina Okonkwo-Whitfield", "grandchild", "female", 2, { coParent: "gkA", grand: { great: true, beats: [] } }));
  c.relationships.push(mk("gkC", "Tobias Okonkwo-Whitfield", "grandchild", "male", 9, { coParent: "kidA", grand: { beats: [] } }));
  c.relationships.push(mk("vic", "Bartholomew Featherstonehaugh", "friend", "male", 40, { level: 60 }));
  window.__store.setState({ character: { ...c } });
});
await p.waitForTimeout(3500); await reset();
for (const r of ["family", "tree", "memories"]) await go(r);
for (const id of ["gkA", "gkB", "gkC", "kidA", "vic"]) await go("person", { id }, "person-" + id);
// scroll the person page to see the part below the hero
await go("person", { id: "gkA" }, "person-gkA-top");
await p.evaluate(() => { for (const el of document.querySelectorAll("*")) { const s = getComputedStyle(el); if ((s.overflowY === "auto" || s.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 50) el.scrollTop = 420; } });
await p.waitForTimeout(500); await shot("person-gkA-scrolled");
for (const [k, d] of [["gkWedding", { id: "gkA" }], ["gkTrouble", { id: "gkA" }], ["gkBorn", { id: "gkB", pid: "gkA" }], ["gkLaw", { id: "gkA" }], ["gkBiz", { id: "gkA" }], ["gkMeet", { id: "gkA" }]]) await queue(k, d);
await reset();
await p.evaluate(() => { const c = window.__store.getState().character; c.alive = true; c.age = 35; c.stats.health = 100; c.relationships.find((r) => r.id === "vic").bornOffset = -5; c.relationships.forEach((r) => { if (r.id !== "vic" && r.type === "friend") r.alive = r.alive; }); window.__store.setState({ character: { ...c }, screen: "home" }); });
await p.waitForTimeout(800);
await p.evaluate(() => window.__store.getState().personAction("vic", "murder"));
for (let i = 0; i < 10; i++) { await p.waitForTimeout(300); if (await p.evaluate(() => !!window.__store.getState().pendingEvent)) break; }
await p.waitForTimeout(600); await shot("pop-murder1");
await p.evaluate(() => { const s = window.__store.getState(); s.chooseEventOption(1); });
await p.waitForTimeout(900); await shot("pop-murder2");
await p.evaluate(() => { const s = window.__store.getState(); if (s.pendingEvent) s.chooseEventOption(0); });
await p.waitForTimeout(900); await shot("pop-murder3");
console.log("page errors:", JSON.stringify(errs));
console.log(issues.length ? "ISSUES:\n" + issues.filter((x) => !/^pop-/.test(x) || !/rect|svg|DIV "" l=-/.test(x)).join("\n") : "no overflow issues found");
await b.close();
