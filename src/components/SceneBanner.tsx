import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import GradientBg from "./GradientBg";
import { Grain } from "./AppBackdrop";
import { Scene } from "../data/eventScenes";
import { colors, fonts, fontSize, mixColors, spacing } from "../theme";
import { slipText } from "./Slip";

// The memory card at the top of a life-event popup: a polaroid. One photo (a dusk wash in the
// moment's colour with its icon), one caption, a strip of tape. It is the only place a polaroid
// is used, so an event always reads as "something to remember".
let uid = 0;
export default function SceneBanner({ scene, age }: { scene: Scene; age: number }) {
  const id = React.useRef(`scene-${uid++}`).current;
  const from = mixColors(colors.ink, scene.color, 0.5);
  const to = mixColors(colors.ink, scene.color, 0.12);
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={[styles.tape, { backgroundColor: scene.color }]} />
        <GradientBg id={id} from={from} to={to} radius={6} vertical style={styles.photo}>
          <Grain />
          <Ionicons name={scene.icon as keyof typeof Ionicons.glyphMap} size={44} color={colors.paper} style={styles.icon} />
        </GradientBg>
        <View style={styles.caption}>
          <Text style={styles.label} numberOfLines={1}>
            {scene.label}
          </Text>
          <Text style={styles.age}>Age {age}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginBottom: spacing.lg, marginTop: spacing.xs },
  card: {
    width: 220,
    backgroundColor: colors.paper,
    padding: 9,
    paddingBottom: 8,
    borderRadius: 4,
    transform: [{ rotate: "-2deg" }],
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  tape: {
    position: "absolute",
    top: -9,
    alignSelf: "center",
    width: 58,
    height: 16,
    opacity: 0.85,
    transform: [{ rotate: "3deg" }],
    zIndex: 2,
  },
  photo: { height: 96, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  icon: { opacity: 0.9 },
  caption: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingTop: 8, paddingHorizontal: 2 },
  label: { flex: 1, color: slipText.ink, fontFamily: fonts.story, fontSize: fontSize.base },
  age: { color: slipText.dim, fontFamily: fonts.light, fontSize: fontSize.sm, letterSpacing: 1 },
});
