import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import ModalBase from "./ModalBase";
import { FadeInUp } from "../motion";
import GradientBg from "./GradientBg";
import { Glow } from "./AppBackdrop";
import { colors, fonts, fontSize, radii, spacing } from "../theme";
import { Notice } from "../types";

const TONE: Record<Notice["tone"], { color: string; label: string }> = {
  good: { color: colors.primary, label: "GOOD NEWS" },
  bad: { color: colors.danger, label: "BAD NEWS" },
  warn: { color: colors.gold, label: "HEADS UP" },
  info: { color: colors.smarts, label: "NEWS" },
};

// A big thing happened: say so plainly, on its own, so it can't be missed.
export default function NoticeModal({ notice, remaining, onClose }: { notice: Notice; remaining: number; onClose: () => void }) {
  const t = TONE[notice.tone];
  return (
    <ModalBase>
      <View style={styles.center}>
        <View style={styles.iconStage}>
          <Glow color={t.color} size={190} opacity={0.35} style={styles.iconGlow} />
          <View style={[styles.iconWrap, { backgroundColor: t.color + "1f", borderColor: t.color + "66" }]}>
            <View style={[styles.iconInner, { backgroundColor: t.color + "2e" }]}>
              <Ionicons name={notice.icon as keyof typeof Ionicons.glyphMap} size={32} color={t.color} />
            </View>
          </View>
        </View>
        <Text style={[styles.kicker, { color: t.color }]}>{t.label}</Text>
        <FadeInUp delay={80} distance={8}>
          <Text style={styles.title}>{notice.title}</Text>
        </FadeInUp>
        <FadeInUp delay={200} distance={8}>
          <Text style={styles.text}>{notice.text}</Text>
        </FadeInUp>
      </View>
      <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} onPress={onClose}>
        <GradientBg id={`nb-${notice.id}`} from={t.color} to={t.color + "bb"} radius={radii.lg} vertical style={[styles.btn, { shadowColor: t.color }]}>
          <View style={styles.sheen} pointerEvents="none" />
          <Text style={styles.btnText}>{remaining > 0 ? `Next  ·  ${remaining} more` : "Continue"}</Text>
        </GradientBg>
      </TouchableOpacity>
    </ModalBase>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", marginBottom: spacing.lg },
  iconStage: { width: 96, height: 96, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  iconGlow: { position: "absolute" },
  iconWrap: { width: 84, height: 84, borderRadius: 42, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  iconInner: { width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center" },
  kicker: { fontFamily: fonts.bold, fontSize: fontSize.xs, letterSpacing: 1.5, marginBottom: 4 },
  title: { color: colors.textPrimary, fontFamily: fonts.extraBold, fontSize: fontSize.xl, textAlign: "center", marginBottom: spacing.sm },
  text: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.base, lineHeight: 23, textAlign: "center" },
  btn: { paddingVertical: 15, alignItems: "center", shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  sheen: { position: "absolute", top: 0, left: 0, right: 0, height: "46%", backgroundColor: "rgba(255,255,255,0.14)" },
  btnText: { color: "#0b1220", fontFamily: fonts.extraBold, fontSize: fontSize.base, letterSpacing: 0.3 },
});
