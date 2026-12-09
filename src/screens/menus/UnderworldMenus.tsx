import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useGameStore } from "../../state/gameStore";
import MenuScreen, { SectionLabel } from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Button from "../../components/Button";
import { useNav } from "../../nav/navStore";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { tabStyles } from "../tabs/sharedStyles";
import { ms } from "./menuStyles";
import { heatWord, repWord, dirtyCash } from "../../engine/ugState";
import { FRONT_DEFS, frontCost, launderOptions, suspicion, legitIncome } from "../../engine/underworld";
import { ROLE_BLURB, ROLE_LABEL, SCORES, activeCrew, crewLimit, recruitPool, scoreBlock, scoreOdds, teamFor } from "../../engine/crew";
import { KIND_LABEL, PROGRAMS, ProgramKey } from "../../engine/prison";
import { livingIndex } from "../../engine/where";
import type { Character } from "../../types";

const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;
const loyaltyWord = (l: number) => (l >= 75 ? "Devoted" : l >= 55 ? "Solid" : l >= 35 ? "Wavering" : "About to walk");

export function Meter({ label, value, color, word }: { label: string; value: number; color: string; word?: string }) {
  return (
    <View style={s.meterRow}>
      <Text style={s.meterLabel}>{label}</Text>
      <View style={s.track}><View style={[s.fill, { width: `${Math.max(2, Math.min(100, value))}%`, backgroundColor: color }]} /></View>
      <Text style={[s.meterWord, { color }]}>{word ?? Math.round(value)}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ the standing card (top of the crime screen)

export function StandingCard({ c }: { c: Character }) {
  const push = useNav((st) => st.push);
  const layLow = useGameStore((st) => st.layLow);
  const goStraight = useGameStore((st) => st.goStraight);
  const u = c.under;
  if (!u && !c.criminalRecord) return null;
  const heat = u?.heat ?? 0;
  const rep = u?.rep ?? 0;
  const dirty = dirtyCash(c);
  const sus = suspicion(c);
  const low = (u?.lowUntil ?? -1) > c.age;
  return (
    <Card>
      <Text style={tabStyles.sectionTitle}>Your standing</Text>
      <Meter label="Heat" value={heat} color={heat >= 60 ? colors.danger : heat >= 30 ? colors.gold : colors.teal} word={heatWord(heat)} />
      <Meter label="Street rep" value={rep} color={colors.primary} word={repWord(rep)} />
      {(u?.guilt ?? 0) >= 20 && <Meter label="Conscience" value={u!.guilt} color={colors.looks} word={u!.guilt >= 50 ? "Heavy" : "Nagging"} />}
      <View style={ms.statRow}><Text style={ms.statLabel}>Convictions</Text><Text style={ms.statValue}>{u?.priors ?? 0}</Text></View>
      {(u?.timeServed ?? 0) > 0 && <View style={ms.statRow}><Text style={ms.statLabel}>Time served</Text><Text style={ms.statValue}>{u!.timeServed} yr</Text></View>}
      {dirty > 0 && <View style={ms.statRow}><Text style={ms.statLabel}>Cash you can't explain</Text><Text style={[ms.statValue, { color: sus > 40 ? colors.danger : colors.gold }]}>{usd(dirty)}</Text></View>}
      {u?.syndicate && <View style={ms.statRow}><Text style={ms.statLabel}>{u.syndicate.name}</Text><Text style={ms.statValue}>standing {u.syndicate.standing}</Text></View>}
      {u?.fugitive && <Text style={[tabStyles.logLine, { color: colors.danger, marginTop: 4 }]}>There's a warrant out for you. Every year on the run, they get closer.</Text>}
      {c.reentry && c.age < c.reentry.until && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{c.reentry.officer ? `On paper until ${c.reentry.until}: a parole officer keeps tabs on you, and employers hold back.` : `Employers hold back for a while yet (until about ${c.reentry.until}).`}</Text>}
      {low && <Text style={[tabStyles.logLine, { marginTop: 4 }]}>You're lying low until {u!.lowUntil}. It's cooling you down fast.</Text>}
      {!c.inJail && (
        <View style={ms.btnRow}>
          <Button label="Crew & jobs" icon="people" variant="primary" size="sm" onPress={() => push("crew")} />
          <Button label="Dirty money" icon="cash" variant="secondary" size="sm" onPress={() => push("launder")} />
          {u && !low && !u.fugitive && <Button label="Lie low" icon="moon" variant="secondary" size="sm" onPress={layLow} />}
          {u && (u.crew.length > 0 || u.syndicate || u.heat > 0) && !u.fugitive && <Button label="Go straight" icon="exit" variant="secondary" size="sm" onPress={goStraight} />}
        </View>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ inside

export function PrisonCard({ c }: { c: Character }) {
  const p = c.prison;
  const total = c.jailYearsTotal ?? 0;
  const left = c.jailYearsLeft ?? 0;
  const served = total - left;
  if (!p) return null;
  const eligible = left > 0 && served >= total / 2 && total >= 2;
  const gang = p.gang === "member" ? "In with a crew" : p.gang === "protected" ? "Protective custody" : "On your own";
  return (
    <>
      <Card>
        <Text style={tabStyles.sectionTitle}>{KIND_LABEL[p.kind]}</Text>
        <Text style={tabStyles.logLine}>{left} year{left === 1 ? "" : "s"} left on your sentence ({served}/{total} served).</Text>
        <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{eligible ? "You're eligible for a parole hearing. It comes up each year." : "Parole becomes possible once you've served half your time."}</Text>
      </Card>
      <Card>
        <Text style={tabStyles.sectionTitle}>Inside</Text>
        <Meter label="Conduct" value={p.conduct} color={p.conduct >= 70 ? colors.primary : p.conduct >= 40 ? colors.gold : colors.danger} word={p.conduct >= 70 ? "Clean" : p.conduct >= 40 ? "Mixed" : "Troubled"} />
        <Meter label="Standing" value={p.rep} color={colors.teal} />
        <View style={ms.statRow}><Text style={ms.statLabel}>Who you stand with</Text><Text style={ms.statValue}>{gang}</Text></View>
        <View style={ms.statRow}><Text style={ms.statLabel}>Years someone visited</Text><Text style={ms.statValue}>{p.visits}/{p.year}</Text></View>
        {p.programs.length > 0 && (
          <Text style={[tabStyles.logLine, { marginTop: 4 }]}>{`Programmes: ${p.programs.map((k) => PROGRAMS[k as ProgramKey]?.label ?? k).join(", ")}.`}</Text>
        )}
        {c.under?.informant && <Text style={[tabStyles.logLine, { color: colors.danger, marginTop: 4 }]}>Word got in about your crew. Watch your back.</Text>}
      </Card>
    </>
  );
}

// ------------------------------------------------------------------ crew & scores

export function CrewMenu() {
  const c = useGameStore((st) => st.character);
  const recruit = useGameStore((st) => st.recruitCrew);
  const dismiss = useGameStore((st) => st.dismissCrew);
  const cut = useGameStore((st) => st.crewCut);
  const start = useGameStore((st) => st.startScore);
  if (!c) return null;
  const u = c.under;
  const crew = u?.crew ?? [];
  const pool = c.age >= 16 && !c.inJail ? recruitPool(c) : [];
  const li = livingIndex(c.originRegion);
  const full = crew.length >= crewLimit(c);
  return (
    <MenuScreen title="Crew & jobs" icon="people" color={colors.danger}>
      <Card>
        <View style={ms.statRow}><Text style={ms.statLabel}>Your crew</Text><Text style={ms.statValue}>{crew.length}/{crewLimit(c)}</Text></View>
        <Text style={tabStyles.logLine}>{u?.informant ? "Nobody who's heard what you did will work with you." : "A bigger name means a bigger crew. Everyone you take on has a cut they think they've earned, and a limit."}</Text>
      </Card>
      {crew.length > 0 && <SectionLabel>On the payroll</SectionLabel>}
      {crew.map((m) => (
        <Card key={m.id}>
          <View style={ms.statRow}><Text style={ms.statLabel}>{m.name}</Text><Text style={[ms.statValue, { color: colors.gold }]}>{ROLE_LABEL[m.role]}</Text></View>
          <Text style={tabStyles.logLine}>{`Skill ${m.skill} · ${loyaltyWord(m.loyalty)} · ${m.cut}% cut${m.jailed ? ` · locked up (${m.jailed} yr)` : ""}`}</Text>
          <View style={ms.btnRow}>
            <Button label="Cut −" size="sm" variant="secondary" onPress={() => cut(m.id, -2)} />
            <Button label="Cut +" size="sm" variant="secondary" onPress={() => cut(m.id, 2)} />
            <Button label="Let go" size="sm" variant="danger" onPress={() => dismiss(m.id)} />
          </View>
        </Card>
      ))}
      <SectionLabel>Big scores</SectionLabel>
      {SCORES.map((def) => {
        const block = scoreBlock(c, def);
        const team = teamFor(c, def);
        const odds = team.length >= def.need ? Math.round(scoreOdds(c, def, team) * 100) : null;
        return (
          <Card key={def.key}>
            <View style={ms.statRow}><Text style={ms.statLabel}>{def.label}</Text><Text style={[ms.statValue, { color: colors.primary }]}>{usd(def.pay[0] * li)}–{usd(def.pay[1] * li)}</Text></View>
            <Text style={tabStyles.logLine}>{def.blurb}</Text>
            <Text style={[tabStyles.logLine, { marginTop: 2 }]}>{`Needs ${def.need} in the crew${def.requires ? `, including a ${ROLE_LABEL[def.requires].toLowerCase()}` : ""} · ${def.sentence[0]}–${def.sentence[1]} yr if it goes wrong${odds != null ? ` · about ${odds}%` : ""}`}</Text>
            {block ? <Text style={[tabStyles.logLine, { color: colors.textMuted, marginTop: 4 }]}>{block}</Text> : <View style={ms.btnRow}><Button label="Plan it" icon="flash" variant="danger" size="sm" onPress={() => start(def.key)} /></View>}
          </Card>
        );
      })}
      {u?.syndicate && <Card><Text style={tabStyles.logLine}>{`${u.syndicate.name} take dues every year and send work your way. Standing: ${u.syndicate.standing}.`}</Text></Card>}
      {pool.length > 0 && <SectionLabel>Looking for work</SectionLabel>}
      {pool.map((m) => (
        <Card key={m.id}>
          <View style={ms.statRow}><Text style={ms.statLabel}>{m.name}</Text><Text style={[ms.statValue, { color: colors.gold }]}>{ROLE_LABEL[m.role]}</Text></View>
          <Text style={tabStyles.logLine}>{`${ROLE_BLURB[m.role]} Skill ${m.skill}, wants ${m.cut}%.${m.note ? ` ${m.note}.` : ""}`}</Text>
          <View style={ms.btnRow}><Button label="Take them on" size="sm" variant="secondary" disabled={full || !!u?.informant} onPress={() => recruit(m.id)} /></View>
        </Card>
      ))}
    </MenuScreen>
  );
}

// ------------------------------------------------------------------ dirty money

export function LaunderMenu() {
  const c = useGameStore((st) => st.character);
  const buy = useGameStore((st) => st.buyFront);
  const wash = useGameStore((st) => st.launderMoney);
  if (!c) return null;
  const u = c.under;
  const dirty = dirtyCash(c);
  const sus = suspicion(c);
  const opts = launderOptions(c);
  return (
    <MenuScreen title="Dirty money" icon="cash" color={colors.gold}>
      <Card>
        <View style={ms.statRow}><Text style={ms.statLabel}>Cash you can't explain</Text><Text style={[ms.statValue, { color: dirty > 0 ? colors.gold : colors.textMuted }]}>{usd(dirty)}</Text></View>
        <View style={ms.statRow}><Text style={ms.statLabel}>Income you can explain</Text><Text style={ms.statValue}>{usd(legitIncome(c))}</Text></View>
        <Meter label="Taxman" value={sus} color={sus >= 60 ? colors.danger : sus >= 30 ? colors.gold : colors.teal} word={sus >= 60 ? "Curious" : sus >= 30 ? "Wondering" : "Asleep"} />
        <Text style={[tabStyles.logLine, { marginTop: 4 }]}>When the gap between what you earn and what you have gets wide enough, someone sends a letter. Fronts and a business give you somewhere for it to have come from.</Text>
      </Card>
      {u && u.fronts.length > 0 && <SectionLabel>What you own</SectionLabel>}
      {u?.fronts.map((f, i) => (
        <Card key={i}><View style={ms.statRow}><Text style={ms.statLabel}>{f.name}</Text><Text style={ms.statValue}>{usd(f.capacity)} a year</Text></View></Card>
      ))}
      {dirty > 0 && <SectionLabel>Wash it</SectionLabel>}
      {dirty > 0 && opts.map((o) => {
        const amts = [Math.min(dirty, o.room), Math.min(dirty, o.room, 10_000), Math.min(dirty, o.room, 50_000)].filter((a, i, arr) => a > 0 && arr.indexOf(a) === i);
        return (
          <Card key={o.key}>
            <View style={ms.statRow}><Text style={ms.statLabel}>{o.label}</Text><Text style={ms.statValue}>{Math.round(o.fee * 100)}% fee</Text></View>
            <Text style={tabStyles.logLine}>{o.note}</Text>
            <View style={ms.btnRow}>
              {amts.length === 0 ? <Text style={[tabStyles.logLine, { color: colors.textMuted }]}>No room this year.</Text> : amts.map((a) => <Button key={a} label={`Wash ${usd(a)}`} size="sm" variant="secondary" onPress={() => wash(o.key, a)} />)}
            </View>
          </Card>
        );
      })}
      <SectionLabel>Buy a front</SectionLabel>
      {FRONT_DEFS.map((d) => {
        const cost = frontCost(c, d);
        const can = c.money >= cost && c.age >= 21 && (u?.fronts.length ?? 0) < 3 && !c.inJail;
        return (
          <Card key={d.type}>
            <View style={ms.statRow}><Text style={ms.statLabel}>{d.label}</Text><Text style={[ms.statValue, { color: colors.gold }]}>{usd(cost)}</Text></View>
            <Text style={tabStyles.logLine}>{`Room for ${usd(d.capacity * livingIndex(c.originRegion))} a year, and it earns a little honest money too.`}</Text>
            <View style={ms.btnRow}><Button label="Buy" size="sm" variant="secondary" disabled={!can} onPress={() => buy(d.type)} /></View>
          </Card>
        );
      })}
    </MenuScreen>
  );
}

const s = StyleSheet.create({
  meterRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginVertical: 3 },
  meterLabel: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.sm, width: 92 },
  track: { flex: 1, height: 7, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radii.pill },
  meterWord: { fontFamily: fonts.bold, fontSize: fontSize.sm, width: 78, textAlign: "right" },
});

void activeCrew;
