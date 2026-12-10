import React, { useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import Avatar, { figureStateFor, figureXml } from "./Avatar";
import { FigureState } from "../avatar/figure";
import { Appearance, Gender, RegionKey } from "../types";
import {
  BUILDS, EVERYDAY_OUTFITS, EYE_COLORS, FACIAL_HAIR, FUN_HAIR_COLORS, GLASSES_STYLES, HAIR_COLORS, HAIR_COLOR_NAMES,
  HAIR_STYLES, HEADWEAR, HEIGHTS, OUTFIT_COLORS, SKIN_TONES, appearanceFromSeed,
} from "../data/appearance";
import { stageTint } from "../data/stageTint";
import { Glow } from "./AppBackdrop";
import { colors, fonts, fontSize, mixColors, radii, spacing } from "../theme";

// The character creator: a pinned full-body stage on top, age chips under it, and tabs of
// picture tiles - every tile is a tiny version of YOUR character wearing that option, so you
// pick by looking, not by reading. Changes apply instantly; Undo steps back.

type TabKey = "face" | "hair" | "body" | "clothes" | "extras";
const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "face", label: "Face", icon: "happy" },
  { key: "hair", label: "Hair", icon: "cut" },
  { key: "body", label: "Body", icon: "body" },
  { key: "clothes", label: "Clothes", icon: "shirt" },
  { key: "extras", label: "Extras", icon: "glasses" },
];
const AGES: [number, string][] = [[1, "Baby"], [8, "Child"], [16, "Teen"], [30, "Adult"], [55, "Middle age"], [80, "Elder"]];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

type Base = { gender: Gender; region: RegionKey; seed: number };

