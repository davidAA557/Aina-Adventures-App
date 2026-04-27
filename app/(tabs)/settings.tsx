import {
  StyleSheet,
  Text,
  View,
  Platform,
  Pressable,
  Switch,
  ScrollView,
  Image,
  Linking,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useTheme, useThemeMode } from "@/constants/theme";
import { useSettings } from "@/contexts/SettingsContext";
import { useProximity } from "@/contexts/ProximityContext";
import Colors from "@/constants/colors";
import { getApiUrl } from "@/lib/query-client";
import { useCallback, useState } from "react";
import TipsModal from "@/components/TipsModal";

const APP_ICON = require("@/assets/icon.png");

function SettingRow({
  icon,
  iconColor,
  label,
  description,
  right,
  onPress,
  borderBottom,
  theme,
}: {
  icon: string;
  iconColor: string;
  label: string;
  description?: string;
  right: React.ReactNode;
  onPress?: () => void;
  borderBottom?: boolean;
  theme: ReturnType<typeof useTheme>;
}) {
  const content = (
    <View
      style={[
        styles.settingRow,
        borderBottom && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <View style={[styles.settingIconWrap, { backgroundColor: iconColor + "18" }]}>
        <Ionicons name={icon as any} size={18} color={iconColor} />
      </View>
      <View style={styles.settingContent}>
        <Text style={[styles.settingLabel, { color: theme.text }]}>{label}</Text>
        {description && (
          <Text style={[styles.settingDesc, { color: theme.textSecondary }]}>{description}</Text>
        )}
      </View>
      {right}
    </View>
  );

  if (onPress) {
    return <Pressable onPress={onPress}>{content}</Pressable>;
  }
  return content;
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { isDark, toggleTheme } = useThemeMode();
  const settings = useSettings();
  const { resetAnnouncedSpots } = useProximity();
  const insets = useSafeAreaInsets();
  const [showTips, setShowTips] = useState(false);

  const handleResetGuideHistory = useCallback(() => {
    Alert.alert(
      "Reset Guide History",
      "Your guides will re-announce all spots you've already passed. Use this if a spot didn't trigger.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Reset", style: "destructive", onPress: () => resetAnnouncedSpots() },
      ]
    );
  }, [resetAnnouncedSpots]);

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 84 + 34 : 100;

  const languages = [
    { code: "en", label: "English" },
    { code: "haw", label: "ʻŌlelo Hawaiʻi" },
    { code: "ja", label: "日本語 (Japanese)" },
    { code: "ko", label: "한국어 (Korean)" },
    { code: "zh", label: "中文 (Chinese)" },
    { code: "es", label: "Español (Spanish)" },
    { code: "tl", label: "Filipino (Tagalog)" },
    { code: "de", label: "Deutsch (German)" },
    { code: "fr", label: "Français (French)" },
    { code: "pt", label: "Português (Portuguese)" },
  ];

  const ACCENT = Colors.shared.ocean;
  const switchTrack = { false: theme.border, true: ACCENT };
  const switchThumb = (on: boolean) => on ? "#FFFFFF" : (isDark ? "#AAA" : "#FFFFFF");

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={[styles.title, { color: theme.text }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Customize your experience
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
      >
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Appearance
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              icon={isDark ? "moon" : "sunny"}
              iconColor={isDark ? Colors.shared.golden : Colors.shared.sunset}
              label="Dark Mode"
              description="Switch between light and dark theme"
              theme={theme}
              right={
                <Switch
                  value={isDark}
                  onValueChange={toggleTheme}
                  trackColor={switchTrack}
                  thumbColor={switchThumb(isDark)}
                />
              }
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Units
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              icon="thermometer"
              iconColor={Colors.shared.coral}
              label="Temperature"
              description={settings.temperatureUnit === "F" ? "Fahrenheit (°F)" : "Celsius (°C)"}
              borderBottom
              theme={theme}
              right={
                <View style={styles.segmentedControl}>
                  <Pressable
                    style={[
                      styles.segmentBtn,
                      settings.temperatureUnit === "F" && [styles.segmentBtnActive, { backgroundColor: ACCENT }],
                    ]}
                    onPress={() => settings.setTemperatureUnit("F")}
                  >
                    <Text style={[styles.segmentText, settings.temperatureUnit === "F" && styles.segmentTextActive]}>°F</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.segmentBtn,
                      settings.temperatureUnit === "C" && [styles.segmentBtnActive, { backgroundColor: ACCENT }],
                    ]}
                    onPress={() => settings.setTemperatureUnit("C")}
                  >
                    <Text style={[styles.segmentText, settings.temperatureUnit === "C" && styles.segmentTextActive]}>°C</Text>
                  </Pressable>
                </View>
              }
            />
            <SettingRow
              icon="speedometer"
              iconColor={Colors.shared.ocean}
              label="Distance"
              description={settings.distanceUnit === "mi" ? "Miles (mi)" : "Kilometers (km)"}
              theme={theme}
              right={
                <View style={styles.segmentedControl}>
                  <Pressable
                    style={[
                      styles.segmentBtn,
                      settings.distanceUnit === "mi" && [styles.segmentBtnActive, { backgroundColor: ACCENT }],
                    ]}
                    onPress={() => settings.setDistanceUnit("mi")}
                  >
                    <Text style={[styles.segmentText, settings.distanceUnit === "mi" && styles.segmentTextActive]}>mi</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.segmentBtn,
                      settings.distanceUnit === "km" && [styles.segmentBtnActive, { backgroundColor: ACCENT }],
                    ]}
                    onPress={() => settings.setDistanceUnit("km")}
                  >
                    <Text style={[styles.segmentText, settings.distanceUnit === "km" && styles.segmentTextActive]}>km</Text>
                  </Pressable>
                </View>
              }
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Notifications
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              icon="cloudy"
              iconColor={Colors.shared.turquoise}
              label="Weather Alerts"
              description="Rain, high surf, and UV warnings"
              borderBottom
              theme={theme}
              right={
                <Switch
                  value={settings.weatherAlerts}
                  onValueChange={settings.setWeatherAlerts}
                  trackColor={switchTrack}
                  thumbColor={switchThumb(settings.weatherAlerts)}
                />
              }
            />
            <SettingRow
              icon="warning"
              iconColor={Colors.shared.sunset}
              label="Safety Alerts"
              description="Trail closures and hazard notices"
              borderBottom
              theme={theme}
              right={
                <Switch
                  value={settings.safetyAlerts}
                  onValueChange={settings.setSafetyAlerts}
                  trackColor={switchTrack}
                  thumbColor={switchThumb(settings.safetyAlerts)}
                />
              }
            />
            <SettingRow
              icon="location"
              iconColor={Colors.shared.palmGreen}
              label="Guide Mode"
              description="Notifies you near spots — works in background"
              borderBottom
              theme={theme}
              right={
                <Switch
                  value={settings.proximityGuides}
                  onValueChange={settings.setProximityGuides}
                  trackColor={switchTrack}
                  thumbColor={switchThumb(settings.proximityGuides)}
                />
              }
            />
            <SettingRow
              icon="refresh-circle"
              iconColor={Colors.shared.sunset}
              label="Reset Guide History"
              description="Re-trigger spots that didn't announce"
              theme={theme}
              onPress={handleResetGuideHistory}
              right={<Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Privacy
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              icon="navigate"
              iconColor={Colors.shared.koa}
              label="Location Access"
              description="Controls when the app can use your location"
              borderBottom
              theme={theme}
              right={null}
            />
            {(["while_using", "always"] as const).map((opt, idx) => (
              <Pressable
                key={opt}
                style={[
                  styles.privacyOption,
                  idx === 0 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                ]}
                onPress={() => settings.setLocationAccess(opt)}
              >
                <View style={styles.privacyOptionContent}>
                  <Text style={[styles.privacyLabel, { color: theme.text }]}>
                    {opt === "while_using" ? "While Using the App" : "Always"}
                  </Text>
                  <Text style={[styles.privacyDesc, { color: theme.textSecondary }]}>
                    {opt === "while_using"
                      ? "Location used only when app is open"
                      : "Enables proximity alerts in background"}
                  </Text>
                </View>
                <Ionicons
                  name={settings.locationAccess === opt ? "checkmark-circle" : "ellipse-outline"}
                  size={22}
                  color={settings.locationAccess === opt ? ACCENT : theme.tabIconDefault}
                />
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Language
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {languages.map((lang, index) => (
              <Pressable
                key={lang.code}
                style={[
                  styles.settingRow,
                  index < languages.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: theme.border,
                  },
                ]}
                onPress={() => settings.setLanguage(lang.code)}
              >
                <View style={[styles.settingIconWrap, { backgroundColor: ACCENT + "18" }]}>
                  <MaterialIcons name="language" size={18} color={ACCENT} />
                </View>
                <View style={styles.settingContent}>
                  <Text style={[styles.settingLabel, { color: theme.text }]}>{lang.label}</Text>
                </View>
                {settings.language === lang.code && (
                  <Ionicons name="checkmark-circle" size={22} color={ACCENT} />
                )}
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Help
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SettingRow
              icon="bulb"
              iconColor={Colors.shared.golden}
              label="Tips & FAQ"
              description="How to get the best answers from your guide"
              theme={theme}
              onPress={() => setShowTips(true)}
              right={<Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            About
          </Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.aboutHeader}>
              <Image source={APP_ICON} style={styles.appIcon} />
              <View style={styles.aboutHeaderInfo}>
                <Text style={[styles.appName, { color: theme.text }]}>Aina Adventures</Text>
                <View style={[styles.versionBadge, { backgroundColor: ACCENT + "18" }]}>
                  <Text style={[styles.versionText, { color: ACCENT }]}>v1.0.0</Text>
                </View>
              </View>
            </View>
            <View style={[styles.aboutDivider, { backgroundColor: theme.border }]} />
            <Pressable
              style={styles.aboutLinkRow}
              onPress={() => Linking.openURL(new URL("/privacy", getApiUrl()).toString())}
            >
              <View style={[styles.settingIconWrap, { backgroundColor: Colors.shared.koa + "18" }]}>
                <Ionicons name="shield-checkmark" size={18} color={Colors.shared.koa} />
              </View>
              <Text style={[styles.aboutLinkText, { color: theme.text }]}>Privacy Policy</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
            <View style={[styles.aboutDivider, { backgroundColor: theme.border }]} />
            <Pressable
              style={styles.aboutLinkRow}
              onPress={() => Linking.openURL(new URL("/terms", getApiUrl()).toString())}
            >
              <View style={[styles.settingIconWrap, { backgroundColor: Colors.shared.sunset + "18" }]}>
                <Ionicons name="document-text" size={18} color={Colors.shared.sunset} />
              </View>
              <Text style={[styles.aboutLinkText, { color: theme.text }]}>Terms of Service</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.creditRow}>
              <Ionicons name="flash" size={16} color={Colors.shared.sunset} />
              <Text style={[styles.creditText, { color: theme.textSecondary }]}>
                Powered by <Text style={[styles.creditBold, { color: theme.text }]}>Grok xAI</Text>
              </Text>
            </View>
            <View style={[styles.aboutDivider, { backgroundColor: theme.border }]} />
            <View style={styles.creditRow}>
              <Ionicons name="business" size={16} color={ACCENT} />
              <Text style={[styles.creditText, { color: theme.textSecondary }]}>
                Built by <Text style={[styles.creditBold, { color: theme.text }]}>Mana Voyage LLC</Text>
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <Ionicons name="leaf" size={14} color={Colors.shared.palmGreen} />
          <Text style={[styles.footerText, { color: theme.textSecondary }]}>
            Made with aloha in Hawai'i
          </Text>
          <Text style={[styles.footerCopyright, { color: theme.textSecondary }]}>
            {"\u00A9"} 2026 Aina Adventures
          </Text>
        </View>
      </ScrollView>

      <TipsModal visible={showTips} onClose={() => setShowTips(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
    paddingLeft: 4,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowColor: "#000",
    elevation: 3,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  settingIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  settingContent: {
    flex: 1,
    gap: 2,
  },
  settingLabel: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  settingDesc: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  segmentedControl: {
    flexDirection: "row",
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  segmentBtnActive: {
    borderColor: "transparent",
  },
  segmentText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#888",
  },
  segmentTextActive: {
    color: "#FFFFFF",
  },
  privacyOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    paddingLeft: 60,
    gap: 12,
  },
  privacyOptionContent: {
    flex: 1,
    gap: 2,
  },
  privacyLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  privacyDesc: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  aboutHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 14,
  },
  appIcon: {
    width: 56,
    height: 56,
    borderRadius: 14,
  },
  aboutHeaderInfo: {
    flex: 1,
    gap: 6,
  },
  appName: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  versionBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  versionText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  aboutDivider: {
    height: 1,
    marginHorizontal: 14,
  },
  aboutLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  aboutLinkText: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  creditRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 10,
  },
  creditText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  creditBold: {
    fontFamily: "Inter_600SemiBold",
  },
  footer: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginTop: 8,
    marginBottom: 24,
  },
  footerText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  footerCopyright: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
});
