import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import LifeScene from "../../components/LifeScene";
import { settings } from "../../settings";
import { Ionicons } from "@expo/vector-icons";
import { useGameStore } from "../../state/gameStore";
import Card from "../../components/Card";
import Chip from "../../components/Chip";
import { FadeInUp } from "../../motion";
import { getRegion } from "../../data/regions";
import { getLifeStage } from "../../engine/lifeEngine";
import { PersonAvatar } from "../../components/Avatar";
import { ageOf } from "../../engine/people";
import { Character, NewsItem, NewsKind, YearRecord } from "../../types";
import { stageTint } from "../../data/stageTint";
import { colors, mixColors, fonts, fontSize, radii, spacing } from "../../theme";

type LineKind = { icon: keyof typeof Ionicons.glyphMap; color: string };

// Cheap keyword tagging so a wall of text reads as a story with visual
// rhythm (money, love, school, health...) instead of identical bullets.
const KINDS: { test: RegExp; kind: LineKind }[] = [
  { test: /^Achievement/i, kind: { icon: "trophy", color: colors.gold } },
  { test: /\b(bankrupt\w*|evicted|homeless|overdos\w*|hooked|relapse\w*|deported|scammed|scammers)\b/i, kind: { icon: "warning", color: colors.danger } },
  { test: /\b(followers|subscribers|listeners|viral|monetised|verified|sponsor\w*|channel|creator|livestream|stream|brand deal|influencer|comments? section|unfollowed)\b/i, kind: { icon: "phone-portrait", color: colors.looks } },
  { test: /\b(visa|emigrat\w*|citizen\w*|passport|abroad|immigra\w*|flight)\b/i, kind: { icon: "airplane", color: colors.teal } },
  { test: /\b(business|start-up|customers|revenue|profit|staff|opened)\b/i, kind: { icon: "storefront", color: colors.gold } },
  { test: /\b(landlord|apartment|flat|moved|moving|housemate|neighbou?r\w*|mortgage|deposit)\b/i, kind: { icon: "home", color: colors.gold } },
  { test: /\b(gym|diet|exercise|marathon|training|fitness|weight|eating|workout)\b/i, kind: { icon: "barbell", color: colors.health } },
  { test: /\b(hobby|painting|guitar|piano|chess|coding|photograph\w*|knitting|gardening|fishing|hiking|climbing|tournament|gig|exhibit\w*)\b/i, kind: { icon: "color-palette", color: colors.looks } },
  { test: /\b(meditat\w*|faith|volunteer\w*|therapy|therapist|mindful\w*|charity)\b/i, kind: { icon: "leaf", color: colors.teal } },
  { test: /\b(drink\w*|cigarette\w*|smok\w*|bet|gambl\w*|drugs?)\b/i, kind: { icon: "beer", color: colors.danger } },
  { test: /\b(arrest\w*|police|jail\w*|prison|court|crime|sentence\w*|monitor|convicted|lawyer|trial)\b/i, kind: { icon: "shield", color: colors.danger } },
  { test: /\$|\b(paid|pay|salary|tax|taxes|loan|bought|sold|rent|stock\w*|money|credit|debt|cash|bill|wallet|lottery|invest\w*)\b/i, kind: { icon: "cash", color: colors.primary } },
  { test: /\b(hired|job|interview|promotion|promoted|boss|career|coworker\w*|quit|fired|office|shift|raise)\b/i, kind: { icon: "briefcase", color: colors.smarts } },
  { test: /\b(love|partner|date|dating|wedding|married|marry|kiss\w*|romantic|crush|engaged|anniversary|matched|spark|proposal)\b/i, kind: { icon: "heart", color: colors.love } },
  { test: /\b(baby|child|kid|kids|born|mother|father|sibling|family|parent\w*|grand\w*|passed away)\b/i, kind: { icon: "people", color: colors.looks } },
  { test: /\b(school|class|classes|teacher|grade|college|homework|exam|degree|graduat\w*|gpa|professor|study|studied)\b/i, kind: { icon: "school", color: colors.smarts } },
  { test: /\b(sick|cold|doctor|hospital|injur\w*|ill|illness|health|surgery|flu|virus|fever|checkup|medical)\b/i, kind: { icon: "medkit", color: colors.health } },
  { test: /\b(friend|friends|party|fun|laugh\w*|trip|vacation|concert|beach|hung out|motivated|dream|dance\w*)\b/i, kind: { icon: "happy", color: colors.happiness } },
];
const NEWS_ICON: Record<NewsKind, LineKind> = {
  job: { icon: "briefcase", color: colors.smarts },
  promotion: { icon: "trending-up", color: colors.primary },
  layoff: { icon: "trending-down", color: colors.danger },
  retired: { icon: "cafe", color: colors.gold },
  wedding: { icon: "heart", color: colors.love },
  baby: { icon: "happy", color: colors.happiness },
  health: { icon: "medkit", color: colors.health },
  death: { icon: "rose", color: colors.textSecondary },
  move: { icon: "airplane", color: colors.looks },
  breakup: { icon: "heart-dislike", color: colors.danger },
  milestone: { icon: "star", color: colors.gold },
};
const DEFAULT_KIND: LineKind = { icon: "chatbubble-ellipses", color: colors.textSecondary };

