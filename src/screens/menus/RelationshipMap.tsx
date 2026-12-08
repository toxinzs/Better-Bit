import React, { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Ellipse, Line } from "react-native-svg";
import { useGameStore } from "../../state/gameStore";
import { useNav } from "../../nav/navStore";
import MenuScreen from "../../nav/MenuScreen";
import Card from "../../components/Card";
import Avatar, { PersonAvatar, moodFor } from "../../components/Avatar";
import { ageOf } from "../../engine/people";
import { stageOf } from "../../engine/bonds";
import { colors, fonts, fontSize, radii, spacing } from "../../theme";
import type { Character, Relationship } from "../../types";

// Your people as a map: you in the middle, the closer the bond the nearer they sit, neighbours
// grouped by who they are (partner, family, friends, work, exes). Dashed lines are rivals and
// people who've drifted or been cut off. Tap anyone to open them.

const GROUP_ORDER: Record<string, number> = { partner: 0, mother: 1, father: 1, sibling: 1, child: 1, grandchild: 1, friend: 2, coworker: 3, ex: 4 };
const MAX_NODES = 22;
const NODE = 44;

type Node = { r: Relationship; x: number; y: number; target: number };

function pickPeople(c: Character): { shown: Relationship[]; total: number } {
  const all = c.relationships.filter((r) => r.alive && !r.hidden && r.type !== "teacher" && r.type !== "classmate" && r.status !== "placed");
  const rank = (r: Relationship) => (r.type === "partner" ? 1000 : 0) + (r.favorite ? 500 : 0) + (["mother", "father", "child", "sibling"].includes(r.type) ? 200 : 0) + (r.rival ? 150 : 0) + r.level;
  const shown = [...all].sort((a, b) => rank(b) - rank(a)).slice(0, MAX_NODES);
  return { shown, total: all.length };
}

const F_MIN = 0.26;

// positions are an ellipse so a tall phone screen gets used: frac 0.26 is right beside you, 1 is the edge
function geometry(W: number, H: number) {
  return { cx: W / 2, cy: H / 2, rx: W / 2 - NODE / 2 - 6, ry: H / 2 - NODE / 2 - 14 };
}

function layout(shown: Relationship[], W: number, H: number): Node[] {
  const { cx, cy, rx, ry } = geometry(W, H);
  const ordered = [...shown].sort((a, b) => (GROUP_ORDER[a.type] ?? 9) - (GROUP_ORDER[b.type] ?? 9) || a.name.localeCompare(b.name));
  const n = ordered.length;
  // distance blends the raw bond with how they rank among the rest, so a map of mostly-close people
  // still fans out instead of bunching up
  const byBond = [...ordered].sort((a, b) => a.level - b.level);
  const pct = (r: Relationship) => (n > 1 ? byBond.indexOf(r) / (n - 1) : 1);
  const nodes: Node[] = ordered.map((r, i) => {
    const ang = -Math.PI / 2 + (2 * Math.PI * (i + 0.5)) / Math.max(1, n);
    const closeness = 0.45 * (r.level / 100) + 0.55 * pct(r);
    const frac = F_MIN + (1 - closeness) * (1 - F_MIN);
    return { r, x: cx + Math.cos(ang) * rx * frac, y: cy + Math.sin(ang) * ry * frac, target: frac };
  });
  // nudge apart, then put each one back on the ring its bond puts it on
  const MIN = NODE + 14;
  for (let it = 0; it < 80; it++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.01) {
          dx = Math.cos(i + j);
          dy = Math.sin(i + j);
          d = 1;
        }
        const push = (MIN - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
    for (const nd of nodes) {
      const ang = Math.atan2((nd.y - cy) / ry, (nd.x - cx) / rx);
      nd.x = cx + Math.cos(ang) * rx * nd.target;
      nd.y = cy + Math.sin(ang) * ry * nd.target;
    }
  }
  return nodes;
}

