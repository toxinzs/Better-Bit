import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { colors } from "../theme";
import { Appearance, Character, Gender, RegionKey, RelationType } from "../types";
import { EYE_COLORS, appearanceFromSeed } from "../data/appearance";
import { BODY_FRAME, FigureState, FigureView, figure, figureBox } from "../avatar/figure";

// The avatar is one full-body figure (src/avatar/figure.ts) drawn from separate layers, framed
// three ways: "body" (Life scene, customizer), "bust" (head and shoulders - the default, what
// the old round portrait was) and "head". What you wear follows what you do: scrubs at the
// hospital, a hi-vis vest on a site, a suit in an office, a school bag at school, an orange
// jumpsuit inside. Everything is derived from the saved appearance + the life, so nothing new
// needs saving and old saves just look better.

// The face reacts to how the character is doing.
export type Mood = "happy" | "neutral" | "sad";
export function moodFor(happiness: number): Mood {
  return happiness >= 60 ? "happy" : happiness >= 32 ? "neutral" : "sad";
}

const SHIRT_COLORS = ["#4d9fef", "#2ecc71", "#f5b942", "#b370e0", "#ef5b5b", "#3fb8af", "#e67e22", "#7f8c8d"];

type AvatarChar = Pick<Character, "gender" | "originRegion" | "avatarSeed"> &
  Partial<Pick<Character, "appearance" | "age" | "stats" | "job" | "inJail" | "educationStage" | "inCollege" | "higher" | "retired" | "social">>;

type Outfit = { kind: string; color: string; headwear?: FigureState["headwear"] };

function outfitFor(c: AvatarChar, base: string, seed: number, ap: Appearance): Outfit {
  const age = c.age ?? 25;
  const mine = ap.outfit ? { kind: ap.outfit, color: ap.outfitColor ?? base } : null;
  if (c.inJail) return { kind: "jumpsuit", color: "#f0861a" };
  if (age <= 3) return { kind: "onesie", color: ["#ffd6e0", "#cfe8ff", "#e4f5d0", "#fff1c1"][seed % 4] };
  const field = c.job?.field;
  if (c.job && age >= 16) {
    switch (field) {
      case "Healthcare": return { kind: "scrubs", color: "#2fb8ac" };
      case "Food & Hospitality": return { kind: "apron", color: base };
      case "Outdoors & Trades":
      case "Logistics": return { kind: "hivis", color: "#556270" };
      case "Public Service": return { kind: "uniform", color: "#2c3e75" };
      case "Tech": return { kind: "lanyard", color: "#6b7a99" };
      case "Creative & Media": return { kind: "tee", color: base, headwear: "headphones" };
      case "Education & Care": return { kind: "cardigan", color: "#b98a5e" };
      case "Retail & Service": return { kind: "tee", color: "#3d7fd1" };
      default: return { kind: "suit", color: "#2f3a4d" };
    }
  }
  if (age >= 5 && age <= 17 && ["elementary", "middle", "high"].includes(c.educationStage ?? "")) return { kind: "school", color: base };
  if (c.inCollege || c.higher) return { kind: "hoodie", color: "#7a6bb0" };
  if (age >= 16 && (c.social?.fame ?? 0) >= 20) return { ...(mine ?? { kind: "tee", color: base }), headwear: "headphones" };
  if (mine) return mine;
  if (age >= 65) return { kind: "cardigan", color: "#a8896a" };
  if (c.gender === "female" && seed % 3 === 0) return { kind: "dress", color: base };
  return { kind: "tee", color: base };
}

export function figureStateFor(character: AvatarChar, mood: Mood = "happy", blink = false): FigureState {
  const seed = character.avatarSeed ?? 0;
  const ap = character.appearance ?? appearanceFromSeed(seed, character.gender, character.originRegion);
  const age = character.age ?? 25;
  const base = SHIRT_COLORS[Math.floor(seed / 5) % SHIRT_COLORS.length];
  const outfit = outfitFor(character, base, Math.abs(seed), ap);
  const style = ap.balding > 0 && age >= ap.balding ? "balding" : ap.hairStyle;
  return {
    age,
    build: ap.build,
    height: ap.height,
    skin: ap.skin,
    hairStyle: style,
    hairColor: ap.hairColor,
    eye: EYE_COLORS[ap.eyes]?.hex ?? "#5a3a22",
    facial: age >= 16 ? ap.facialHair : "none",
    glasses: ap.glasses ? (ap.glassesStyle ?? "round") : "none",
    headwear: outfit.headwear ?? (age >= 4 ? ap.headwear ?? "none" : "none"),
    expr: mood,
    freckles: ap.freckles,
    outfit: outfit.kind,
    outfitColor: outfit.color,
    blink,
    tired: (character.stats?.health ?? 80) < 40,
  };
}

