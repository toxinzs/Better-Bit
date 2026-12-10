import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Character, LifeEvent, WorldState } from "../types";
import { colors, fonts, fontSize, radii, slipShadow, spacing } from "../theme";
import { slipText } from "./Slip";
import ModalBase from "./ModalBase";
import { FadeInUp } from "../motion";
import { PersonAvatar } from "./Avatar";
import { ageOf } from "../engine/people";
import SceneBanner from "./SceneBanner";
import { sceneFor } from "../data/eventScenes";
import { settings } from "../settings";

// On web the modal auto-focuses its first focusable child - the scroll area -
// and Chrome draws a white focus ring around it.
const noFocusRing = { outlineStyle: "none", outlineWidth: 0 } as object;

// Cap the stagger so a 9-choice popup doesn't take two seconds to finish
// appearing.
const stagger = (i: number) => 260 + Math.min(i, 5) * 80;

export default function EventModal({
  event,
  character,
  world,
  onChoose,
}: {
  event: LifeEvent;
  character: Character;
  world: WorldState;
  onChoose: (choiceIndex: number) => void;
}) {
  const { height } = useWindowDimensions();
  const whoId = typeof event.who === "function" ? event.who(character) : event.who;
  const who = whoId ? character.relationships.find((r) => r.id === whoId) : undefined;

  return (
    <ModalBase>
      {!event.banner && <SceneBanner scene={sceneFor(event.id)} age={character.age} />}
      {event.banner && (
        <View style={styles.banner}>
          <View style={styles.bannerIcon}>
            <Ionicons name={(event.banner.icon as keyof typeof Ionicons.glyphMap) ?? "briefcase"} size={20} color={colors.sky} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              {event.banner.title}
            </Text>
            {event.banner.subtitle ? (
              <Text style={styles.whoSub} numberOfLines={1}>
                {event.banner.subtitle}
              </Text>
            ) : null}
          </View>
          {event.banner.step ? (
            <View style={styles.stepChip}>
              <Text style={styles.stepText}>{event.banner.step}</Text>
            </View>
          ) : null}
        </View>
      )}
      {who && (
        <View style={styles.whoRow}>
          <View style={styles.whoAvatar}>
            <PersonAvatar name={who.name} id={who.id} type={who.type} gender={who.gender} region={character.originRegion} age={ageOf(character, who)} size={44} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.whoName} numberOfLines={1}>
              {who.name}
            </Text>
            <Text style={styles.whoSub}>
              {who.type[0].toUpperCase() + who.type.slice(1)} · {ageOf(character, who)}
              {who.alive ? "" : " · deceased"}
            </Text>
          </View>
        </View>
      )}
      <ScrollView style={[{ maxHeight: height * 0.62 }, noFocusRing]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={styles.text}>{event.text(character, world)}</Text>
        <View style={styles.choices}>
          {event.choices?.map((choice, i) => {
            const danger = choice.tone === "danger";
            const good = choice.tone === "good";
            return (
              <FadeInUp key={i} delay={stagger(i)} distance={10}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !!choice.disabled }}
                  disabled={choice.disabled}
                  onPress={() => onChoose(i)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.choiceBtn,
                    danger && { borderColor: colors.ember + "99" },
                    good && { borderColor: colors.primary + "88" },
                    (pressed || hovered) && styles.choiceOn,
                    pressed && { transform: [{ translateX: 2 }, { translateY: 2 }], shadowOffset: { width: 1, height: 2 } },
                    choice.disabled && { opacity: 0.4 },
                  ]}
                >
                  {({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => {
                    const on = pressed || hovered;
                    return (
                      <>
                        {Platform.OS === "web" && settings.shortcuts && i < 9 ? (
                          <Text style={[styles.keycapText, on && { color: slipText.dim }]}>{i + 1}</Text>
                        ) : null}
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.choiceText, danger && { color: colors.ember }, on && { color: slipText.ink }]}>{choice.label}</Text>
                          {choice.sublabel ? <Text style={[styles.choiceSub, on && { color: slipText.dim }]}>{choice.sublabel}</Text> : null}
                        </View>
                      </>
                    );
                  }}
                </Pressable>
              </FadeInUp>
            );
          })}
        </View>
      </ScrollView>
    </ModalBase>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  bannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTitle: {
    color: colors.textPrimary,
    fontFamily: fonts.story,
    fontSize: fontSize.lg,
  },
  stepChip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stepText: {
    color: colors.sky,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.xs,
    letterSpacing: 1,
  },
  whoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  whoAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  whoName: {
    color: colors.textPrimary,
    fontFamily: fonts.bold,
    fontSize: fontSize.base,
  },
  whoSub: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.sm,
  },
  text: {
    color: colors.textPrimary,
    fontFamily: fonts.story,
    fontSize: fontSize.xl,
    lineHeight: 29,
    marginBottom: spacing.lg,
  },
  choices: {
    gap: spacing.sm + 2,
  },
  choiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.hairline,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md + 2,
  },
  // The row you're about to pick turns into a paper slip with the amber hard shadow.
  choiceOn: {
    backgroundColor: colors.paper,
    borderColor: colors.paper,
    ...slipShadow,
    marginRight: 3,
  },
  keycapText: {
    color: colors.textMuted,
    fontFamily: fonts.light,
    fontSize: fontSize.base,
    width: 26,
  },
  choiceText: {
    color: colors.textPrimary,
    fontFamily: fonts.semiBold,
    fontSize: fontSize.lg,
  },
  choiceSub: {
    color: colors.textSecondary,
    fontFamily: fonts.regular,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
});
