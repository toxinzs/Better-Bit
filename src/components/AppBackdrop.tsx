import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors } from "../theme";

// The soft light every screen sits on: a deep base colour with two large glows (one tinted by the
// life stage, one by the theme's accent) so flat panels read as floating over something. It is
// painted once, behind everything, and never animates, so it costs nothing.
export default function AppBackdrop({ tint }: { tint?: string }) {
  const dark = colors.mode === "dark";
  const a = tint ?? colors.gradLife;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="bgA" cx="12%" cy="0%" rx="85%" ry="55%" fx="12%" fy="0%">
            <Stop offset="0" stopColor={a} stopOpacity={dark ? 0.55 : 0.5} />
            <Stop offset="1" stopColor={a} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="bgB" cx="105%" cy="62%" rx="70%" ry="45%" fx="105%" fy="62%">
            <Stop offset="0" stopColor={colors.primary} stopOpacity={dark ? 0.13 : 0.12} />
            <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="bgC" cx="0%" cy="100%" rx="80%" ry="40%" fx="0%" fy="100%">
            <Stop offset="0" stopColor={colors.looks} stopOpacity={dark ? 0.1 : 0.08} />
            <Stop offset="1" stopColor={colors.looks} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={colors.background} />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bgA)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bgB)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bgC)" />
      </Svg>
    </View>
  );
}

// A short fade at the bottom edge of scrolling content, so lists glide under the dock instead of
// being sliced off by it.
export function BottomFade({ height = 26 }: { height?: number }) {
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height }} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="bfade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.background} stopOpacity={0.92} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#bfade)" />
      </Svg>
    </View>
  );
}
