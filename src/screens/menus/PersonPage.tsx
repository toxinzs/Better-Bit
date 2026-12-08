import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Chip from "../../components/Chip";
import Ring from "../../components/Ring";
import SegmentedControl from "../../components/SegmentedControl";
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
import { CONDITIONS } from "../../engine/mortality";
import { playSound } from "../../sound";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import { Relationship } from "../../types";

const TYPE_LABEL: Record<string, string> = {
  mother: "Mother", father: "Father", sibling: "Sibling", friend: "Friend", partner: "Partner",
  child: "Child", ex: "Ex", classmate: "Classmate", teacher: "Teacher", coworker: "Coworker", grandchild: "Grandchild",
};

type Tab = "overview" | "history" | "do";

// One person, in full: how you stand, what's between you, and what you can do together.
export function PersonPage({ id }: { id: string }) {
  const character = useGameStore((s) => s.character);
  const personAction = useGameStore((s) => s.personAction);
  const toggleFavorite = useGameStore((s) => s.toggleFavorite);
  const setThread = useNav((s) => s.setThread);
  const [tab, setTab] = useState<Tab>("overview");
  const [picker, setPicker] = useState<"giveMoney" | "askMoney" | null>(null);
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
  const options = [
    { key: "overview" as Tab, label: "Overview", icon: "person" as const },
    { key: "history" as Tab, label: "History", icon: "time" as const },
    { key: "do" as Tab, label: r.alive ? "Do together" : "Remember", icon: (r.alive ? "sparkles" : "rose") as keyof typeof Ionicons.glyphMap },
  ];

  return (
    <MenuScreen
      title={n}
      icon={r.alive ? "person" : "rose"}
      color={stage.color}
      right={
        r.alive ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={r.favorite ? "Remove from favourites" : "Add to favourites"} activeOpacity={0.7} style={styles.star} onPress={() => toggleFavorite(r.id)}>
            <Ionicons name={r.favorite ? "star" : "star-outline"} size={22} color={r.favorite ? colors.gold : colors.textMuted} />
          </TouchableOpacity>
        ) : undefined
      }
    >
      <FadeInUp>
        <Card style={styles.hero}>
          <Ring size={104} stroke={5} value={r.alive ? r.level : 0} color={stage.color}>
            <View style={[styles.avatarClip, !r.alive && { opacity: 0.6 }]}>
              <PersonAvatar name={r.name} id={r.id} type={r.type} gender={r.gender} region={c.originRegion} age={r.alive ? age : r.diedAge} size={84} />
            </View>
          </Ring>
          <Text style={styles.name}>{r.name}</Text>
          <Text style={styles.sub}>
            {TYPE_LABEL[r.type] ?? r.type} · {r.alive ? jobLine(c, r) : `died at ${r.diedAge}`}
          </Text>
          <View style={styles.chips}>
            <Chip label={stage.label.toUpperCase()} color={stage.color} />
            {r.alive ? <Chip label={`BOND ${Math.round(r.level)}`} color={stage.color} /> : null}
            {r.married ? <Chip label="MARRIED" color={colors.love} /> : r.engaged ? <Chip label="ENGAGED" color={colors.love} /> : null}
            {r.alive && r.blocked ? <Chip label="BLOCKED" color={colors.danger} /> : null}
            {r.alive && r.order && r.order.untilAge > c.age ? <Chip label="ORDER IN EFFECT" color={colors.danger} /> : null}
            {r.alive && r.goal?.help === "backed" ? <Chip label="YOU BACK THEM" color={colors.primary} /> : null}
            {r.alive && (r.type === "child" || r.type === "grandchild") && r.status !== "placed" && age < 18 ? <Chip label={bracketOf(age).toUpperCase()} color={colors.smarts} /> : null}
          </View>
          <Text style={styles.blurb}>{stage.blurb}</Text>
          {ledger !== 0 && (
            <Text style={[styles.ledger, { color: ledger < 0 ? colors.danger : colors.primary }]}>
              {ledger < 0 ? `You owe them $${Math.round(-ledger).toLocaleString()}` : `They owe you $${Math.round(ledger).toLocaleString()}`}
            </Text>
          )}
          {!r.alive && (r.causeOfDeath || r.funeral) ? (
            <Text style={styles.memorial}>
              {r.causeOfDeath ? `Of ${r.causeOfDeath}. ` : ""}
              {r.funeral ? r.funeral[0].toUpperCase() + r.funeral.slice(1) + "." : ""}
            </Text>
          ) : null}
        </Card>
      </FadeInUp>

      <SegmentedControl options={options} value={tab} onChange={setTab} accent={stage.color} />

      {tab === "overview" && <Overview c={c} r={r} conds={conds} />}

      {tab === "history" && (
        <Card>
          <Text style={styles.heading}>Between you and {n}</Text>
          {history.length === 0 ? (
            <Text style={styles.note}>Nothing's been written down yet. Spend time together, help out, show up, and it'll start to fill in.</Text>
          ) : (
            history.slice(0, 40).map((h, i) => (
              <View key={`${h.age}-${i}`} style={styles.hrow}>
                <View style={styles.rail}>
                  <View style={[styles.dot, { backgroundColor: stage.color + "33", borderColor: stage.color }]}>
                    <Ionicons name={h.icon as keyof typeof Ionicons.glyphMap} size={11} color={stage.color} />
                  </View>
                  {i < Math.min(history.length, 40) - 1 && <View style={styles.line} />}
                </View>
                <View style={{ flex: 1, paddingBottom: spacing.md }}>
                  <Text style={styles.hage}>Age {h.age}</Text>
                  <Text style={styles.htext}>{h.text}</Text>
                </View>
              </View>
            ))
          )}
        </Card>
      )}

      {tab === "do" && (
        <View>
          <PersonActions actions={actions} onPress={press} />
          {r.alive ? (
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.messages} onPress={() => setThread(r.id)}>
              <Ionicons name="chatbubble-ellipses" size={16} color={colors.textPrimary} />
              <Text style={styles.messagesText}>Messages</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}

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
            return p > 0.6 ? { text: "Likely to say yes", color: colors.primary } : p > 0.35 ? { text: "Could go either way", color: colors.happiness } : { text: "Unlikely", color: colors.danger };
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

function Overview({ c, r, conds }: { c: import("../../types").Character; r: Relationship; conds: string[] }) {
  const age = ageOf(c, r);
  const mem = [...(r.mem ?? [])].filter((m) => !m.used && Math.abs(m.w) >= 1).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, 4);
  const hasMind = r.alive && (r.goal || r.rival || mem.length > 0);
  const s = standing(r);
  const family = ["mother", "father", "sibling", "child", "grandchild"].includes(r.type);
  return (
    <View>
      {hasMind ? (
        <Card>
          <Text style={[styles.heading, { color: colors.gold }]}>On their mind</Text>
          {r.goal ? (
            <View style={styles.mindRow}>
              <Ionicons name="flag" size={14} color={colors.smarts} />
              <Text style={styles.mindText}>
                Working towards: {r.goal.text}
                {r.goal.stake ? ` (you put in $${r.goal.stake.toLocaleString()})` : ""}
              </Text>
            </View>
          ) : null}
          {r.rival ? (
            <View style={styles.mindRow}>
              <Ionicons name="flash" size={14} color={colors.danger} />
              <Text style={styles.mindText}>{r.rival.why}</Text>
            </View>
          ) : null}
          {mem.map((m) => (
            <View key={m.kind + m.age} style={styles.mindRow}>
              <Ionicons name={m.w > 0 ? "heart" : "sad"} size={14} color={m.w > 0 ? colors.primary : colors.danger} />
              <Text style={styles.mindText}>
                {m.text} <Text style={styles.mindAge}>(age {m.age})</Text>
              </Text>
            </View>
          ))}
          {Math.abs(s) >= 3 ? (
            <Text style={[styles.mindNote, { color: s > 0 ? colors.primary : colors.danger }]}>
              {s > 0 ? "They think well of you. It'd take a lot to change that." : "They haven't forgotten. It colours how they see you."}
            </Text>
          ) : null}
        </Card>
      ) : null}
      {r.alive ? (
        <Card>
          <Text style={styles.heading}>About</Text>
          <Row label="Age" value={String(age)} />
          {r.job ? <Row label="Does" value={r.job} /> : null}
          <Row label="Health" value={`${healthWord(r.health)}${conds.length ? ` · ${conds.slice(0, 2).join(", ")}` : ""}`} />
          {!family && r.met !== undefined ? <Row label="Known for" value={c.age - r.met <= 0 ? "just met" : `${c.age - r.met} year${c.age - r.met === 1 ? "" : "s"}`} /> : null}
          <Row label="Standing" value={s >= 3 ? "Thinks well of you" : s <= -3 ? "Holds a grudge" : "Neutral"} last={!(r.traits ?? []).length} />
          {(r.traits ?? []).length > 0 ? (
            <View style={styles.traits}>
              {(r.traits ?? []).map((t) => (
                <Chip key={t} label={t.toUpperCase()} color={colors.textSecondary} />
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  star: { padding: 6 },
  hero: { alignItems: "center", paddingVertical: spacing.lg },
  avatarClip: { width: 84, height: 84, borderRadius: 42, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceRaised },
  name: { color: colors.textPrimary, fontFamily: fonts.extraBold, fontSize: fontSize.xl, marginTop: spacing.sm, textAlign: "center" },
  sub: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md, marginTop: 2, textAlign: "center" },
  chips: { flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: spacing.sm },
  blurb: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.sm, marginTop: spacing.sm, textAlign: "center" },
  ledger: { fontFamily: fonts.bold, fontSize: fontSize.sm, marginTop: 6, textAlign: "center" },
  memorial: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.sm, marginTop: 6, textAlign: "center" },
  heading: { fontFamily: fonts.bold, fontSize: fontSize.base, color: colors.textPrimary, marginBottom: spacing.sm },
  note: { fontFamily: fonts.regular, fontSize: fontSize.sm, color: colors.textSecondary },
  mindRow: { flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 6 },
  mindText: { flex: 1, color: colors.textPrimary, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  mindAge: { color: colors.textMuted, fontFamily: fonts.regular },
  mindNote: { fontFamily: fonts.bold, fontSize: fontSize.xs, marginTop: 2 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: spacing.md },
  rowLabel: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.md },
  rowValue: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md, flexShrink: 1, textAlign: "right" },
  traits: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  hrow: { flexDirection: "row", gap: spacing.md },
  rail: { alignItems: "center", width: 24 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2, borderRadius: 1 },
  hage: { fontFamily: fonts.bold, fontSize: fontSize.xs, color: colors.textMuted, letterSpacing: 0.4 },
  htext: { fontFamily: fonts.regular, fontSize: fontSize.md, color: colors.textPrimary, marginTop: 1 },
  messages: { marginTop: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.surfaceRaised, borderRadius: radii.md, paddingVertical: spacing.md },
  messagesText: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
});
