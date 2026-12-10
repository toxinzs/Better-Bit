import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, Rect, Stop } from "react-native-svg";
import Avatar, { moodFor } from "./Avatar";
import { settings } from "../settings";
import { Grain } from "./AppBackdrop";
import { colors } from "../theme";
import type { Character, WorldState } from "../types";

// The picture at the top of the Life tab: you, standing in the place your life is in right now.
// The sky moves from sunrise to starlight as you age, the buildings change with what you do (home,
// school, campus, office, hospital, shop, studio, cottage, prison), and the layers slide at
// different speeds as you scroll, so it has depth without being 3D.

const W = 400;
const H = 250;
const SCENE_H = 306; // on-screen height; the drawing is scaled to fill it
const OFF = 74; // the scenery was drawn for a 176-tall frame; it sits OFF lower now so there is room for a full-height figure

type Setting = "home" | "school" | "campus" | "office" | "hospital" | "shop" | "studio" | "cottage" | "prison";

export function settingFor(c: Character): Setting {
  if (c.inJail) return "prison";
  if (c.age < 5) return "home";
  if (["elementary", "middle", "high"].includes(c.educationStage) && !c.job) return "school";
  if (c.inCollege || c.higher) return "campus";
  if (c.job) {
    const f = c.job.field;
    if (f === "Healthcare") return "hospital";
    if (f === "Retail & Service" || f === "Food & Hospitality") return "shop";
    if (f === "Creative & Media" || f === "Tech") return "studio";
    return "office";
  }
  if (c.business) return "shop";
  if ((c.social?.fame ?? 0) >= 15 && (c.social?.channels.length ?? 0) > 0) return "studio";
  if (c.age >= 62) return "cottage";
  return "home";
}

type Sky = { top: string; bottom: string; sun: string; hill: string; hill2: string; ground: string; dark: number; stars: boolean; lights: number; cloud: string };
// A day lit from the side, the whole way through a life: a pink dawn for a child, a gold dusk
// for a young adult, deepening to starlight at the end. Windows are always lit, because the scene
// is always at the warm end of the day.
function skyFor(age: number): Sky {
  const night = colors.mode === "dark";
  if (!night) {
    if (age <= 12) return { top: "#ffd9c4", bottom: "#fff1de", sun: "#ffc27a", hill: "#e8b9c0", hill2: "#d7a3ad", ground: "#c99aa6", dark: 0, stars: false, lights: 0.3, cloud: "#ffffff" };
    if (age <= 29) return { top: "#f6c7b0", bottom: "#ffe9cf", sun: "#ffb45a", hill: "#dba9a4", hill2: "#c89296", ground: "#b98588", dark: 0, stars: false, lights: 0.4, cloud: "#fff4ea" };
    if (age <= 49) return { top: "#e9b4a2", bottom: "#ffe0b8", sun: "#ff9f4a", hill: "#c99a98", hill2: "#b58588", ground: "#a67478", dark: 0.02, stars: false, lights: 0.5, cloud: "#fff0e0" };
    if (age <= 69) return { top: "#d79a9a", bottom: "#ffcf9e", sun: "#f27d3a", hill: "#b28590", hill2: "#9d7381", ground: "#8d6674", dark: 0.05, stars: false, lights: 0.7, cloud: "#ffe3cc" };
    if (age <= 84) return { top: "#b88aa6", bottom: "#f1b394", sun: "#ee8d4a", hill: "#8f7798", hill2: "#7b6688", ground: "#6f5a7c", dark: 0.1, stars: false, lights: 0.9, cloud: "#f4d2d0" };
    return { top: "#7a78b8", bottom: "#d9a5b8", sun: "#fff1d0", hill: "#6a6a9e", hill2: "#59588c", ground: "#4c4a7a", dark: 0.14, stars: true, lights: 1, cloud: "#e6cfe4" };
  }
  if (age <= 12) return { top: "#3a3680", bottom: "#f2a58a", sun: "#ffe0a0", hill: "#4a3f86", hill2: "#352f6c", ground: "#241f4a", dark: 0, stars: false, lights: 0.6, cloud: "#f6c4c8" };
  if (age <= 29) return { top: "#241c4a", bottom: "#c25a62", sun: "#ffc47a", hill: "#34255a", hill2: "#241a46", ground: "#181332", dark: 0, stars: false, lights: 0.8, cloud: "#d98aa0" };
  if (age <= 49) return { top: "#21193f", bottom: "#c4664f", sun: "#ffa95c", hill: "#2f2147", hill2: "#211736", ground: "#171126", dark: 0.04, stars: false, lights: 0.9, cloud: "#c97790" };
  if (age <= 69) return { top: "#1e1638", bottom: "#a8506a", sun: "#ff8f52", hill: "#2a1d42", hill2: "#1e1432", ground: "#150f24", dark: 0.08, stars: false, lights: 1, cloud: "#b06784" };
  if (age <= 84) return { top: "#170f30", bottom: "#7d3f66", sun: "#f0894f", hill: "#241a3e", hill2: "#1a1230", ground: "#120d20", dark: 0.14, stars: true, lights: 1, cloud: "#8d5a86" };
  return { top: "#0b0a1e", bottom: "#33295f", sun: "#f3f0d8", hill: "#1a1636", hill2: "#130f2a", ground: "#0e0b1e", dark: 0.18, stars: true, lights: 1, cloud: "#52467f" };
}

