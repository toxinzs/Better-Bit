import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import { colors, fonts, fontSize } from "../theme";

// Net worth over your life: a line with a soft fill, a dashed zero line when you've been in debt,
// and a dot on today.
export default function NetWorthChart({ points, color = colors.primary, height = 74 }: { points: { age: number; nw: number }[]; color?: string; height?: number }) {
  if (points.length < 2) return <Text style={styles.note}>Your net worth graph starts after your first full year.</Text>;
  const W = 300;
  const H = 80;
  const pad = 6;
  const vals = points.map((p) => p.nw);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(1, ...vals);
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - pad * 2);
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.nw).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${y(Math.max(lo, 0)).toFixed(1)} L${x(0).toFixed(1)} ${y(Math.max(lo, 0)).toFixed(1)} Z`;
  const last = points[points.length - 1];
  const dotX = (x(points.length - 1) / W) * 100;
  const dotY = (y(last.nw) / H) * 100;
  return (
    <View>
      <View style={{ height }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="nwfill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.18} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {lo < 0 ? <Line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 4" opacity={0.6} /> : null}
          <Path d={area} fill="url(#nwfill)" />
          <Path d={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
        <View pointerEvents="none" style={[styles.dot, { left: `${dotX}%`, top: `${dotY}%`, backgroundColor: color }]} />
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>Age {points[0].age}</Text>
        <Text style={styles.axisText}>Age {last.age}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.sm, marginTop: 8 },
  dot: { position: "absolute", width: 8, height: 8, borderRadius: 4, marginLeft: -4, marginTop: -4, borderWidth: 2, borderColor: colors.background },
  axis: { flexDirection: "row", justifyContent: "space-between", marginTop: 2 },
  axisText: { color: colors.textMuted, fontFamily: fonts.light, fontSize: fontSize.xs, letterSpacing: 1 },
});