// The signature: a thin sticker outline (cream at night, ink by day) and, at night, a warm rim of
// lamplight. Only the big full-figure views get it, so list avatars stay cheap and the eye lands on
// the person first.
export function outlineFilter(): string {
  const night = colors.mode === "dark";
  const line = night ? colors.paper : colors.ink;
  const glow = night
    ? `<feGaussianBlur in="SourceAlpha" stdDeviation="7" result="gb"/><feFlood flood-color="${colors.primary}" flood-opacity="0.4"/><feComposite in2="gb" operator="in" result="gl"/>`
    : "";
  return `<defs><filter id="bbol" filterUnits="userSpaceOnUse" x="-100" y="-340" width="200" height="360">${glow}<feMorphology in="SourceAlpha" operator="dilate" radius="2.3" result="di"/><feFlood flood-color="${line}"/><feComposite in2="di" operator="in" result="ol"/><feMerge>${night ? '<feMergeNode in="gl"/>' : ""}<feMergeNode in="ol"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
}

export function figureXml(state: FigureState, view: FigureView, outline = view === "body" || view === "fit"): string {
  const inner = figure(state);
  const body = outline ? `${outlineFilter()}<g filter="url(#bbol)">${inner}</g>` : inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${figureBox(state, view)}">${body}</svg>`;
}

const FIT_RATIO = 0.62; // width / height of the tight "fit" crop
const BODY_RATIO = BODY_FRAME.w / BODY_FRAME.h;

export default function Avatar({
  character,
  size = 64,
  ring,
  mood = "happy",
  blink = false,
  view = "bust",
  state: stateOverride,
}: {
  character: AvatarChar;
  size?: number; // pixels: the square side for bust/head, the height for body
  ring?: string;
  mood?: Mood;
  blink?: boolean;
  view?: FigureView;
  state?: FigureState; // draw exactly this (the customizer's live preview)
}) {
  const st = stateOverride ?? figureStateFor(character, mood, blink);
  const key = JSON.stringify(st) + view;
  const xml = useMemo(() => figureXml(st, view), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = view === "body" ? Math.round(size * BODY_RATIO) : view === "fit" ? Math.round(size * FIT_RATIO) : size;
  return (
    <View style={[{ width: w, height: size }, ring && (view === "bust" || view === "head") ? { borderRadius: size / 2, borderWidth: 2, borderColor: ring, overflow: "hidden" } : null]}>
      <SvgXml xml={xml} width={w} height={size} />
    </View>
  );
}

// Blinks every few seconds - used by the big hero avatars only (small ones stay still and cheap).
export function useBlink(on = true): boolean {
  const [b, setB] = useState(false);
  useEffect(() => {
    if (!on) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setB(true);
        t = setTimeout(() => { setB(false); loop(); }, 130);
      }, 2600 + Math.random() * 2600);
    };
    loop();
    return () => clearTimeout(t);
  }, [on]);
  return b;
}

function hash(str: string): number {
  let h = 7;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

// Avatars for everyone who isn't the player - derived from their name and
// role so the same person always looks the same, with no extra saved data.
export function PersonAvatar({
  name,
  id,
  type,
  gender: knownGender,
  region,
  age,
  size = 40,
  view,
}: {
  name: string;
  id?: string;
  type: RelationType;
  gender?: Gender;
  region?: RegionKey;
  age?: number;
  size?: number;
  view?: "body" | "fit" | "bust" | "head";
}) {
  // seeded by id when we have it, so renaming (a newborn getting a real
  // name) never changes someone's face
  const h = hash(id ?? name);
  const gender: Gender =
    knownGender ??
    (type === "mother" ? "female" : type === "father" ? "male" : (["female", "male", "nonbinary"] as Gender[])[h % 3]);
  return <Avatar character={{ gender, originRegion: region, avatarSeed: h % 999983, age }} size={size} view={view} />;
}
