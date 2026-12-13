import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Avatar from "./Avatar";
import Button from "./Button";
import { colors, fonts, fontSize, radii, spacing } from "../theme";
import { useGameStore } from "../state/gameStore";
import { resolveConflict, syncNow, useSlots } from "../state/saveManager";
import { MAX_SLOTS, SlotMeta, ago } from "../engine/slots";
import { cloudPossible } from "../engine/cloud";

const money = (n: number) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US");

function CloudRow() {
  const cloud = useSlots((s) => s.cloud);
  if (cloud.phase === "unavailable") {
    return (
      <View style={styles.cloud}>
        <Ionicons name="cloud-offline" size={18} color={colors.textMuted} />
        <Text style={styles.cloudText}>Lives are saved on this device. Open the game in Claude to keep them in your account and pick them up anywhere.</Text>
      </View>
    );
  }
  const busy = cloud.phase === "connecting" || cloud.phase === "syncing";
  const word = busy ? "Syncing with your account…" : cloud.phase === "ok" ? `Saved to your account${cloud.lastSync ? ` · ${ago(cloud.lastSync)}` : ""}` : cloud.phase === "error" ? (cloud.note ?? "Couldn't reach your account.") : "Not synced yet";
  return (
    <View style={styles.cloud}>
      <Ionicons name={cloud.phase === "ok" ? "cloud-done" : cloud.phase === "error" ? "cloud-offline" : "cloud-upload"} size={18} color={cloud.phase === "ok" ? colors.primary : cloud.phase === "error" ? colors.danger : colors.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={styles.cloudText}>{word}</Text>
        {cloud.note && cloud.phase !== "error" ? <Text style={[styles.cloudText, { color: colors.gold }]}>{cloud.note}</Text> : null}
      </View>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} disabled={busy} onPress={() => { void syncNow(true); }} style={[styles.sync, busy && { opacity: 0.5 }]}>
        <Text style={styles.syncText}>{cloud.phase === "error" ? "Retry" : "Sync now"}</Text>
      </TouchableOpacity>
    </View>
  );
}

function SlotCard({ meta, active, onOpen }: { meta: SlotMeta; active: boolean; onOpen: (id: string) => void }) {
  const deleteLife = useGameStore((s) => s.deleteLife);
  const [confirm, setConfirm] = useState(false);
  const line = [meta.alive ? `Age ${meta.age}` : `Died at ${meta.age}`, meta.job, meta.place].filter(Boolean).join(" · ");
  return (
    <View style={[styles.card, active && { borderColor: colors.primary }]}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Open ${meta.name}`} activeOpacity={0.75} style={styles.top} onPress={() => onOpen(meta.id)}>
        <View style={styles.face}>
          <Avatar character={{ gender: meta.gender, originRegion: meta.region, avatarSeed: meta.avatarSeed, appearance: meta.appearance, age: meta.age } as never} size={52} view="head" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{meta.name}{active ? "  ·  playing now" : ""}</Text>
          <Text style={styles.line} numberOfLines={1}>{line}</Text>
          <Text style={styles.line}>{money(meta.worth)} net worth · saved {ago(meta.updatedAt)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>
      {meta.conflict ? (
        <View style={styles.conflict}>
          <Text style={styles.conflictText}>This life was played on two devices. Which version do you want?</Text>
          <View style={styles.btnRow}>
            <Button label="Keep the one from my account" size="sm" variant="secondary" onPress={() => { void resolveConflict(meta.id, "cloud"); }} />
            <Button label="Keep this device's" size="sm" variant="secondary" onPress={() => { void resolveConflict(meta.id, "local"); }} />
          </View>
        </View>
      ) : null}
      {confirm ? (
        <View style={styles.btnRow}>
          <Button label="Delete for good" icon="trash" size="sm" variant="danger" onPress={() => { void deleteLife(meta.id); }} />
          <Button label="Keep it" size="sm" variant="ghost" onPress={() => setConfirm(false)} />
        </View>
      ) : (
        <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} onPress={() => setConfirm(true)} style={styles.del}>
          <Ionicons name="trash-outline" size={14} color={colors.textMuted} />
          <Text style={styles.delText}>Delete</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Every life you've started, side by side, with the state of the cloud. `onOpened` runs after a life is opened. */
export default function LivesPanel({ onOpened }: { onOpened?: () => void }) {
  const index = useSlots((s) => s.index);
  const openLife = useGameStore((s) => s.openLife);
  const [err, setErr] = useState<string | null>(null);
  const slots = [...index.slots].sort((a, b) => (b.id === index.active ? 1 : 0) - (a.id === index.active ? 1 : 0) || b.updatedAt - a.updatedAt);
  const open = async (id: string) => {
    if (id === index.active) { onOpened?.(); return; }
    const r = await openLife(id);
    if (!r.ok) setErr(r.error ?? "Couldn't open that life.");
    else { setErr(null); onOpened?.(); }
  };
  return (
    <View>
      <CloudRow />
      {err ? <Text style={[styles.cloudText, { color: colors.danger, marginBottom: spacing.sm }]}>{err}</Text> : null}
      {slots.length === 0 ? <Text style={styles.empty}>No lives yet. Start one and it will be kept here automatically.</Text> : null}
      {slots.map((m) => <SlotCard key={m.id} meta={m} active={m.id === index.active} onOpen={open} />)}
      <Text style={styles.count}>{slots.length} of {MAX_SLOTS} lives{cloudPossible() ? "" : " on this device"}. Every life saves itself as you play.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cloud: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radii.md, borderWidth: 1, borderColor: colors.hairline, padding: spacing.md, marginBottom: spacing.md },
  cloudText: { flex: 1, color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.sm, lineHeight: fontSize.sm * 1.4 },
  sync: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.pill, backgroundColor: colors.surfaceRaised },
  syncText: { color: colors.primary, fontFamily: fonts.semiBold, fontSize: fontSize.sm },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.hairline, padding: spacing.md, marginBottom: spacing.sm },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  face: { width: 56, height: 56, borderRadius: 28, overflow: "hidden", backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" },
  name: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.base },
  line: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.sm, marginTop: 1 },
  conflict: { marginTop: spacing.sm, padding: spacing.sm, borderRadius: radii.md, backgroundColor: colors.surfaceRaised },
  conflictText: { color: colors.gold, fontFamily: fonts.semiBold, fontSize: fontSize.sm, marginBottom: spacing.sm },
  btnRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  del: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-end", paddingTop: spacing.sm },
  delText: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs },
  empty: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.sm, marginBottom: spacing.md },
  count: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.xs, textAlign: "center", marginTop: spacing.sm },
});
