import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import Button from "../../components/Button";
import Slip, { slipText } from "../../components/Slip";
import { Glow } from "../../components/AppBackdrop";
import AmountPicker from "../../components/AmountPicker";
import PersonActions from "../../components/PersonActions";
import { PersonAvatar } from "../../components/Avatar";
import { FadeInUp } from "../../motion";
import { actionsFor, askCeiling, askChance, giveCeiling } from "../../engine/lifeEngine";
import type { ActionDef } from "../../engine/lifeEngine";
import { ageOf, healthWord, jobLine } from "../../engine/people";
import { bracketOf } from "../../engine/kids";
import { standing } from "../../engine/personMemory";
import { historyFor, stageOf } from "../../engine/bonds";
import { personaOf, conflictLine } from "../../engine/persona";
import { storiesWith } from "../../engine/arcs";
import { knows } from "../../engine/knowing";
import { kidsStance, planWord } from "../../engine/family";
import { feeling, isCourting, noticedList } from "../../engine/dating";
import { inlawsOf, regardWord } from "../../engine/inlaws";
import { attraction, seesYou } from "../../engine/attraction";
import { trustOf, trustWord, activeAffair, heatWord, riskWord, feelWord, feelOf, heatOf, riskOf } from "../../engine/affair";
import { phaseOf, closeWord, sparkWord, strainWord, airedIssues, issueLabel, yearsTogether } from "../../engine/union";
import { roleOf, styleOf, STYLE } from "../../engine/workplace";
import { friendNotes, lifeLine, roleOfFriend, ROLE } from "../../engine/friends";
import { kidLine, kidNotes, natureLine } from "../../engine/kidLife";
import { grandLine, grandNotes } from "../../engine/grandkids";
import { CARE_WORD, parentNeed } from "../../engine/ageing";
import { CONDITIONS } from "../../engine/mortality";
import { playSound } from "../../sound";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { Relationship } from "../../types";

const TYPE_LABEL: Record<string, string> = {
  mother: "Mother", father: "Father", sibling: "Sibling", friend: "Friend", partner: "Partner",
  child: "Child", ex: "Ex", classmate: "Classmate", teacher: "Teacher", coworker: "Coworker", grandchild: "Grandchild",
};

const BODY_H = 290;

