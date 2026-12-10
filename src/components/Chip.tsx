import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, fonts, fontSize, radii } from "../theme";

export default function Chip({ label, color = colors.textSecondary }: { label: string; color?: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: color + "1c", borderColor: color + "40" }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  text: { fontFamily: fonts.extraBold, fontSize: fontSize.xs, letterSpacing: 0.4 },
});