export default function Customizer({
  appearance,
  onChange,
  onReset,
  gender,
  region,
  seed,
  previewAge,
  onPreviewAge,
}: {
  appearance: Appearance;
  onChange: (next: Appearance) => void;
  onReset: () => void; // roll a whole new look
  gender: Gender;
  region: RegionKey;
  seed: number;
  previewAge: number;
  onPreviewAge: (age: number) => void;
}) {
  const [tab, setTab] = useState<TabKey>("face");
  const history = useRef<Appearance[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const base: Base = { gender, region, seed };
  const tint = stageTint(previewAge);

  const apply = (patch: Partial<Appearance>) => {
    history.current.push(appearance);
    if (history.current.length > 30) history.current.shift();
    setCanUndo(true);
    onChange({ ...appearance, ...patch });
  };
  const undo = () => {
    const prev = history.current.pop();
    if (prev) onChange(prev);
    setCanUndo(history.current.length > 0);
  };

  // what a tile shows: the current look with one option swapped in, at a grown-up age
  const tileState = (over: Partial<FigureState>, ap: Appearance = appearance): FigureState => ({
    ...figureStateFor({ gender, originRegion: region, avatarSeed: seed, appearance: ap, age: 30 }, "happy"),
    ...over,
  });

  const stageChar = { gender, originRegion: region, avatarSeed: seed, appearance, age: previewAge };

  return (
    <View style={styles.wrap}>
      <View style={styles.stage}>
        <Glow color={colors.primary} size={330} opacity={colors.mode === "dark" ? 0.16 : 0.22} style={{ top: -50 }} />
        <View style={styles.stageBtns}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Undo" disabled={!canUndo} activeOpacity={0.7} style={[styles.stageBtn, !canUndo && { opacity: 0.4 }]} onPress={undo}>
            <Ionicons name="arrow-undo" size={15} color={colors.textPrimary} />
            <Text style={styles.stageBtnText}>Undo</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Randomise look" activeOpacity={0.7} style={styles.stageBtn} onPress={() => { history.current.push(appearance); setCanUndo(true); onReset(); }}>
            <Ionicons name="dice" size={15} color={colors.primary} />
            <Text style={styles.stageBtnText}>Randomise</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.figure}>
          <Avatar character={stageChar} view="body" size={244} mood="happy" />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.agesScroll} contentContainerStyle={styles.ages}>
        {AGES.map(([a, label]) => (
          <TouchableOpacity key={a} accessibilityRole="button" activeOpacity={0.75} style={[styles.ageChip, previewAge === a && { backgroundColor: tint, borderColor: tint }]} onPress={() => onPreviewAge(a)}>
            <Text style={[styles.ageChipText, previewAge === a && { color: "#0a0d1c" }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} accessibilityRole="button" activeOpacity={0.75} style={[styles.tab, tab === t.key && styles.tabOn]} onPress={() => setTab(t.key)}>
            <Ionicons name={t.icon} size={16} color={tab === t.key ? colors.primary : colors.textMuted} />
            <Text style={[styles.tabText, tab === t.key && { color: colors.textPrimary }]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.panel} showsVerticalScrollIndicator={false}>
        {tab === "face" && (
          <>
            <Label text="Skin tone" />
            <Swatches colors_={SKIN_TONES} value={appearance.skin} onPick={(c) => apply({ skin: c })} name={(c) => `Skin ${c}`} />
            <Label text="Eye colour" value={EYE_COLORS[appearance.eyes]?.label} />
            <Swatches colors_={Object.values(EYE_COLORS).map((v) => v.hex)} value={EYE_COLORS[appearance.eyes]?.hex} onPick={(c) => apply({ eyes: Object.keys(EYE_COLORS).find((k) => EYE_COLORS[k].hex === c) ?? "brown" })} name={(c) => `Eyes ${c}`} />
            <Label text="Freckles" />
            <Grid>
              {[false, true].map((f) => (
                <Tile key={String(f)} label={f ? "Freckles" : "None"} on={!!appearance.freckles === f} xml={figureXml(tileState({ freckles: f }), "head")} onPress={() => apply({ freckles: f })} />
              ))}
            </Grid>
          </>
        )}

        {tab === "hair" && (
          <>
            <Label text="Hairstyle" value={HAIR_STYLES.find((h) => h.key === appearance.hairStyle)?.label} />
            <Grid>
              {HAIR_STYLES.map((h) => (
                <Tile key={h.key} label={h.label} on={appearance.hairStyle === h.key} xml={figureXml(tileState({ hairStyle: h.key }), "head")} onPress={() => apply({ hairStyle: h.key, balding: 0 })} />
              ))}
            </Grid>
            <Label text="Hair colour" value={HAIR_COLOR_NAMES[appearance.hairColor]} />
            <Swatches colors_={[...HAIR_COLORS, ...FUN_HAIR_COLORS]} value={appearance.hairColor} onPick={(c) => apply({ hairColor: c })} name={(c) => HAIR_COLOR_NAMES[c] ?? c} />
            <Label text="Facial hair" value="shows from 16" />
            <Grid>
              {FACIAL_HAIR.map((f) => (
                <Tile key={f.key} label={f.label} on={appearance.facialHair === f.key} xml={figureXml(tileState({ facial: f.key }), "head")} onPress={() => apply({ facialHair: f.key })} />
              ))}
            </Grid>
          </>
        )}

        {tab === "body" && (
          <>
            <Label text="Build" value={cap(appearance.build)} />
            <Grid>
              {BUILDS.map((b) => (
                <Tile key={b} label={cap(b)} tall on={appearance.build === b} xml={figureXml(tileState({ build: b }), "body")} onPress={() => apply({ build: b })} />
              ))}
            </Grid>
            <Label text="Height" value={cap(appearance.height)} />
            <Grid>
              {HEIGHTS.map((h) => (
                <Tile key={h} label={cap(h)} tall on={appearance.height === h} xml={figureXml(tileState({ height: h }), "body")} onPress={() => apply({ height: h })} />
              ))}
            </Grid>
          </>
        )}

        {tab === "clothes" && (
          <>
            <Label text="Everyday clothes" value={EVERYDAY_OUTFITS.find((o) => o.key === (appearance.outfit ?? ""))?.label ?? "Chosen for you"} />
            <Grid>
              {EVERYDAY_OUTFITS.map((o) => (
                <Tile key={o.key} label={o.label} tall on={appearance.outfit === o.key} xml={figureXml(tileState({ outfit: o.key, outfitColor: appearance.outfitColor ?? OUTFIT_COLORS[0] }), "body")} onPress={() => apply({ outfit: o.key, outfitColor: appearance.outfitColor ?? OUTFIT_COLORS[0] })} />
              ))}
            </Grid>
            <Label text="Colour" />
            <Swatches colors_={OUTFIT_COLORS} value={appearance.outfitColor} onPick={(c) => apply({ outfitColor: c, outfit: appearance.outfit ?? "tee" })} name={(c) => `Colour ${c}`} />
            <Text style={styles.note}>At work and at school you'll wear what the job or the school needs. This is what you wear the rest of the time.</Text>
          </>
        )}

        {tab === "extras" && (
          <>
            <Label text="Glasses" />
            <Grid>
              {GLASSES_STYLES.map((g) => {
                const on = g.key === "none" ? !appearance.glasses : appearance.glasses && (appearance.glassesStyle ?? "round") === g.key;
                return (
                  <Tile key={g.key} label={g.label} on={on} xml={figureXml(tileState({ glasses: g.key }), "head")} onPress={() => apply(g.key === "none" ? { glasses: false } : { glasses: true, glassesStyle: g.key })} />
                );
              })}
            </Grid>
            <Label text="Headwear" />
            <Grid>
              {HEADWEAR.map((h) => (
                <Tile key={h.key} label={h.label} on={(appearance.headwear ?? "none") === h.key} xml={figureXml(tileState({ headwear: h.key, outfitColor: appearance.outfitColor ?? OUTFIT_COLORS[0] }), "head")} onPress={() => apply({ headwear: h.key })} />
              ))}
            </Grid>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Label({ text, value }: { text: string; value?: string }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{text}</Text>
      {value ? <Text style={styles.labelValue}>{value}</Text> : null}
    </View>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

function Tile({ label, xml, on, onPress, tall = false }: { label: string; xml: string; on: boolean; onPress: () => void; tall?: boolean }) {
  const memo = useMemo(() => xml, [xml]);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} activeOpacity={0.8} onPress={onPress} style={[styles.tile, tall && styles.tileTall, on && styles.tileOn]}>
      <SvgXml xml={memo} width={tall ? 50 : 62} height={tall ? 98 : 62} />
      <Text style={[styles.tileLabel, on && { color: colors.textPrimary }]} numberOfLines={1}>{label}</Text>
      {on ? (
        <View style={styles.tick}>
          <Ionicons name="checkmark" size={11} color={colors.primaryText} />
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

function Swatches({ colors_, value, onPick, name }: { colors_: string[]; value?: string; onPick: (c: string) => void; name: (c: string) => string; onPress_?: undefined }) {
  return (
    <View style={styles.swatches}>
      {colors_.map((c) => (
        <TouchableOpacity key={c} accessibilityRole="button" accessibilityLabel={name(c)} activeOpacity={0.8} onPress={() => onPick(c)} style={[styles.swatchRing, value === c && { borderColor: colors.primary }]}>
          <View style={[styles.swatch, { backgroundColor: c }]}>{value === c ? <Ionicons name="checkmark" size={15} color="#fff" /> : null}</View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// re-export for the start screen's random look
export { appearanceFromSeed };

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  stage: {
    height: 256,
    marginHorizontal: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  stageBtns: { position: "absolute", top: 10, left: 10, right: 10, flexDirection: "row", justifyContent: "space-between", zIndex: 2 },
  stageBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.glassStrong, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.hairline, paddingHorizontal: 12, paddingVertical: 7 },
  stageBtnText: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.sm },
  figure: { paddingBottom: 6 },
  agesScroll: { flexGrow: 0, marginTop: spacing.md },
  ages: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  ageChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radii.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.hairline },
  ageChipText: { color: colors.textSecondary, fontFamily: fonts.bold, fontSize: fontSize.md },
  tabs: { flexDirection: "row", marginTop: spacing.md, marginHorizontal: spacing.lg, backgroundColor: colors.glass, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.hairline, padding: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: radii.md, gap: 2 },
  tabOn: { backgroundColor: colors.glassStrong },
  tabText: { color: colors.textMuted, fontFamily: fonts.bold, fontSize: 11 },
  panel: { padding: spacing.lg, paddingBottom: spacing.xxl },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: spacing.md, marginBottom: spacing.sm },
  label: { color: colors.textMuted, fontFamily: fonts.semiBold, fontSize: fontSize.xs, letterSpacing: 1.5, textTransform: "uppercase" },
  labelValue: { color: colors.textPrimary, fontFamily: fonts.bold, fontSize: fontSize.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tile: {
    width: "23.4%",
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: radii.lg,
    backgroundColor: colors.glass,
    borderWidth: 1.5,
    borderColor: colors.hairline,
  },
  tileTall: { paddingTop: 10 },
  tileOn: { borderColor: colors.primary, backgroundColor: colors.primary + "14" },
  tileLabel: { color: colors.textSecondary, fontFamily: fonts.bold, fontSize: 11, marginTop: 3 },
  tick: { position: "absolute", top: 5, right: 5, width: 17, height: 17, borderRadius: 9, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 },
  swatchRing: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  note: { color: colors.textMuted, fontFamily: fonts.regular, fontSize: fontSize.md, lineHeight: 19, marginTop: spacing.md },
});