// One person, on one page: who they are, how you stand, what's on their mind, what you can do
// together and what's happened between you. No tabs, just a single scroll.
export function PersonPage({ id }: { id: string }) {
  const character = useGameStore((s) => s.character);
  const personAction = useGameStore((s) => s.personAction);
  const toggleFavorite = useGameStore((s) => s.toggleFavorite);
  const setThread = useNav((s) => s.setThread);
  const [picker, setPicker] = useState<"giveMoney" | "askMoney" | null>(null);
  const [allHistory, setAllHistory] = useState(false);
  if (!character) return null;
  const c = character;
  const r = c.relationships.find((x) => x.id === id && (x.alive || x.diedAge !== undefined));
  if (!r) return null;
  const n = r.name.split(" ")[0];
  const stage = stageOf(c, r);
  const age = ageOf(c, r);
  const actions = actionsFor(c, r);

  const press = (a: ActionDef) => {
    if (a.state !== "available") return;
    if (a.key === "giveMoney" || a.key === "askMoney") return setPicker(a.key);
    playSound("choice");
    personAction(r.id, a.key);
  };

  const ledger = r.ledger ?? 0;
  const conds = (r.conditions ?? []).map((k) => CONDITIONS.find((d) => d.key === k)?.label ?? k);
  const history = historyFor(c, r);
  const shownHistory = allHistory ? history.slice(0, 60) : history.slice(0, 6);
  const mem = [...(r.mem ?? [])].filter((m) => !m.used && Math.abs(m.w) >= 1).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, 4);
  const hasMind = r.alive && (!!r.goal || !!r.rival || mem.length > 0);
  const s2 = standing(r);
  const family = ["mother", "father", "sibling", "child", "grandchild"].includes(r.type);
  const tone = r.alive ? (r.level >= 65 ? colors.mint : r.level >= 35 ? colors.primary : colors.ember) : colors.textMuted;
  const tags: { label: string; color: string }[] = [];
  if (r.married) tags.push({ label: "MARRIED", color: colors.rose });
  else if (r.engaged) tags.push({ label: "ENGAGED", color: colors.rose });
  if (r.alive && r.blocked) tags.push({ label: "BLOCKED", color: colors.ember });
  if (r.alive && r.order && r.order.untilAge > c.age) tags.push({ label: "ORDER IN EFFECT", color: colors.ember });
  if (r.alive && r.goal?.help === "backed") tags.push({ label: "YOU BACK THEM", color: colors.mint });
  if (r.alive && (r.type === "child" || r.type === "grandchild") && r.status !== "placed" && age < 18) tags.push({ label: bracketOf(age).toUpperCase(), color: colors.sky });

  return (
    <MenuScreen
      title={n}
      icon={r.alive ? "person" : "rose"}
      color={tone}
      right={
        r.alive ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={r.favorite ? "Remove from favourites" : "Add to favourites"} activeOpacity={0.7} style={styles.star} onPress={() => toggleFavorite(r.id)}>
            <Ionicons name={r.favorite ? "star" : "star-outline"} size={22} color={r.favorite ? colors.primary : colors.textMuted} />
          </TouchableOpacity>
        ) : undefined
      }
    >
      {/* who they are */}
      <FadeInUp>
        <View style={styles.hero}>
          <View style={styles.stage}>
            <Glow color={colors.primary} size={300} opacity={colors.mode === "dark" ? 0.16 : 0.22} style={{ top: -20 }} />
            <View style={!r.alive && { opacity: 0.55 }}>
              <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={r.alive ? age : r.diedAge} size={BODY_H} view="body" />
            </View>
          </View>
          <Text style={styles.name}>{r.name}</Text>
          <Text style={styles.sub}>
            {r.boss && r.type === "coworker" ? "Your boss" : r.type === "grandchild" && r.grand?.great ? "Great-grandchild" : TYPE_LABEL[r.type] ?? r.type} · {r.alive ? jobLine(c, r) : `died at ${r.diedAge}`}
          </Text>
          <View style={styles.tags}>
            <View style={[styles.stamp, { borderColor: tone }]}>
              <Text style={[styles.stampText, { color: tone }]}>{stage.label.toUpperCase()}</Text>
            </View>
            {tags.map((t) => (
              <View key={t.label} style={styles.tag}>
                <View style={[styles.tagDot, { backgroundColor: t.color }]} />
                <Text style={styles.tagText}>{t.label}</Text>
              </View>
            ))}
          </View>
          {r.alive ? (
            <View style={styles.bond}>
              <Text style={[styles.bondNum, { color: colors.textPrimary }]}>{Math.round(r.level)}</Text>
              <Text style={styles.bondLabel}>BOND</Text>
              <View style={styles.bondTrack}>
                <View style={[styles.bondFill, { width: `${Math.max(2, Math.min(100, r.level))}%`, backgroundColor: tone, shadowColor: tone }]} />
              </View>
            </View>
          ) : null}
          <Text style={styles.blurb}>{stage.blurb}</Text>
          {r.alive && r.type === "friend" && c.age >= 14 ? (() => {
            const role = roleOfFriend(r);
            const life = lifeLine(c, r);
            return (
              <View style={{ marginTop: spacing.sm, alignItems: "center" }}>
                <Text style={[styles.blurb, { marginTop: 0, fontFamily: fonts.semiBold }]}>{ROLE[role].word}. {ROLE[role].line}</Text>
                {life ? <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{life}. {friendNotes(c, r).join(" · ")}.</Text> : null}
              </View>
            );
          })() : null}
          {r.alive && r.type === "child" && !r.hidden && r.status !== "placed" ? (() => {
            const line = kidLine(c, r);
            return (
              <View style={{ marginTop: spacing.sm, alignItems: "center" }}>
                <Text style={[styles.blurb, { marginTop: 0, fontFamily: fonts.semiBold }]}>{natureLine(c, r)}</Text>
                <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{kidNotes(c, r).join(" · ")}.</Text>
                {line ? <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{line}</Text> : null}
              </View>
            );
          })() : null}
          {r.alive && r.type === "grandchild" && !r.hidden ? (() => {
            const line = grandLine(c, r);
            return (
              <View style={{ marginTop: spacing.sm, alignItems: "center" }}>
                <Text style={[styles.blurb, { marginTop: 0, fontFamily: fonts.semiBold }]}>{natureLine(c, r)}</Text>
                <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{grandNotes(c, r).join(" · ")}.</Text>
                {line ? <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{line}</Text> : null}
              </View>
            );
          })() : null}
          {r.alive && (r.type === "mother" || r.type === "father") && r.care ? (() => {
            const need = parentNeed(c, r);
            return (
              <View style={{ marginTop: spacing.sm, alignItems: "center" }}>
                <Text style={[styles.blurb, { marginTop: 0, fontFamily: fonts.semiBold }]}>{CARE_WORD[r.care.where]}{r.care.split ? " · costs shared" : ""}.</Text>
                <Text style={[styles.blurb, { marginTop: 4, fontSize: fontSize.sm }]}>{need >= 75 ? "Needs a lot of help now." : need >= 55 ? "Needs more help than they'll admit." : "Still managing, mostly."}</Text>
              </View>
            );
          })() : null}
          {r.alive && r.type === "coworker" && c.job?.wp ? (() => {
            const role = roleOf(c, r);
            const st = styleOf(r);
            const line = role === "boss" ? `Your boss. ${STYLE[st].word}: ${STYLE[st].line}` : role === "mentor" ? "Your mentor at work." : role === "rival" ? "Wants the same job you do." : null;
            return line ? <Text style={[styles.blurb, { marginTop: spacing.sm, fontFamily: fonts.semiBold }]}>{line}</Text> : null;
          })() : null}
          {ledger !== 0 && (
            <View style={styles.ledgerRow}>
              <View style={[styles.tagDot, { backgroundColor: ledger < 0 ? colors.ember : colors.mint }]} />
              <Text style={styles.ledger}>{ledger < 0 ? `You owe them $${Math.round(-ledger).toLocaleString()}` : `They owe you $${Math.round(ledger).toLocaleString()}`}</Text>
            </View>
          )}
          {!r.alive && (r.causeOfDeath || r.funeral) ? (
            <Text style={styles.memorial}>
              {r.causeOfDeath ? `Of ${r.causeOfDeath}. ` : ""}
              {r.funeral ? r.funeral[0].toUpperCase() + r.funeral.slice(1) + "." : ""}
            </Text>
          ) : null}
          {r.alive ? (
            <View style={styles.msgBtn}>
              <Button label="Messages" icon="chatbubble-ellipses" variant="primary" onPress={() => setThread(r.id)} />
            </View>
          ) : null}
        </View>
      </FadeInUp>

      {/* what's on their mind */}
      {hasMind ? (
        <View style={styles.block}>
          <Text style={styles.label}>ON THEIR MIND</Text>
          <Slip>
            {r.goal ? (
              <View style={styles.mindRow}>
                <View style={[styles.mdot, { backgroundColor: colors.sky }]} />
                <Text style={styles.mindText}>
                  Working towards: {r.goal.text}
                  {r.goal.stake ? ` (you put in $${r.goal.stake.toLocaleString()})` : ""}
                </Text>
              </View>
            ) : null}
            {r.rival ? (
              <View style={styles.mindRow}>
                <View style={[styles.mdot, { backgroundColor: colors.ember }]} />
                <Text style={styles.mindText}>{r.rival.why}</Text>
              </View>
            ) : null}
            {mem.map((m) => (
              <View key={m.kind + m.age} style={styles.mindRow}>
                <View style={[styles.mdot, { backgroundColor: m.w > 0 ? colors.mint : colors.ember }]} />
                <Text style={styles.mindText}>
                  {m.text} <Text style={styles.mindAge}>(age {m.age})</Text>
                </Text>
              </View>
            ))}
            {Math.abs(s2) >= 3 ? <Text style={styles.mindNote}>{s2 > 0 ? "They think well of you. It'd take a lot to change that." : "They haven't forgotten. It colours how they see you."}</Text> : null}
          </Slip>
        </View>
      ) : null}

      {/* about them */}
      {r.alive ? (
        <View style={styles.block}>
          <Text style={styles.label}>ABOUT</Text>
          <Row label="Age" value={String(age)} />
          {r.job ? <Row label="Does" value={r.job} /> : null}
          <Row label="Health" value={`${healthWord(r.health)}${conds.length ? ` · ${conds.slice(0, 2).join(", ")}` : ""}`} />
          {!family && r.met !== undefined ? <Row label="Known for" value={c.age - r.met <= 0 ? "just met" : `${c.age - r.met} year${c.age - r.met === 1 ? "" : "s"}`} /> : null}
          <Row label="Standing" value={s2 >= 3 ? "Thinks well of you" : s2 <= -3 ? "Holds a grudge" : "Neutral"} />
          {(r.traits ?? []).length > 0 ? <Row label="Traits" value={(r.traits ?? []).map((t) => t[0].toUpperCase() + t.slice(1)).join(", ")} /> : null}
        </View>
      ) : null}

      {/* who they are (engine/persona.ts): read off the person, never stored */}
      {r.alive && c.age >= 8 ? (() => {
        const pe = personaOf(r);
        const stories = storiesWith(c, r);
        const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
        const unknown = "Don't know yet";
        const learned = (["values", "quirk", "want", "fear", "past", "secret"] as const).filter((f) => knows(c, r, f)).length;
        return (
          <View style={styles.block}>
            <Text style={styles.label}>WHO THEY ARE</Text>
            <Row label="Cares about" value={knows(c, r, "values") ? pe.values.map(cap).join(" and ") : unknown} />
            <Row label="Under pressure" value={knows(c, r, "values") ? conflictLine(r).replace(/\.$/, "") : unknown} />
            <Row label="You'd notice" value={knows(c, r, "quirk") ? cap(pe.quirk) : unknown} />
            <Row label="Wants" value={knows(c, r, "want") ? cap(pe.want) : unknown} />
            <Row label="Afraid of" value={knows(c, r, "fear") ? cap(pe.fear) : unknown} />
            <Row label="Comes from" value={knows(c, r, "past") ? cap(pe.past) : unknown} />
            <Row label="Hasn't said" value={knows(c, r, "secret") ? cap(pe.secret) : "Closer, and they might"} />
            {r.type === "partner" ? (
              <>
                <Row label="On having kids" value={knows(c, r, "values") || c.familyPlan?.withId === r.id ? ({ wants: "Wants them", open: "Open to it", doesnt: "Doesn't want them" } as const)[kidsStance(r).stance] : unknown} />
                {planWord(c) ? <Row label="Your plan" value={planWord(c)!} /> : null}
                {r.ring ? <Row label="Ring" value={r.ring.name} /> : null}
                {r.married || r.engaged ? <Row label="Their family" value={`${inlawsOf(c, r).mother.split(" ")[0]} and ${inlawsOf(c, r).father.split(" ")[0]}`} /> : null}
                {r.married || r.engaged ? <Row label="In-laws" value={`They ${regardWord(inlawsOf(c, r).regard)}`} /> : null}
              </>
            ) : null}
            {isCourting(r) ? (
              <>
                <Row label="On having kids" value={knows(c, r, "values") ? ({ wants: "Wants them", open: "Open to it", doesnt: "Doesn't want them" } as const)[kidsStance(r).stance] : unknown} />
              </>
            ) : null}
            {r.type !== "partner" && (r.casual || (r.intimate ?? 0) > 0 || r.coParenting) ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>BETWEEN YOU</Text>
                {r.casual ? <Row label="What this is" value="Friends, and also this" /> : null}
                {(r.intimate ?? 0) > 0 ? <Row label="They seem" value={seesYou(attraction(c, r))} /> : null}
                {r.coParenting ? <Row label="Your child" value={r.coParenting.mode === "shared" ? "They're helping raise them" : r.coParenting.mode === "money" ? "They chip in, from a distance" : "They aren't involved"} /> : null}
              </View>
            ) : null}
            {r.type === "partner" && r.union ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>THE PARTNERSHIP</Text>
                <Row label="Right now" value={phaseOf(c, r) ?? "Steady"} />
                <Row label="Together" value={`${yearsTogether(c, r)} ${yearsTogether(c, r) === 1 ? "year" : "years"}${r.union.sep ? `, apart since ${r.union.sep.since}` : ""}`} />
                <Row label="Closeness" value={closeWord(r.union.close)} />
                <Row label="Spark" value={sparkWord(r.union.spark)} />
                {!r.union.sep ? <Row label="Pressure" value={strainWord(r.union.strain)} /> : null}
                {!r.union.sep && r.union.why.length ? <Row label="Weighing on you" value={r.union.why.join(", ")} /> : null}
                {airedIssues(r).length ? <Row label="On their mind" value={airedIssues(r).slice(0, 3).map((i) => issueLabel(i.key)).join("; ")} /> : null}
                {(r.union.promises ?? []).length ? <Row label="You promised" value={(r.union.promises ?? []).map((x) => issueLabel(x.key)).join("; ")} /> : null}
              </View>
            ) : null}
            {r.type === "partner" && (r.trust !== undefined && r.trust < 80 || r.strayed) ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>TRUST</Text>
                {r.trust !== undefined && r.trust < 80 ? <Row label="They trust you" value={trustWord(trustOf(r))} /> : null}
                {r.strayed ? <Row label="They strayed" value={r.strayed.times > 1 ? `${r.strayed.times} times` : `Once, at ${r.strayed.age}`} /> : null}
              </View>
            ) : null}
            {activeAffair(c, r) ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>THE AFFAIR</Text>
                <Row label="Status" value={r.affair!.paused ? "On pause" : r.affair!.ongoing ? "Ongoing" : "A fling"} />
                <Row label="Heat" value={heatWord(heatOf(r))} />
                <Row label="How hidden" value={riskWord(riskOf(r))} />
                <Row label="They feel" value={feelWord(feelOf(r))} />
                {r.affair!.promised ? <Row label="You promised" value="To leave" /> : null}
                {r.affair!.loved ? <Row label="You told them" value="You love them" /> : null}
                <Row label="Times together" value={String(r.affair!.times)} />
              </View>
            ) : r.affair && !r.affair.known ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>A SECRET</Text>
                <Row label="Behind someone's back" value={r.affair.ongoing ? "Still going" : "It happened"} />
                <Row label="Times" value={String(r.affair.times)} />
              </View>
            ) : null}
            {isCourting(r) || noticedList(r).length > 0 ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>{isCourting(r) ? "SEEING EACH OTHER" : "WHAT YOU'VE NOTICED"}</Text>
                {isCourting(r) ? (
                  <>
                    <Row label="Where it's at" value={r.courtship!.dates === 0 ? "Just getting started" : r.courtship!.stage === "dating" ? "Dating" : "Getting to know each other"} />
                    <Row label="Dates" value={String(r.courtship!.dates)} />
                    {r.courtship!.dates >= 1 ? <Row label="It feels" value={feeling(r.courtship!.spark)} /> : null}
                  </>
                ) : null}
                {noticedList(r).map((f, i) => (
                  <Row key={i} label={f.good ? "A good sign" : "A flag"} value={f.text.charAt(0).toUpperCase() + f.text.slice(1)} />
                ))}
              </View>
            ) : null}
            {learned < 5 ? <Text style={styles.note}>Ask about their life, confide in them, or just spend time. You'll learn who they are.</Text> : null}
            {stories.length > 0 ? (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>STORIES</Text>
                {stories.map((x, i) => (
                  <Row key={i} label={x.name} value={x.done ? (x.outcome ? cap(x.outcome) : "Settled") : "Still going"} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })() : null}

      {/* what you can do */}
      <View style={styles.block}>
        <Text style={styles.label}>{r.alive ? "DO TOGETHER" : "REMEMBER"}</Text>
        <PersonActions actions={actions} onPress={press} />
      </View>

      {/* what's happened */}
      <View style={styles.block}>
        <Text style={styles.label}>BETWEEN YOU AND {n.toUpperCase()}</Text>
        {history.length === 0 ? (
          <Text style={styles.note}>Nothing's been written down yet. Spend time together, help out, show up, and it'll start to fill in.</Text>
        ) : (
          <View>
            {shownHistory.map((h, i) => (
              <View key={`${h.age}-${i}`} style={styles.hrow}>
                <View style={styles.rail}>
                  <View style={[styles.railDot, { backgroundColor: tone }]} />
                  {i < shownHistory.length - 1 && <View style={styles.line} />}
                </View>
                <View style={{ flex: 1, paddingBottom: spacing.md }}>
                  <Text style={styles.hage}>AGE {h.age}</Text>
                  <Text style={styles.htext}>{h.text}</Text>
                </View>
              </View>
            ))}
            {history.length > 6 ? (
              <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} onPress={() => setAllHistory((v) => !v)}>
                <Text style={styles.more}>{allHistory ? "Show less" : `Show all ${Math.min(history.length, 60)}`}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}
      </View>

      {picker === "giveMoney" && (
        <AmountPicker
          title={`Give ${n} money`}
          subtitle={`You have $${Math.floor(c.money).toLocaleString()}`}
          min={5}
          max={giveCeiling(c)}
          confirmLabel="Give"
          onConfirm={(amt) => {
            setPicker(null);
            playSound("choice");
            personAction(r.id, "giveMoney", amt);
          }}
          onCancel={() => setPicker(null)}
        />
      )}
      {picker === "askMoney" && (
        <AmountPicker
          title={`Ask ${n} for money`}
          subtitle="The more you ask, the harder it is to say yes"
          min={10}
          max={askCeiling(c, r)}
          confirmLabel="Ask"
          caption={(amt) => {
            const p = askChance(c, r, amt);
            return p > 0.6 ? { text: "Likely to say yes", color: colors.mint } : p > 0.35 ? { text: "Could go either way", color: colors.primary } : { text: "Unlikely", color: colors.ember };
          }}
          onConfirm={(amt) => {
            setPicker(null);
            playSound("choice");
            personAction(r.id, "askMoney", amt);
          }}
          onCancel={() => setPicker(null)}
        />
      )}
    </MenuScreen>
  );
}

// label ........ value
function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowDots} />
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  star: { padding: 6 },
  hero: { alignItems: "center", paddingTop: spacing.sm },
  stage: { height: BODY_H + 4, alignItems: "center", justifyContent: "flex-end", alignSelf: "stretch", overflow: "visible" },
  name: { color: colors.textPrimary, fontFamily: fonts.story, fontSize: 30, marginTop: spacing.md, textAlign: "center" },
  sub: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.base, marginTop: 4, textAlign: "center" },
  tags: { flexDirection: "row", gap: 12, flexWrap: "wrap", justifyContent: "center", alignItems: "center", marginTop: spacing.md },
  stamp: { borderWidth: 1.5, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 3, transform: [{ rotate: "-3deg" }] },
  stampText: { fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 2.5 },
  tag: { flexDirection: "row", alignItems: "center", gap: 6 },
  tagDot: { width: 6, height: 6, borderRadius: 3 },
  tagText: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 1.5 },
  bond: { alignItems: "center", marginTop: spacing.lg, alignSelf: "stretch" },
  bondNum: { fontFamily: fonts.thin, fontSize: 76, lineHeight: 80, letterSpacing: -3 },
  bondLabel: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 4, marginBottom: spacing.sm },
  bondTrack: { height: 1, alignSelf: "stretch", backgroundColor: colors.track },
  bondFill: { height: 3, marginTop: -1, borderRadius: 2, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  blurb: { color: colors.textSecondary, fontFamily: fonts.story, fontSize: fontSize.base, lineHeight: 23, marginTop: spacing.lg, textAlign: "center", paddingHorizontal: spacing.md },
  ledgerRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: spacing.sm },
  ledger: { color: colors.textPrimary, fontFamily: fonts.regular, fontSize: fontSize.md },
  memorial: { color: colors.textMuted, fontFamily: fonts.story, fontSize: fontSize.md, marginTop: spacing.sm, textAlign: "center" },
  msgBtn: { alignSelf: "stretch", marginTop: spacing.lg },
  block: { marginTop: spacing.xl },
  label: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 3, marginBottom: spacing.sm, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  note: { fontFamily: fonts.regular, fontSize: fontSize.md, color: colors.textSecondary, lineHeight: 21 },
  mindRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", marginBottom: 8 },
  mdot: { width: 7, height: 7, borderRadius: 4, marginTop: 7 },
  mindText: { flex: 1, color: slipText.ink, fontFamily: fonts.regular, fontSize: fontSize.base, lineHeight: 22 },
  mindAge: { color: slipText.dim },
  mindNote: { color: slipText.dim, fontFamily: fonts.story, fontSize: fontSize.md, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8 },
  rowLabel: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.base },
  rowDots: { flex: 1, height: 1, borderBottomWidth: 1, borderStyle: "dotted", borderColor: colors.hairline, marginTop: 6 },
  rowValue: { color: colors.textPrimary, fontFamily: fonts.regular, fontSize: fontSize.base, flexShrink: 1, textAlign: "right", maxWidth: "62%" },
  hrow: { flexDirection: "row", gap: spacing.md },
  rail: { alignItems: "center", width: 12 },
  railDot: { width: 7, height: 7, borderRadius: 4, marginTop: 5 },
  line: { flex: 1, width: 1, borderLeftWidth: 1, borderStyle: "dotted", borderColor: colors.hairline, marginVertical: 3 },
  hage: { fontFamily: fonts.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 2 },
  htext: { fontFamily: fonts.regular, fontSize: fontSize.base, color: colors.textPrimary, marginTop: 2, lineHeight: 21 },
  more: { color: colors.primary, fontFamily: fonts.semiBold, fontSize: fontSize.md, marginTop: spacing.xs },
});
