import React, { useEffect, useRef, useState } from "react";
import { creatorLabel } from "../engine/creatorCore";
import { Animated, Easing, Platform, Pressable, SafeAreaView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../state/gameStore";
import EventModal from "../components/EventModal";
import TextThreadModal from "../components/TextThreadModal";
import ActionResultModal from "../components/ActionResultModal";
import NameBabyModal from "../components/NameBabyModal";
import NoticeModal from "../components/NoticeModal";
import { Confetti, CountUp, FadeInUp, FloatingDelta, Pop, Ripple } from "../motion";
import GradientBg from "../components/GradientBg";
import AppBackdrop, { BottomFade } from "../components/AppBackdrop";
import Ring from "../components/Ring";
import StatStrip from "../components/StatStrip";
import LifeTab from "./tabs/LifeTab";
import PeopleHub from "./menus/PeopleHub";
import { ActivitiesHub } from "./menus/ActivityMenus";
import { AssetsHub } from "./menus/AssetMenus";
import { WorkHub } from "./menus/WorkHub";
import MenuHost from "../nav/MenuHost";
import { useNav } from "../nav/navStore";
import { getRegion } from "../data/regions";
import { colors, fonts, fontSize, mixColors, radii, shadow, spacing } from "../theme";
import { stageTint } from "../data/stageTint";
import { playSound } from "../sound";
import { settings } from "../settings";
import { cityOf } from "../engine/where";

const MILESTONES: Record<number, string> = {
  1: "Happy 1st birthday!",
  5: "Off to school!",
  10: "Double digits!",
  13: "You're a teenager!",
  16: "Sweet sixteen!",
  18: "You're an adult now!",
  21: "Twenty-one!",
  25: "A quarter century!",
  30: "Thirty!",
  40: "Forty!",
  50: "Fifty and fabulous!",
  60: "Sixty!",
  65: "Retirement age!",
  70: "Seventy years!",
  80: "Eighty!",
  90: "Ninety!",
  100: "A whole century!",
};

type Tab = "life" | "do" | "people" | "work" | "money";

const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap; color: string }[] = [
  { key: "life", label: "Life", icon: "pulse", color: colors.health },
  { key: "do", label: "Activities", icon: "sparkles", color: colors.happiness },
  { key: "people", label: "People", icon: "people", color: colors.looks },
  { key: "work", label: "Work", icon: "briefcase", color: colors.smarts },
  { key: "money", label: "Money", icon: "wallet", color: colors.primary },
];