function Windows({ x, y, cols, rows, w = 8, h = 10, gap = 6, lit, on }: { x: number; y: number; cols: number; rows: number; w?: number; h?: number; gap?: number; lit: string; on: number }) {
  const out: React.ReactNode[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const isOn = (r * 7 + c * 3 + Math.round(x)) % 4 < 2 ? on : on * 0.4;
      out.push(<Rect key={`${r}-${c}`} x={x + c * (w + gap)} y={y + r * (h + gap)} width={w} height={h} rx={1.5} fill={lit} opacity={0.25 + 0.7 * isOn} />);
    }
  return <G>{out}</G>;
}

// the main building (and a few props) for each place, drawn on the right and left of the figure
function Place({ kind, sky }: { kind: Setting; sky: Sky }) {
  const lit = "#ffe9a6";
  const on = sky.lights;
  switch (kind) {
    case "home":
      return (
        <G>
          <Polygon points="262,92 310,62 358,92" fill="#b5523b" />
          <Rect x={270} y={92} width={80} height={48} fill="#f0d7b5" />
          <Rect x={300} y={108} width={16} height={32} rx={2} fill="#7a4a35" />
          <Windows x={278} y={100} cols={1} rows={1} w={14} h={14} lit={lit} on={Math.max(on, 0.25)} />
          <Windows x={326} y={100} cols={1} rows={1} w={14} h={14} lit={lit} on={Math.max(on, 0.25)} />
          <Rect x={332} y={72} width={9} height={16} fill="#8d4333" />
          <Rect x={262} y={136} width={96} height={4} fill="#c9b79a" />
          {/* little tree and fence */}
          <Rect x={62} y={104} width={7} height={36} fill="#6b4630" />
          <Circle cx={65} cy={96} r={22} fill="#4f9a55" />
          <Circle cx={52} cy={106} r={14} fill="#5aa860" />
          <Circle cx={80} cy={106} r={14} fill="#468c4c" />
          {[236, 246, 256].map((fx) => <Rect key={fx} x={fx} y={124} width={5} height={16} fill="#fbf4e6" />)}
        </G>
      );
    case "school":
      return (
        <G>
          <Rect x={246} y={80} width={112} height={60} fill="#b4553c" />
          <Rect x={286} y={64} width={32} height={20} fill="#9e4631" />
          <Polygon points="286,64 302,50 318,64" fill="#7d3524" />
          <Circle cx={302} cy={74} r={6} fill="#fff4d6" />
          <Windows x={254} y={90} cols={3} rows={2} w={12} h={12} gap={7} lit={lit} on={Math.max(on, 0.3)} />
          <Windows x={324} y={90} cols={2} rows={2} w={12} h={12} gap={7} lit={lit} on={Math.max(on, 0.3)} />
          <Rect x={292} y={112} width={20} height={28} rx={2} fill="#5a2f22" />
          <Rect x={366} y={50} width={3} height={90} fill="#d6d6d6" />
          <Polygon points="369,52 388,58 369,66" fill="#ff5d5d" />
          {/* playground */}
          <Rect x={40} y={104} width={3} height={36} fill="#cfd4dc" />
          <Rect x={86} y={104} width={3} height={36} fill="#cfd4dc" />
          <Rect x={40} y={104} width={49} height={3} fill="#cfd4dc" />
          <Rect x={55} y={107} width={1.5} height={22} fill="#e5e8ee" />
          <Rect x={70} y={107} width={1.5} height={22} fill="#e5e8ee" />
          <Rect x={52} y={128} width={9} height={3} rx={1} fill="#ff9f43" />
          <Rect x={67} y={128} width={9} height={3} rx={1} fill="#54a0ff" />
        </G>
      );
    case "campus":
      return (
        <G>
          <Rect x={236} y={88} width={128} height={52} fill="#cdbfa6" />
          <Polygon points="230,88 300,66 370,88" fill="#b7a789" />
          {[246, 266, 286, 328, 348].map((cx) => <Rect key={cx} x={cx} y={94} width={6} height={44} fill="#efe7d6" />)}
          <Rect x={298} y={34} width={24} height={64} fill="#bfae92" />
          <Polygon points="298,34 310,16 322,34" fill="#8e7f64" />
          <Circle cx={310} cy={48} r={7} fill="#fff7e0" />
          <Rect x={309} y={43} width={2} height={5} fill="#3a3a3a" />
          <Rect x={310} y={47} width={5} height={2} fill="#3a3a3a" />
          <Rect x={60} y={100} width={7} height={40} fill="#6b4630" />
          <Circle cx={63} cy={92} r={24} fill="#5aa860" />
          <Circle cx={50} cy={104} r={13} fill="#4f9a55" />
          <Rect x={150} y={130} width={36} height={4} rx={2} fill="#8a5a3a" />
        </G>
      );
    case "office":
      return (
        <G>
          <Rect x={246} y={44} width={52} height={96} fill="#3a4660" />
          <Windows x={254} y={54} cols={3} rows={6} w={9} h={9} gap={4} lit={lit} on={Math.max(on, 0.25)} />
          <Rect x={304} y={70} width={50} height={70} fill="#2f3a52" />
          <Windows x={311} y={78} cols={3} rows={4} w={9} h={9} gap={5} lit={lit} on={Math.max(on, 0.25)} />
          <Rect x={358} y={92} width={36} height={48} fill="#43506d" />
          <Windows x={364} y={100} cols={2} rows={3} w={9} h={9} gap={5} lit={lit} on={Math.max(on, 0.25)} />
          <Rect x={270} y={34} width={4} height={12} fill="#8e9ab5" />
          <Rect x={60} y={84} width={44} height={56} fill="#3d4963" />
          <Windows x={67} y={92} cols={3} rows={3} w={7} h={8} gap={4} lit={lit} on={Math.max(on, 0.25)} />
          <Rect x={112} y={108} width={30} height={32} fill="#34405a" />
        </G>
      );
    case "hospital":
      return (
        <G>
          <Rect x={240} y={62} width={124} height={78} fill="#f3f6fb" />
          <Rect x={240} y={58} width={124} height={8} fill="#d5dde9" />
          <Rect x={292} y={72} width={20} height={20} rx={3} fill="#e5484d" />
          <Rect x={299} y={75} width={6} height={14} fill="#fff" />
          <Rect x={295} y={79} width={14} height={6} fill="#fff" />
          <Windows x={250} y={100} cols={5} rows={1} w={12} h={12} gap={7} lit="#b8dcff" on={Math.max(on, 0.4)} />
          <Rect x={289} y={114} width={26} height={26} rx={2} fill="#9bb4cf" />
          <Rect x={60} y={116} width={52} height={24} rx={4} fill="#fff" />
          <Rect x={92} y={106} width={20} height={14} rx={3} fill="#fff" />
          <Rect x={60} y={124} width={52} height={4} fill="#e5484d" />
          <Circle cx={74} cy={141} r={5} fill="#3a3f4b" />
          <Circle cx={100} cy={141} r={5} fill="#3a3f4b" />
        </G>
      );
    case "shop":
      return (
        <G>
          <Rect x={248} y={76} width={110} height={64} fill="#f1e4cf" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Polygon key={i} points={`${244 + i * 15},76 ${259 + i * 15},76 ${257 + i * 15},96 ${246 + i * 15},96`} fill={i % 2 ? "#fbf6ec" : "#e5484d"} />
          ))}
          <Rect x={258} y={102} width={50} height={38} fill="#a8d6f0" opacity={0.85} />
          <Rect x={318} y={102} width={26} height={38} rx={2} fill="#7a4a35" />
          <Rect x={282} y={62} width={44} height={13} rx={3} fill="#2f3a52" />
          <Rect x={288} y={66} width={32} height={5} rx={1} fill={lit} opacity={0.6 + 0.4 * on} />
          <Rect x={70} y={122} width={40} height={18} rx={2} fill="#9a6a45" />
          <Circle cx={80} cy={116} r={7} fill="#e8564a" />
          <Circle cx={96} cy={114} r={7} fill="#f2a93b" />
        </G>
      );
    case "studio":
      return (
        <G>
          <Rect x={244} y={70} width={116} height={70} fill="#3c3465" />
          <Rect x={252} y={78} width={100} height={46} rx={3} fill="#5a4a9a" />
          <Rect x={256} y={82} width={92} height={38} rx={2} fill="#7e6bd0" opacity={0.7} />
          <Circle cx={302} cy={100} r={13} fill="none" stroke="#ffe08a" strokeWidth={3} />
          <Circle cx={302} cy={100} r={4} fill="#ffe08a" />
          <Rect x={300} y={113} width={3} height={27} fill="#cfd4dc" />
          <Circle cx={338} cy={90} r={4} fill="#ff4d4d" opacity={0.6 + 0.4 * on} />
          <Rect x={262} y={56} width={80} height={14} rx={3} fill="#241e44" />
          <Rect x={268} y={60} width={26} height={6} rx={1} fill="#7ce38b" opacity={0.7 + 0.3 * on} />
          <Rect x={300} y={60} width={34} height={6} rx={1} fill="#ff7ab6" opacity={0.7 + 0.3 * on} />
          <Rect x={64} y={110} width={40} height={30} rx={3} fill="#2f2a52" />
          <Rect x={70} y={116} width={28} height={16} rx={2} fill="#7e6bd0" opacity={0.8} />
        </G>
      );
    case "cottage":
      return (
        <G>
          <Rect x={338} y={52} width={10} height={26} fill="#8d4333" />
          <Circle cx={344} cy={44} r={6} fill="#ffffff" opacity={0.35} />
          <Circle cx={350} cy={34} r={8} fill="#ffffff" opacity={0.25} />
          <Polygon points="252,92 304,58 356,92" fill="#9a5a3f" />
          <Rect x={262} y={92} width={84} height={48} fill="#efe0c3" />
          <Rect x={296} y={106} width={18} height={34} rx={2} fill="#6e4430" />
          <Windows x={270} y={102} cols={1} rows={1} w={16} h={16} lit={lit} on={Math.max(on, 0.5)} />
          <Windows x={324} y={102} cols={1} rows={1} w={16} h={16} lit={lit} on={Math.max(on, 0.5)} />
          {/* garden bench and flowers */}
          <Rect x={80} y={120} width={44} height={5} rx={2} fill="#8a5a3a" />
          <Rect x={84} y={125} width={4} height={15} fill="#6b4630" />
          <Rect x={116} y={125} width={4} height={15} fill="#6b4630" />
          <Rect x={82} y={108} width={40} height={4} rx={2} fill="#8a5a3a" />
          {[[228, 134, "#ff7aa8"], [236, 130, "#ffd23f"], [244, 135, "#ff7aa8"], [56, 134, "#ffd23f"], [48, 130, "#ff7aa8"]].map(([fx, fy, fc], i) => <Circle key={i} cx={fx as number} cy={fy as number} r={3.2} fill={fc as string} />)}
        </G>
      );
    case "prison":
      return (
        <G>
          <Rect x={226} y={78} width={168} height={62} fill="#7b8190" />
          <Rect x={226} y={74} width={168} height={6} fill="#5f6573" />
          <Rect x={350} y={36} width={30} height={46} fill="#6a7080" />
          <Rect x={346} y={30} width={38} height={8} fill="#4c5160" />
          <Polygon points="360,40 300,140 340,140" fill="#fff3b0" opacity={0.18 * (0.5 + on)} />
          <Path d="M226 70 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8 l8 -8 l8 8" stroke="#3b3f4a" strokeWidth={1.6} fill="none" />
          {[240, 262, 284, 306].map((bx) => (
            <G key={bx}>
              <Rect x={bx} y={92} width={14} height={20} fill="#2c303a" />
              {[0, 4, 8, 12].map((o) => <Rect key={o} x={bx + o} y={92} width={1.6} height={20} fill="#9aa1b0" />)}
            </G>
          ))}
          <Rect x={72} y={110} width={40} height={30} fill="#6c7282" />
          <Rect x={76} y={116} width={32} height={20} fill="#2c303a" />
        </G>
      );
  }
}

