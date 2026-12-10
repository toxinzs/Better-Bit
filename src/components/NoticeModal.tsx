import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ModalBase from "./ModalBase";
import { FadeInUp } from "../motion";
import Button from "./Button";
import { colors, fonts, fontSize, spacing } from "../theme";
import { Notice } from "../types";

const TONE: Record<Notice["tone"], { color: string; label: string }> = {
  good: { color: colors.mint, label: "GOOD NEWS" },
  bad: { color: colors.ember, label: "BAD NEWS" },
  warn: { color: colors.gold, label: "HEADS UP" },
  info: { color: colors.sky, label: "NEWS" },
};

// A big thing happened: say so plainly, on its own, so it can't be missed.
export default function NoticeModal({ notice, remaining, onClose }: { notice: Notice; remaining: number; onClose: () => void }) {
  const t = TONE[notice.tone];
  return (
    <ModalBase>
      <View style={styles.center}>
        <View style={[styles.iconWrap, { borderColor: t.color + "88" }]}>
          <Ionicons name={notice.icon as keyof typeof Ionicons.glyphMap} size={28} color={t.color} />
        </View>
        <View style={styles.kickerRow}>
          <View style={[styles.dot, { backgroundColor: t.color }]} />
          <Text style={styles.kicker}>{t.label}</Text>
        </View>
        <FadeInUp delay={80} distance={8}>
          <Text style={styles.title}>{notice.title}</Text>
        </FadeInUp>
        <FadeInUp delay={200} distance={8}>
          <Text style={styles.text}>{notice.text}</Text>
        </FadeInUp>
      </View>
      <Button label={remaining > 0 ? `Next · ${remaining} more` : "Continue"} variant="primary" onPress={onClose} />
    </ModalBase>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", marginBottom: spacing.lg },
  iconWrap: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", borderWidth: 1, marginBottom: spacing.md },
  kickerRow: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  kicker: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 3 },
  title: { color: colors.textPrimary, fontFamily: fonts.story, fontSize: 26, textAlign: "center", marginBottom: spacing.sm },
  text: { color: colors.textSecondary, fontFamily: fonts.regular, fontSize: fontSize.base, lineHeight: 23, textAlign: "center" },
});