export default function HomeScreen() {
  const character = useGameStore((s) => s.character);
  const worldState = useGameStore((s) => s.worldState);
  const pendingEvent = useGameStore((s) => s.pendingEvent);
  const actionResultLines = useGameStore((s) => s.actionResultLines);
  const resultChanges = useGameStore((s) => s.resultChanges);
  const heldEvent = useGameStore((s) => s.heldEvent);
  const clearActionResult = useGameStore((s) => s.clearActionResult);
  const dismissNotice = useGameStore((s) => s.dismissNotice);
  const nameBaby = useGameStore((s) => s.nameBaby);
  const ageUp = useGameStore((s) => s.ageUp);
  const chooseEventOption = useGameStore((s) => s.chooseEventOption);
  const [tab, setTab] = useState<Tab>("life");
  const viewingThreadId = useNav((s) => s.thread);
  const setViewingThreadId = useNav((s) => s.setThread);
  const stack = useNav((s) => s.stack);
  const push = useNav((s) => s.push);
  const resetNav = useNav((s) => s.reset);
  const [ffOpen, setFfOpen] = useState(false);
  // bad news makes the whole screen jolt for a moment
  const shakeX = useRef(new Animated.Value(0)).current;
  const topNotice = character?.notices?.[0];
  const lastShaken = useRef<string | null>(null);
  useEffect(() => {
    if (!topNotice || topNotice.tone !== "bad" || lastShaken.current === topNotice.id || settings.reduceMotion) return;
    lastShaken.current = topNotice.id;
    Animated.sequence([
      Animated.timing(shakeX, { toValue: -9, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 8, duration: 70, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: -5, duration: 70, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 3, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeX, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [topNotice?.id, topNotice?.tone, shakeX]);
  const [confetti, setConfetti] = useState(0);
  const [milestone, setMilestone] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const prevStack = useRef(stack.length);
  const fromX = useRef(0);
  const fromY = useRef(14);
  // opening a menu slides it in from the right, going back slides it in from the left, and
  // switching tabs fades up
  useEffect(() => {
    const dir = stack.length > prevStack.current ? 1 : stack.length < prevStack.current ? -1 : 0;
    prevStack.current = stack.length;
    fromX.current = dir * 38;
    fromY.current = dir === 0 ? 14 : 0;
    fadeAnim.setValue(0);
    slideAnim.setValue(0);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: settings.reduceMotion ? 0 : 240, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 1, friction: 9, tension: 85, useNativeDriver: true }),
    ]).start();
  }, [tab, stack.length, fadeAnim, slideAnim]);

  const ageScale = useRef(new Animated.Value(1)).current;
  const prevAge = useRef(character?.age);
  useEffect(() => {
    if (character && prevAge.current !== character.age) {
      ageScale.setValue(1.4);
      Animated.spring(ageScale, { toValue: 1, friction: 4, useNativeDriver: true }).start();
      prevAge.current = character.age;
      const label = MILESTONES[character.age];
      if (label && character.alive) {
        setMilestone(label);
        setConfetti((n) => n + 1);
      } else {
        setMilestone(null);
      }
    }
  }, [character?.age, ageScale]);

  // dismiss the banner on its own timer, independent of the age effect, so
  // aging again can't strand it on screen
  useEffect(() => {
    if (!milestone) return;
    const t = setTimeout(() => setMilestone(null), 2600);
    return () => clearTimeout(t);
  }, [milestone]);

  // a new life (or a game over) shouldn't inherit the old menu stack
  useEffect(() => () => useNav.setState({ stack: [], thread: null }), []);

  const ageBtnScale = useRef(new Animated.Value(1)).current;
  const ageBtnPressIn = () => Animated.spring(ageBtnScale, { toValue: 0.96, friction: 5, useNativeDriver: true }).start();
  const ageBtnPressOut = () => Animated.spring(ageBtnScale, { toValue: 1, friction: 4, useNativeDriver: true }).start();

  const handleAgeUp = () => {
    ageUp();
    const after = useGameStore.getState().character;
    playSound(after && !after.alive ? "gameOver" : "ageUp");
  };

  const handleAgeMany = (years: number | "event") => {
    setFfOpen(false);
    useGameStore.getState().ageUpMany(years);
    const after = useGameStore.getState().character;
    playSound(after && !after.alive ? "gameOver" : "ageUp");
  };

  const handleChoose = (choiceIndex: number) => {
    playSound("choice");
    chooseEventOption(choiceIndex);
  };

  // keyboard shortcuts on the web: Space ages up, 1-9 choose, Esc backs out, QWERT switch tabs
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const TAB_KEYS: Record<string, Tab> = { q: "life", w: "do", e: "people", r: "work", t: "money" };
    const onKey = (e: KeyboardEvent) => {
      if (!settings.shortcuts || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const onButton = !!el && el.getAttribute?.("role") === "button";
      const st = useGameStore.getState();
      const c = st.character;
      if (!c || st.screen !== "home") return;
      const confirm = e.key === "Enter" || e.key === " ";
      if (e.key === "Escape") {
        if ((c.notices ?? []).length > 0 && !c.pendingBabyId) st.dismissNotice(c.notices![0].id);
        else if (!st.pendingEvent && !c.pendingBabyId && st.actionResultLines) st.clearActionResult();
        else if (!st.pendingEvent && !c.pendingBabyId && useNav.getState().thread) useNav.getState().setThread(null);
        else if (!st.pendingEvent && !c.pendingBabyId) useNav.getState().pop();
        return;
      }
      if ((c.notices ?? []).length > 0 && !c.pendingBabyId) {
        if (confirm && !onButton) { e.preventDefault(); st.dismissNotice(c.notices![0].id); }
        return;
      }
      if (c.pendingBabyId) return;
      if (st.pendingEvent) {
        const n = Number(e.key);
        const choice = Number.isInteger(n) && n >= 1 ? st.pendingEvent.choices?.[n - 1] : undefined;
        if (choice && !choice.disabled) { e.preventDefault(); playSound("choice"); st.chooseEventOption(n - 1); }
        else if (confirm && !onButton && st.pendingEvent.choices?.length === 1 && !st.pendingEvent.choices[0].disabled) { e.preventDefault(); st.chooseEventOption(0); }
        return;
      }
      if (st.actionResultLines) {
        if (confirm && !onButton) { e.preventDefault(); st.clearActionResult(); }
        return;
      }
      if (useNav.getState().thread) return;
      const t = TAB_KEYS[e.key.toLowerCase()];
      if (t) { useNav.getState().reset(); setTab(t); return; }
      if (confirm && !onButton && useNav.getState().stack.length === 0) {
        e.preventDefault();
        st.ageUp();
        const after = useGameStore.getState().character;
        playSound(after && !after.alive ? "gameOver" : "ageUp");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!character) return null;

  const viewingThread = character.relationships.find((r) => r.id === viewingThreadId);
  const region = getRegion(character.originRegion);
  const activeTab = TABS.find((t) => t.key === tab)!;

  // Quiet mode: prison and bankruptcy drain the colour out of the whole app.
  const quiet = Platform.OS === "web" && !!(character.inJail || character.bankruptAge === character.age);

  return (
    <SafeAreaView style={[styles.container, quiet && ({ filter: "saturate(0.55)" } as object)]}>
      <AppBackdrop tint={mixColors(colors.gradHeader, stageTint(character.age), colors.mode === "light" ? 0.3 : 0.55)} />
      <Animated.View style={{ flex: 1, transform: [{ translateX: shakeX }] }}>
      <View style={styles.header}>
        <View style={styles.identityRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Open profile" activeOpacity={0.8} style={styles.identityText} onPress={() => push("profile")}>
            <Text style={styles.name} numberOfLines={1}>
              {character.firstName} {character.lastName}
            </Text>
            <Text style={styles.regionText} numberOfLines={1}>
              {tab === "life" && stack.length === 0 ? cityOf(character).name : `Age ${character.age} · ${cityOf(character).name}`}
              {" · "}
              {character.inJail ? "Incarcerated" : character.job ? character.job.title : creatorLabel(character) ?? (character.inCollege ? "Student" : "Unemployed")}
            </Text>
          </TouchableOpacity>
          <View style={styles.moneyPill}>
            <View style={[styles.moneyDot, { backgroundColor: character.money < 0 ? colors.ember : colors.mint }]} />
            <CountUp value={character.money} style={[styles.moneyText, character.money < 0 && { color: colors.ember }]} />
            <FloatingDelta
              value={character.money}
              format={(d) => `${d > 0 ? "+" : "-"}$${Math.abs(d).toLocaleString()}`}
              style={styles.moneyDelta}
            />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Settings" activeOpacity={0.7} style={styles.themeBtn} onPress={() => push("settings")}>
            <Ionicons name="settings-outline" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
      <StatStrip stats={character.stats} onPressStat={(stat) => push("statDetail", { stat })} />

      <Animated.View
        style={[
          styles.tabContent,
          { opacity: fadeAnim, transform: [{ translateX: slideAnim.interpolate({ inputRange: [0, 1], outputRange: [fromX.current, 0] }) }, { translateY: slideAnim.interpolate({ inputRange: [0, 1], outputRange: [fromY.current, 0] }) }] },
        ]}
      >
        {stack.length > 0 ? (
          <MenuHost route={stack[stack.length - 1]} />
        ) : (
          <>
            {tab === "life" && <LifeTab />}
            {tab === "do" && <ActivitiesHub />}
            {tab === "people" && <PeopleHub />}
            {tab === "work" && <WorkHub />}
            {tab === "money" && <AssetsHub />}
          </>
        )}
        <BottomFade />
      </Animated.View>

      <View style={styles.bottomArea}>
        {ffOpen ? (
          <FadeInUp distance={8} duration={180} style={styles.ffRow}>
            {([[5, "+5 years"], [10, "+10 years"], ["event", "Until something happens"]] as [number | "event", string][]).map(([v, label]) => (
              <TouchableOpacity key={String(v)} accessibilityRole="button" activeOpacity={0.75} style={styles.ffChip} onPress={() => handleAgeMany(v)}>
                <Ionicons name="play-forward" size={13} color={colors.primary} />
                <Text style={styles.ffText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </FadeInUp>
        ) : null}
        <View style={styles.dockRow}>
          <View style={styles.dock}>
            {TABS.map((t) => (
              <TabButton key={t.key} tab={t} badge={t.key === "do" ? (character.social?.inbox.length ?? 0) + (character.social?.crisis ? 1 : 0) : 0} active={tab === t.key} activeColor={activeTab.color} onPress={() => {
                resetNav();
                setTab(t.key);
              }}
              />
            ))}
          </View>
          <View style={styles.orbWrap}>
            <Pressable accessibilityRole="button" accessibilityLabel="Age Up" onPress={handleAgeUp} onPressIn={ageBtnPressIn} onPressOut={ageBtnPressOut}>
              <Animated.View style={{ transform: [{ scale: ageBtnScale }] }}>
                <Ripple trigger={character.age} size={78} color={colors.primary} />
                <Ring size={78} stroke={2.5} value={Math.min(100, (character.age / 90) * 100)} color={colors.primary} track={colors.track}>
                  <GradientBg id="ageOrb" from={colors.mode === "dark" ? "#ffd08c" : "#ffb45a"} to={colors.primaryDeep} radius={33} vertical style={styles.orb}>
                    <Pop trigger={character.age}>
                      <Text style={styles.orbNum}>{character.age + 1}</Text>
                    </Pop>
                    <Text style={styles.orbLabel}>Age up</Text>
                  </GradientBg>
                </Ring>
              </Animated.View>
            </Pressable>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Age up several years" activeOpacity={0.75} style={[styles.ffBtn, ffOpen && { borderColor: colors.primary }]} onPress={() => setFfOpen((v) => !v)}>
              <Ionicons name={ffOpen ? "close" : "play-forward"} size={12} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {confetti > 0 && <Confetti key={confetti} />}
      {milestone && <MilestoneCard key={milestone} age={character.age} label={milestone} />}

      {(character.notices ?? []).length > 0 && !character.pendingBabyId ? (
        <NoticeModal key={character.notices![0].id} notice={character.notices![0]} remaining={character.notices!.length - 1} onClose={() => dismissNotice(character.notices![0].id)} />
      ) : character.pendingBabyId ? (
        <NameBabyModal baby={character.relationships.find((r) => r.id === character.pendingBabyId)} character={character} onSubmit={nameBaby} />
      ) : pendingEvent ? (
        <EventModal key={pendingEvent.id} event={pendingEvent} character={character} world={worldState} onChoose={handleChoose} />
      ) : actionResultLines ? (
        <ActionResultModal lines={actionResultLines} onClose={clearActionResult} changes={resultChanges && resultChanges.for === actionResultLines ? resultChanges.items : undefined} more={!!heldEvent} />
      ) : null}

      {viewingThread && (
        <TextThreadModal relationship={viewingThread} onClose={() => setViewingThreadId(null)} />
      )}
      </Animated.View>
    </SafeAreaView>
  );
}

// The big birthdays get a proper moment: the number swells in over a soft glow and settles out again.
function MilestoneCard({ age, label }: { age: number; label: string }) {
  const v = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (settings.reduceMotion) {
      v.setValue(1);
      return;
    }
    Animated.spring(v, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true })).start();
  }, [v, spin]);
  const tint = stageTint(age);
  return (
    <View style={styles.milestoneWrap} pointerEvents="none">
      <Animated.View style={[styles.milestoneCard, { borderColor: tint + "aa", opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>
        <Animated.View style={[styles.milestoneGlow, { backgroundColor: tint, transform: [{ scale: spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.18, 1] }) }] }]} />
        <Text style={[styles.milestoneNum, { color: colors.textPrimary }]}>{age}</Text>
        <Text style={styles.milestoneText}>{label}</Text>
      </Animated.View>
    </View>
  );
}

function TabButton({
  tab,
  active,
  activeColor,
  badge = 0,
  onPress,
}: {
  tab: (typeof TABS)[number];
  active: boolean;
  activeColor: string;
  badge?: number;
  onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const vw = useWindowDimensions().width;
  const narrow = vw < 340;
  const snug = vw < 400; // five labels share the bar: tighten the tracking on small phones so ACTIVITIES doesn't touch PEOPLE
  useEffect(() => {
    if (active) {
      scale.setValue(0.78);
      Animated.spring(scale, { toValue: 1, friction: 3.5, tension: 160, useNativeDriver: true }).start();
    }
  }, [active, scale]);
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={tab.label} activeOpacity={0.7} style={styles.tabBtn} onPress={onPress}>
      <Animated.View style={[styles.tabIcon, { transform: [{ scale }] }]}>
        <Ionicons name={tab.icon} size={22} color={active ? colors.primary : colors.textMuted} />
        {badge > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? "9+" : badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text numberOfLines={1} style={[styles.tabLabel, snug && { letterSpacing: 0.5 }, narrow && { letterSpacing: 0, fontSize: 7.5 }, active && { color: colors.primary }]}>{vw < 380 && tab.label === "Activities" ? "Doing" : tab.label}</Text>
      {active ? <View style={styles.tabDot} /> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  moneyDelta: {
    right: 6,
    top: -14,
  },
  milestoneWrap: {
    position: "absolute",
    top: 96,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 60,
  },
  milestoneCard: {
    alignItems: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.xl + 8,
    paddingVertical: spacing.md,
    overflow: "hidden",
    minWidth: 190,
  },
  milestoneGlow: {
    position: "absolute",
    width: 150,
    height: 150,
    top: -34,
    opacity: 0.14,
    borderRadius: 75,
  },
  milestoneNum: {
    fontFamily: fonts.thin,
    fontSize: 64,
    lineHeight: 68,
    letterSpacing: -2,
  },
  milestoneText: {
    color: colors.textPrimary,
    fontFamily: fonts.story,
    fontSize: fontSize.lg,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  identityText: {
    flex: 1,
  },
  name: {
    fontSize: 12,
    fontFamily: fonts.semiBold,
    color: colors.textPrimary,
    letterSpacing: 3,
    textTransform: "uppercase",
  },
  regionText: {
    fontSize: fontSize.xs,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    marginTop: 3,
    letterSpacing: 0.3,
  },
  moneyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  moneyDot: { width: 7, height: 7, borderRadius: 4 },
  moneyText: {
    color: colors.textPrimary,
    fontFamily: fonts.light,
    fontSize: fontSize.lg,
    letterSpacing: 0.2,
  },
  themeBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  tabContent: {
    flex: 1,
  },
  bottomArea: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  dockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dock: {
    flex: 1,
    flexDirection: "row",
    paddingVertical: 6,
  },
  orbWrap: {
    width: 82,
    alignItems: "center",
    justifyContent: "center",
  },
  orb: {
    width: 66,
    height: 66,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  orbNum: {
    color: colors.ink,
    fontFamily: fonts.semiBold,
    fontSize: 25,
    lineHeight: 27,
    letterSpacing: -0.5,
  },
  orbLabel: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 7.5,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    marginTop: 0,
  },
  ffBtn: {
    position: "absolute",
    top: -2,
    left: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  ffRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  ffChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary + "55",
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  ffText: {
    color: colors.primary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.md,
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 2,
  },
  tabIcon: {
    width: 44,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  tabDot: {
    position: "absolute",
    bottom: -7,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  badge: {
    position: "absolute",
    top: -4,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.ember,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: colors.ink,
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  tabLabel: {
    fontSize: 9,
    color: colors.textMuted,
    marginTop: 1,
    fontFamily: fonts.bold,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
});
