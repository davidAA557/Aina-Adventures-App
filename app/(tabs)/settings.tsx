import {
  StyleSheet,
  Text,
  View,
  Platform,
  Pressable,
  Switch,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useTheme, useThemeMode } from "@/constants/theme";
import Colors from "@/constants/colors";
import { useState } from "react";

export default function SettingsScreen() {
  const theme = useTheme();
  const { isDark, toggleTheme } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [language, setLanguage] = useState("en");

  const topPadding = Platform.OS === "web" ? 67 : insets.top;

  const languages = [
    { code: "en", label: "English", flag: "US" },
    { code: "ja", label: "Japanese", flag: "JP" },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 12 }]}>
        <Text style={[styles.title, { color: theme.text }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Customize your experience
        </Text>
      </View>

      <View style={styles.content}>
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Appearance
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.langRow}>
              <View style={styles.langInfo}>
                <Ionicons
                  name={isDark ? "moon" : "sunny"}
                  size={20}
                  color={isDark ? Colors.shared.golden : Colors.shared.sunset}
                />
                <Text style={[styles.langLabel, { color: theme.text }]}>
                  Dark Mode
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ false: "#E8EEF0", true: Colors.shared.ocean }}
                thumbColor={isDark ? Colors.shared.golden : "#FFFFFF"}
              />
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            Language
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {languages.map((lang, index) => (
              <Pressable
                key={lang.code}
                style={[
                  styles.langRow,
                  index < languages.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: theme.border,
                  },
                ]}
                onPress={() => setLanguage(lang.code)}
              >
                <View style={styles.langInfo}>
                  <MaterialIcons
                    name="language"
                    size={20}
                    color={theme.textSecondary}
                  />
                  <Text style={[styles.langLabel, { color: theme.text }]}>
                    {lang.label}
                  </Text>
                </View>
                {language === lang.code && (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={Colors.shared.ocean}
                  />
                )}
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            About
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.aboutRow}>
              <Text style={[styles.aboutLabel, { color: theme.textSecondary }]}>
                Version
              </Text>
              <Text style={[styles.aboutValue, { color: theme.text }]}>
                1.0.0
              </Text>
            </View>
            <View
              style={[
                styles.aboutRow,
                {
                  borderTopWidth: 1,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.aboutLabel, { color: theme.textSecondary }]}>
                Location
              </Text>
              <Text style={[styles.aboutValue, { color: theme.text }]}>
                O'ahu, Hawai'i
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <Ionicons name="leaf" size={18} color={Colors.shared.palmGreen} />
          <Text style={[styles.footerText, { color: theme.textSecondary }]}>
            Made with aloha in Hawai'i
          </Text>
        </View>
      </View>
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
  content: {
    paddingHorizontal: 20,
    flex: 1,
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
  },
  langRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  langInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  langLabel: {
    fontSize: 16,
    fontFamily: "Inter_500Medium",
  },
  aboutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  aboutLabel: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  aboutValue: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 20,
  },
  footerText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
});