export function RelationshipMap() {
  const c = useGameStore((s) => s.character);
  const push = useNav((s) => s.push);
  const { width } = useWindowDimensions();
  const W = Math.min(width, 520) - spacing.lg * 2 - 2;
  const H = Math.round(W * 1.3);
  const picked = useMemo(() => (c ? pickPeople(c) : { shown: [], total: 0 }), [c]);
  const nodes = useMemo(() => layout(picked.shown, W, H), [picked, W, H]);
  if (!c) return null;

  const geo = geometry(W, H);
  const { cx, cy } = geo;
  const byId = new Map(nodes.map((n) => [n.r.id, n]));
  // lines between people who are connected to each other
  const ties: [Node, Node][] = [];
  const add = (a?: Node, b?: Node) => a && b && a !== b && ties.push([a, b]);
  const mum = nodes.find((n) => n.r.type === "mother");
  const dad = nodes.find((n) => n.r.type === "father");
  add(mum, dad);
  const partner = nodes.find((n) => n.r.type === "partner");
  for (const n of nodes) {
    if (n.r.type === "child") add(n, partner);
    if (n.r.coParent) add(n, byId.get(n.r.coParent));
  }

  const closest = [...picked.shown].sort((a, b) => b.level - a.level)[0];
  const strained = picked.shown.filter((r) => r.level < 30 || r.rival || r.status === "estranged").length;

  return (
    <MenuScreen title="Relationship map" icon="git-network" color={colors.looks}>
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <View style={{ width: W, height: H, alignSelf: "center" }}>
          <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
            {[0.4, 0.7, 1].map((f) => (
              <Ellipse key={f} cx={cx} cy={cy} rx={geo.rx * f} ry={geo.ry * f} stroke={colors.border} strokeWidth={1} strokeDasharray="3 6" fill="none" opacity={0.7} />
            ))}
            {ties.map(([a, b], i) => (
              <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.textMuted} strokeWidth={1} opacity={0.35} />
            ))}
            {nodes.map((nd) => {
              const stage = stageOf(c, nd.r);
              const dashed = !!nd.r.rival || nd.r.status === "estranged" || nd.r.status === "distant";
              return <Line key={nd.r.id} x1={cx} y1={cy} x2={nd.x} y2={nd.y} stroke={stage.color} strokeWidth={1 + nd.r.level / 40} opacity={dashed ? 0.7 : 0.45} strokeDasharray={dashed ? "5 5" : undefined} strokeLinecap="round" />;
            })}
          </Svg>

          <View pointerEvents="none" style={[styles.center, { left: cx - 29, top: cy - 29 }]}>
            <Avatar character={c} size={52} mood={moodFor(c.stats.happiness)} />
          </View>

          {nodes.map((nd) => {
            const stage = stageOf(c, nd.r);
            return (
              <TouchableOpacity key={nd.r.id} accessibilityRole="button" accessibilityLabel={`${nd.r.name}, ${stage.label}`} activeOpacity={0.8} style={[styles.node, { left: nd.x - 32, top: nd.y - NODE / 2 }]} onPress={() => push("person", { id: nd.r.id })}>
                <View style={[styles.ring, { borderColor: stage.color, width: NODE, height: NODE, borderRadius: NODE / 2 }]}>
                  <PersonAvatar name={nd.r.name} id={nd.r.id} type={nd.r.type} gender={nd.r.gender} region={c.originRegion} age={ageOf(c, nd.r)} size={NODE - 8} />
                </View>
                {nd.r.favorite ? <Ionicons name="star" size={12} color={colors.gold} style={styles.star} /> : null}
                {nd.r.rival ? <Ionicons name="flash" size={12} color={colors.danger} style={styles.star} /> : null}
                <Text style={styles.label} numberOfLines={1}>{nd.r.name.split(" ")[0]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <Card>
        <View style={styles.legend}>
          <Legend color={colors.primary} text="Close" />
          <Legend color={colors.happiness} text="Okay" />
          <Legend color={colors.danger} text="Strained" />
          <Legend color={colors.textMuted} text="Dashed: rival or drifted" dashed />
        </View>
        <Text style={styles.note}>
          {picked.shown.length === 0
            ? "No one here yet."
            : `${picked.total} people in your life${picked.total > picked.shown.length ? ` (the closest ${picked.shown.length} are on the map)` : ""}. ${closest ? `Closest to you: ${closest.name.split(" ")[0]}.` : ""} ${strained > 0 ? `${strained} ${strained === 1 ? "relationship needs" : "relationships need"} attention.` : "Nobody's in trouble."}`}
        </Text>
        <Text style={styles.hint}>The nearer to the middle, the stronger the bond. Tap anyone to open them.</Text>
      </Card>
    </MenuScreen>
  );
}

function Legend({ color, text, dashed }: { color: string; text: string; dashed?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: dashed ? "transparent" : color, borderColor: color, borderStyle: dashed ? "dashed" : "solid" }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: "absolute", width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary, overflow: "hidden" },
  node: { position: "absolute", width: 64, alignItems: "center" },
  ring: { borderWidth: 2.5, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceRaised, overflow: "hidden" },
  star: { position: "absolute", top: -4, right: 8 },
  label: { marginTop: 2, color: colors.textSecondary, fontFamily: fonts.bold, fontSize: 10, textAlign: "center", width: 64 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginBottom: spacing.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 14, height: 8, borderRadius: radii.pill, borderWidth: 1 },
  legendText: { color: colors.textSecondary, fontFamily: fonts.semiBold, fontSize: fontSize.xs },
  note: { color: colors.textPrimary, fontFamily: fonts.regular, fontSize: fontSize.sm },
  hint: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.xs, marginTop: 4 },
});