function kindFor(text: string): LineKind {
  return KINDS.find((k) => k.test.test(text))?.kind ?? DEFAULT_KIND;
}

// Newest-first list of past years. New saves have lifeLog; older saves only
// have fullLog (event lines), so group that by age as a fallback.
function history(c: Character): YearRecord[] {
  if (c.lifeLog && c.lifeLog.length > 0) return [...c.lifeLog].reverse();
  const byAge = new Map<number, string[]>();
  for (const e of c.fullLog) {
    if (e.age >= c.age) continue;
    byAge.set(e.age, [...(byAge.get(e.age) ?? []), e.text]);
  }
  return [...byAge.entries()].map(([age, lines]) => ({ age, lines })).sort((a, b) => b.age - a.age);
}

// the big age number rolls up like an odometer when a year passes
function AgeRoll({ value }: { value: number }) {
  const prev = useRef(value);
  const roll = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState({ from: value, to: value });
  useEffect(() => {
    if (prev.current === value) return;
    setShown({ from: prev.current, to: value });
    prev.current = value;
    if (settings.reduceMotion) {
      roll.setValue(1);
      return;
    }
    roll.setValue(0);
    Animated.timing(roll, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [value, roll]);
  const H = 56;
  return (
    <View style={{ height: H, overflow: "hidden" }}>
      <Animated.Text style={[styles.heroAge, { position: "absolute", left: 0, top: 0, opacity: roll.interpolate({ inputRange: [0, 0.7], outputRange: [1, 0], extrapolate: "clamp" }), transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [0, -H] }) }] }]}>{shown.from}</Animated.Text>
      <Animated.Text style={[styles.heroAge, { transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [H, 0] }) }] }]}>{shown.to}</Animated.Text>
    </View>
  );
}

const PAGE = 10;

// quick filters for a long life story, matched on the same icon kinds the feed already uses
const FILTERS: { key: string; label: string; icons: string[] }[] = [
  { key: "all", label: "All", icons: [] },
  { key: "money", label: "Money", icons: ["cash", "storefront"] },
  { key: "love", label: "Love", icons: ["heart"] },
  { key: "family", label: "Family", icons: ["people"] },
  { key: "work", label: "Work", icons: ["briefcase"] },
  { key: "school", label: "School", icons: ["school"] },
  { key: "health", label: "Health", icons: ["medkit", "barbell", "leaf", "beer"] },
  { key: "fame", label: "Fame", icons: ["phone-portrait"] },
  { key: "wins", label: "Wins", icons: ["trophy"] },
  { key: "trouble", label: "Trouble", icons: ["warning", "shield"] },
];