// a quick blink every few seconds, so the figure looks alive
function useBlink(): boolean {
  const [b, setB] = React.useState(false);
  useEffect(() => {
    if (settings.reduceMotion) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setB(true);
        t = setTimeout(() => {
          setB(false);
          loop();
        }, 130);
      }, 2600 + Math.random() * 3200);
    };
    loop();
    return () => clearTimeout(t);
  }, []);
  return b;
}

const PlaceMemo = React.memo(Place, (a, b) => a.kind === b.kind && a.sky === b.sky);

export default function LifeScene({ character, world, scrollY, ending = false, children }: { character: Character; world: WorldState; scrollY: Animated.Value; ending?: boolean; children?: React.ReactNode }) {
  const bucket = character.age <= 12 ? 0 : character.age <= 29 ? 1 : character.age <= 49 ? 2 : character.age <= 69 ? 3 : character.age <= 84 ? 4 : 5;
  const sky = React.useMemo(() => skyFor(character.age), [bucket]); // eslint-disable-line react-hooks/exhaustive-deps
  const blink = useBlink();
  const kind = settingFor(character);
  const overcast = world.activeCondition?.kind === "recession" || world.activeCondition?.kind === "war";
  // the sun travels across the sky over a whole life
  const t = Math.min(1, character.age / 92);
  const sx = 40 + (W - 150) * t;
  const sy = 112 - 82 * Math.sin(Math.PI * t) + OFF * 0.55;
  const night = sky.stars;

  // you breathe a little; clouds drift
  const breathe = useRef(new Animated.Value(0)).current;
  const c1 = useRef(new Animated.Value(0)).current;
  const c2 = useRef(new Animated.Value(0)).current;
  const flame = useRef(new Animated.Value(0)).current;
  // a year passing: the light dips for a moment and comes back
  const yearPass = useRef(new Animated.Value(0)).current;
  const lastAge = useRef(character.age);
  useEffect(() => {
    if (lastAge.current === character.age) return;
    lastAge.current = character.age;
    if (ending || settings.reduceMotion) return;
    yearPass.setValue(0);
    Animated.timing(yearPass, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start();
  }, [character.age, ending, yearPass]);
  useEffect(() => {
    if (!ending || settings.reduceMotion) return;
    const l = Animated.loop(Animated.sequence([Animated.timing(flame, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(flame, { toValue: 0, duration: 520, easing: Easing.inOut(Easing.sin), useNativeDriver: true })]));
    l.start();
    return () => l.stop();
  }, [ending, flame]);
  useEffect(() => {
    if (settings.reduceMotion) return;
    const loops = [
      Animated.loop(Animated.sequence([Animated.timing(breathe, { toValue: 1, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(breathe, { toValue: 0, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])),
      Animated.loop(Animated.timing(c1, { toValue: 1, duration: 52000, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.timing(c2, { toValue: 1, duration: 78000, easing: Easing.linear, useNativeDriver: true })),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [breathe, c1, c2]);

  const shift = (factor: number) => ({
    transform: [{ translateY: scrollY.interpolate({ inputRange: [0, 240], outputRange: [0, 240 * factor], extrapolate: "clamp" }) }],
  });
  const layer = StyleSheet.absoluteFill;
  const gid = "scene-sky";

  return (
    <View style={styles.wrap}>
      <Animated.View style={[layer, shift(0.1)]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMax slice">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={sky.top} />
              <Stop offset="1" stopColor={sky.bottom} />
            </LinearGradient>
          </Defs>
          <Rect x={-20} y={-40} width={W + 40} height={H + 60} fill={`url(#${gid})`} />
          {sky.stars &&
            [[30, 20], [70, 44], [120, 16], [170, 36], [230, 14], [280, 40], [330, 22], [370, 46], [100, 60], [250, 58]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.6 : 1} fill="#fff" opacity={0.8} />)}
          {night ? (
            <G>
              <Circle cx={92} cy={46} r={30} fill={sky.sun} opacity={0.1} />
              <Circle cx={92} cy={46} r={14} fill={sky.sun} />
              <Circle cx={98} cy={42} r={12} fill="#0f1438" />
            </G>
          ) : (
            <G>
              <Circle cx={sx} cy={sy} r={34} fill={sky.sun} opacity={0.16} />
              <Circle cx={sx} cy={sy} r={22} fill={sky.sun} opacity={0.28} />
              <Circle cx={sx} cy={sy} r={14} fill={sky.sun} />
            </G>
          )}
        </Svg>
      </Animated.View>

      <Animated.View style={[layer, shift(0.18), { opacity: overcast ? 1 : 0.95 }]} pointerEvents="none">
        <Animated.View style={{ position: "absolute", top: 18, left: 0, right: 0, transform: [{ translateX: c1.interpolate({ inputRange: [0, 1], outputRange: [-120, 420] }) }] }}>
          <Svg width={120} height={44} viewBox="0 0 120 44">
            <Ellipse cx={46} cy={28} rx={36} ry={12} fill={sky.cloud} opacity={overcast ? 0.6 : 0.5} />
            <Ellipse cx={72} cy={22} rx={26} ry={14} fill={sky.cloud} opacity={overcast ? 0.6 : 0.55} />
            <Ellipse cx={30} cy={22} rx={20} ry={11} fill={sky.cloud} opacity={overcast ? 0.55 : 0.5} />
          </Svg>
        </Animated.View>
        <Animated.View style={{ position: "absolute", top: 54, left: 0, right: 0, transform: [{ translateX: c2.interpolate({ inputRange: [0, 1], outputRange: [300, -140] }) }] }}>
          <Svg width={90} height={34} viewBox="0 0 90 34">
            <Ellipse cx={34} cy={22} rx={28} ry={9} fill={sky.cloud} opacity={0.35} />
            <Ellipse cx={54} cy={17} rx={20} ry={11} fill={sky.cloud} opacity={0.4} />
          </Svg>
        </Animated.View>
      </Animated.View>

      <Animated.View style={[layer, shift(0.28)]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMax slice">
          <G transform={`translate(0 ${OFF})`}>
            <Path d={`M-20 120 C 40 84, 90 96, 150 108 S 260 80, 330 100 S 400 96, 430 104 L430 ${H + 60} L-20 ${H + 60} Z`} fill={sky.hill} />
          </G>
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, shift(0.4)]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMax slice">
          <G transform={`translate(0 ${OFF})`}>
            <Path d={`M-20 128 C 60 108, 120 124, 190 120 S 320 108, 430 122 L430 ${H + 60} L-20 ${H + 60} Z`} fill={sky.hill2} />
          </G>
        </Svg>
      </Animated.View>

      <Animated.View style={[layer, shift(0.55)]} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMax slice">
          <G transform={`translate(0 ${OFF})`}>
            <G transform={`translate(${W} 0) scale(-1 1)`}>
              <PlaceMemo kind={kind} sky={sky} />
            </G>
            {colors.mode === "dark" ? (
              <>
                <Defs>
                  <LinearGradient id="scene-plum" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#1a1030" stopOpacity={0} />
                    <Stop offset="1" stopColor="#1a1030" stopOpacity={0.4} />
                  </LinearGradient>
                </Defs>
                <Rect x={-20} y={0} width={W + 40} height={140} fill="url(#scene-plum)" />
              </>
            ) : null}
            <Rect x={-20} y={138} width={W + 40} height={H + 40} fill={sky.ground} />
            <Rect x={-20} y={138} width={W + 40} height={3} fill="#000" opacity={0.12} />
            {[[24, 150], [110, 156], [170, 152], [232, 158], [300, 152], [372, 156]].map(([x, y], i) => <Ellipse key={i} cx={x} cy={y} rx={14} ry={2.4} fill="#000" opacity={0.08} />)}
          </G>
        </Svg>
      </Animated.View>

      {/* you, standing on the ground (the figure draws its own contact shadow) */}
      <View style={styles.figureWrap} pointerEvents="none">
        <Animated.View style={{ transform: [{ translateY: breathe.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }}>
          <Avatar character={character} size={222} view="body" mood={moodFor(character.stats.happiness)} blink={blink} />
        </Animated.View>
      </View>

      {ending ? (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#141a33", opacity: 0.42 }]} pointerEvents="none" />
          <View style={styles.candle} pointerEvents="none">
            <Animated.View style={{ opacity: flame.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }), transform: [{ scaleY: flame.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.12] }) }] }}>
              <Svg width={20} height={26} viewBox="0 0 20 26">
                <Ellipse cx={10} cy={10} rx={8} ry={10} fill="#ffcf5a" opacity={0.25} />
                <Path d="M10 2 C 15 9, 15 14, 10 17 C 5 14, 5 9, 10 2 Z" fill="#ffb02e" />
                <Path d="M10 8 C 12.5 11, 12.5 14, 10 16 C 7.5 14, 7.5 11, 10 8 Z" fill="#fff3b8" />
              </Svg>
            </Animated.View>
            <View style={styles.candleBody} />
          </View>
        </>
      ) : null}
      {sky.dark > 0 || overcast ? <View style={[StyleSheet.absoluteFill, { backgroundColor: overcast ? "#39414f" : "#050818", opacity: overcast ? sky.dark + 0.22 : sky.dark }]} pointerEvents="none" /> : null}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.mode === "dark" ? "#05040c" : "#2a2038", opacity: yearPass.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.5, 0] }) }]}
      />
      <Grain opacity={colors.mode === "dark" ? 0.2 : 0.1} />
      {/* the scene dissolves into the page instead of ending at an edge */}
      <View style={styles.fade} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="scene-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
              <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#scene-fade)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // full-bleed: it runs under the page padding to both edges
  wrap: { height: SCENE_H, marginHorizontal: -16, marginTop: -16, marginBottom: 4, overflow: "hidden", backgroundColor: colors.background },
  figureWrap: { position: "absolute", left: 0, right: 0, bottom: 34, alignItems: "flex-end", paddingRight: 30 },
  shadow: { position: "absolute", bottom: -2 },
  candle: { position: "absolute", left: 28, bottom: 40, alignItems: "center" },
  candleBody: { width: 9, height: 26, borderRadius: 2, backgroundColor: "#f4ecd8", marginTop: -3 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 96 },
});
