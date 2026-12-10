import React, { useEffect, useRef } from "react";
import { Animated, Modal, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, shadow, spacing } from "../theme";

// Shared overlay/card/badge/entrance-animation chrome for every modal in
// the app - EventModal, ActionResultModal, NameBabyModal, WhatsNewModal
// were all independently copy-pasting this exact shape. Pass `icon` for
// the standard centered badge, or omit it and build your own header (see
// WhatsNewModal, whose header row is genuinely different).
export default function ModalBase({
  children,
  cardStyle,
  icon,
  iconColor = colors.gold,
}: {
  children: React.ReactNode;
  cardStyle?: StyleProp<ViewStyle>;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}) {
  const scale = useRef(new Animated.Value(0.85)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [scale, opacity]);

  return (
    <Modal transparent animationType="fade">
      <View style={styles.overlay}>
        <Animated.View style={[styles.shell, { opacity, transform: [{ scale }] }]}>
          <View style={[styles.card, cardStyle]}>
            {icon && (
              <View style={[styles.badge, { borderColor: iconColor + "55", backgroundColor: iconColor + "1f" }]}>
                <Ionicons name={icon} size={20} color={iconColor} />
              </View>
            )}
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  shell: { width: "100%", maxWidth: 420, borderRadius: radii.xl, ...shadow },
  card: {
    padding: spacing.xl,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
});
