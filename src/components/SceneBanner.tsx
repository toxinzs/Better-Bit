import React from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { settings } from "../settings";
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
  // the photo is placed on the table: it drops in a little askew and settles at its resting tilt
  const v = React.useRef(new Animated.Value(settings.reduceMotion ? 1 : 0)).current;
  React.useEffect(() => {
    if (settings.reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration: 620, delay: 120, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [v]);
  return (
    <View style={styles.wrap}>
      <Animated.View
        style={[
          styles.card,
          {
            opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
            transform: [
              { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-26, 0] }) },
              { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) },
              { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ["7deg", "-2deg"] }) },
            ],
          },
        ]}
      >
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
      </Animated.View>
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