export default function LifeTab() {
  const character = useGameStore((s) => s.character);
  const worldState = useGameStore((s) => s.worldState);
  const [shown, setShown] = useState(PAGE);
  const [filter, setFilter] = useState<string>("all");
  const scrollY = useRef(new Animated.Value(0)).current;

  if (!character) return null;

  const region = getRegion(character.originRegion);
  const stage = getLifeStage(character.age);
  const allPast = history(character);
  const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
  const past = f.key === "all"
    ? allPast
    : allPast
        .map((y) => ({ ...y, lines: y.lines.filter((l) => f.icons.includes(kindFor(l).icon as string)), news: undefined }))
        .filter((y) => y.lines.length > 0);
  const cond = worldState.activeCondition;
  const news = [...worldState.log];

  return (
    <Animated.ScrollView
      contentContainerStyle={styles.scroll}
      scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
    >
      <LifeScene character={character} world={worldState} scrollY={scrollY}>
        <View style={styles.sceneTop} pointerEvents="none">
          <View>
            <AgeRoll value={character.age} />
            <Text style={styles.heroAgeLabel}>{character.age === 1 ? "year old" : "years old"}</Text>
          </View>
          <View style={styles.sceneChips}>
            <View style={styles.sceneChip}><Text style={[styles.sceneChipText, { color: "#ffffff" }]}>{stage.replace(/_/g, " ").toUpperCase()}</Text></View>
            <View style={styles.sceneChip}><Text style={[styles.sceneChipText, { color: colors.gold }]}>{region.label.toUpperCase()}</Text></View>
          </View>
        </View>
      </LifeScene>
      <FadeInUp key={`hero-${character.age}`} distance={20} duration={420}>
      <Card style={styles.hero}>
        <View style={styles.heroHead}>
          <Text style={styles.heroHeading}>This year</Text>
          {character.appearanceFlavor ? (
            <Text style={styles.flavor} numberOfLines={1}>
              {character.firstName} {character.appearanceFlavor}.
            </Text>
          ) : null}
        </View>
        {character.yearLog.map((line, i) => (
          <FadeInUp key={`${character.age}-${i}`} delay={220 + i * 130}>
            <FeedLine text={line} big />
          </FadeInUp>
        ))}
      </Card>
      </FadeInUp>

      {(character.yearNews?.length ?? 0) > 0 ? (
        <FadeInUp key={`news-${character.age}`} delay={350}>
          <Card style={styles.aroundYou}>
            <View style={styles.aroundHeader}>
              <Ionicons name="people-circle" size={18} color={colors.looks} />
              <Text style={styles.aroundTitle}>Around you</Text>
            </View>
            {character.yearNews!.map((n, i) => (
              <NewsRow key={i} item={n} character={character} />
            ))}
          </Card>
        </FadeInUp>
      ) : null}

      {cond || news.length > 0 ? (
        <View style={[styles.news, cond && styles.newsAlert]}>
          <Ionicons name="globe" size={16} color={cond ? colors.gold : colors.textSecondary} />
          <View style={styles.newsBody}>
            {cond ? (
              <Text style={styles.newsTitle}>
                {cond.kind.toUpperCase()} - year {worldState.year - cond.startYear + 1} of ~{cond.endsYear - cond.startYear}
              </Text>
            ) : null}
            {news.map((n, i) => (
              <Text key={i} style={styles.newsLine}>
                {n}
              </Text>
            ))}
          </View>
        </View>
      ) : null}

      {allPast.length > 0 ? (
        <>
          <View style={styles.timelineHeader}>
            <Ionicons name="time" size={16} color={colors.textSecondary} />
            <Text style={styles.timelineTitle}>Your story so far</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filtersRow}>
            {FILTERS.map((x) => (
              <TouchableOpacity key={x.key} accessibilityRole="button" activeOpacity={0.75} style={[styles.filter, filter === x.key && styles.filterOn]} onPress={() => { setFilter(x.key); setShown(PAGE); }}>
                <Text style={[styles.filterText, filter === x.key && { color: colors.primary }]}>{x.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {past.slice(0, shown).map((y, idx) => (
            <FadeInUp key={`${y.age}-${idx}`} delay={Math.min(idx, 7) * 55 + 250} style={styles.yearRow}>
              <View style={styles.rail}>
                <View style={styles.ageDot}>
                  <Text style={styles.ageDotText}>{y.age}</Text>
                </View>
                {idx < Math.min(shown, past.length) - 1 && <View style={styles.railLine} />}
              </View>
              <Card style={styles.yearCard}>
                {y.lines.map((line, i) => (
                  <FeedLine key={i} text={line} />
                ))}
                {(y.news ?? []).map((n, i) => (
                  <NewsRow key={`n${i}`} item={n} character={character} small />
                ))}
              </Card>
            </FadeInUp>
          ))}
          {past.length === 0 ? <Text style={styles.emptyText}>Nothing in your story matches that yet.</Text> : null}
          {shown < past.length && (
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.more} onPress={() => setShown((s) => s + PAGE)}>
              <Text style={styles.moreText}>Show earlier years ({past.length - shown} more)</Text>
              <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </>
      ) : (
        <Card style={styles.empty}>
          <Ionicons name="sparkles" size={22} color={colors.gold} />
          <Text style={styles.emptyTitle}>Your story starts here</Text>
          <Text style={styles.emptyText}>Tap Age Up to live your first year. Everything that happens will be written down right here.</Text>
        </Card>
      )}
    </Animated.ScrollView>
  );
}

function NewsRow({ item, character, small }: { item: NewsItem; character: Character; small?: boolean }) {
  const k = NEWS_ICON[item.kind] ?? DEFAULT_KIND;
  const who = item.relId ? character.relationships.find((r) => r.id === item.relId) : undefined;
  return (
    <View style={styles.line}>
      {who ? (
        <View style={styles.newsAvatar}>
          <PersonAvatar name={who.name} id={who.id} type={who.type} gender={who.gender} region={character.originRegion} age={ageOf(character, who)} size={small ? 22 : 26} />
        </View>
      ) : (
        <View style={[styles.lineIcon, { backgroundColor: k.color + "22" }]}>
          <Ionicons name={k.icon} size={12} color={k.color} />
        </View>
      )}
      <Text style={[styles.lineText, !small && { color: colors.textPrimary }]}>{item.text}</Text>
      {who ? <Ionicons name={k.icon} size={14} color={k.color} style={{ marginTop: 3 }} /> : null}
    </View>
  );
}

function FeedLine({ text, big }: { text: string; big?: boolean }) {
  const k = kindFor(text);
  return (
    <View style={styles.line}>
      <View style={[styles.lineIcon, { backgroundColor: k.color + "22" }]}>
        <Ionicons name={k.icon} size={big ? 14 : 12} color={k.color} />
      </View>
      <Text style={[styles.lineText, big && styles.lineTextBig]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  hero: {
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  sceneTop: {
    position: "absolute",
    top: 12,
    left: 16,
    right: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  sceneChips: { alignItems: "flex-end", gap: 6 },
  sceneChip: { backgroundColor: "rgba(8,10,28,0.42)", borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" },
  sceneChipText: { fontFamily: fonts.extraBold, fontSize: 10, letterSpacing: 1 },
  heroAge: {
    color: "#ffffff",
    fontFamily: fonts.extraBold,
    fontSize: 54,
    lineHeight: 56,
    letterSpacing: -1.5,
    textShadowColor: "rgba(10,20,60,0.45)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  heroAgeLabel: {
    color: "#ffffff",
    fontFamily: fonts.bold,
    fontSize: fontSize.sm,
    marginTop: -2,
    opacity: 0.9,
    textShadowColor: "rgba(10,20,60,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  heroMeta: {
    flex: 1,
    gap: 6,
  },
  flavor: {
    flex: 1,
    textAlign: "right",
    color: colors.textMuted,
    fontFamily: fonts.regular,
    fontSize: fontSize.sm,
    fontStyle: "italic",
  },
  heroHeading: {
    color: colors.textMuted,
    fontFamily: fonts.extraBold,
    fontSize: fontSize.xs,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    marginBottom: spacing.md,
  },
  line: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  lineIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  lineText: {
    flex: 1,
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    lineHeight: 19,
  },
  lineTextBig: {
    color: colors.textPrimary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.base,
    lineHeight: 21,
  },
  aroundYou: {
    marginBottom: spacing.md,
  },
  aroundHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.sm,
  },
  aroundTitle: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: fontSize.sm,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  newsAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: colors.surfaceRaised,
  },
  news: {
    flexDirection: "row",
    gap: spacing.sm + 2,
    backgroundColor: colors.glass,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  newsAlert: {
    borderColor: colors.gold + "88",
    backgroundColor: colors.gold + "12",
  },
  newsBody: {
    flex: 1,
  },
  newsTitle: {
    color: colors.gold,
    fontFamily: fonts.extraBold,
    fontSize: fontSize.sm,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  newsLine: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    lineHeight: 18,
  },
  timelineHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  timelineTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.lg,
  },
  filters: {
    marginBottom: spacing.md,
    marginHorizontal: -spacing.lg,
  },
  filtersRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  filter: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.glass,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  filterOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + "18",
  },
  filterText: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.md,
  },
  yearRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  rail: {
    alignItems: "center",
    width: 34,
  },
  ageDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.glassStrong,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  ageDotText: {
    color: colors.textPrimary,
    fontFamily: fonts.extraBold,
    fontSize: fontSize.sm,
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.hairline,
    marginTop: 2,
    marginBottom: -12,
  },
  yearCard: {
    flex: 1,
    marginBottom: spacing.md,
    paddingBottom: spacing.sm,
  },
  more: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.md,
  },
  moreText: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.md,
  },
  empty: {
    alignItems: "center",
    gap: 8,
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.lg,
  },
  emptyText: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.md,
    textAlign: "center",
    lineHeight: 19,
  },
});
