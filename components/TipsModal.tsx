import React from "react";
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Modal,
  ScrollView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";

interface TipsModalProps {
  visible: boolean;
  onClose: () => void;
}

const ACCENT = Colors.shared.ocean;

interface TipItem {
  icon: string;
  iconColor: string;
  title: string;
  body: string;
}

interface TipSection {
  heading: string;
  items: TipItem[];
}

const SECTIONS: TipSection[] = [
  {
    heading: "Getting Better Answers",
    items: [
      {
        icon: "location",
        iconColor: Colors.shared.ocean,
        title: "Mention where you are",
        body: "Tell the guide which island or area you're exploring. \"I'm in Waikiki\" or \"heading to the North Shore\" gives much more relevant answers than a vague question.",
      },
      {
        icon: "people",
        iconColor: Colors.shared.palmGreen,
        title: "Share your group",
        body: "Traveling with kids, elderly family, or first-timers? Say so. The guide tailors recommendations to your group — family-friendly beaches, easy hikes, and so on.",
      },
      {
        icon: "search",
        iconColor: Colors.shared.golden,
        title: "Be specific",
        body: "\"Best snorkeling near Hanauma Bay\" works much better than \"where to snorkel\". Spot names, activity types, and neighborhoods all help narrow down the perfect answer.",
      },
      {
        icon: "chatbubbles",
        iconColor: Colors.shared.turquoise,
        title: "Keep the conversation going",
        body: "The guide remembers what you've said in the session. Follow-up questions like \"Is that good for beginners?\" or \"What time should I go?\" get smarter the longer you chat.",
      },
    ],
  },
  {
    heading: "What Your Guide Can Help With",
    items: [
      {
        icon: "map",
        iconColor: Colors.shared.ocean,
        title: "Spot recommendations",
        body: "Hidden beaches, scenic lookouts, top hiking trails, cultural sites — ask for the best spots by interest, difficulty, or vibe.",
      },
      {
        icon: "book",
        iconColor: Colors.shared.koa,
        title: "Hawaiian history & culture",
        body: "Ask about the stories behind a place, the meaning of a name, traditional practices, or the significance of a site. This is where the guides really shine.",
      },
      {
        icon: "restaurant",
        iconColor: Colors.shared.sunset,
        title: "Food & dining",
        body: "Plate lunch spots, local favorites, shave ice, poke — ask by neighborhood or craving and the guide will point you toward something authentic.",
      },
      {
        icon: "calendar",
        iconColor: Colors.shared.palmGreen,
        title: "Day trips & itineraries",
        body: "Say how many days you have and what you're into, and the guide can build you a full itinerary around the islands.",
      },
      {
        icon: "information-circle",
        iconColor: Colors.shared.turquoise,
        title: "Practical tips",
        body: "Parking, sunrise times, what to pack, trail difficulty, snorkel gear needs — ask before you head out to save yourself a wasted trip.",
      },
    ],
  },
  {
    heading: "Good to Know",
    items: [
      {
        icon: "time",
        iconColor: Colors.shared.golden,
        title: "No live data",
        body: "The guides don't have real-time info like current road conditions, live wait times, or today's exact prices. Check official sources for time-sensitive details.",
      },
      {
        icon: "warning",
        iconColor: Colors.shared.coral,
        title: "Not for emergencies",
        body: "For any emergency on land or at sea, always call 911. Ocean safety: heed posted signs and lifeguard instructions — the guides give general advice only.",
      },
      {
        icon: "repeat",
        iconColor: Colors.shared.ocean,
        title: "First message may need context",
        body: "If the very first reply seems off, just add more detail in your next message. The guide improves quickly as it learns what you're looking for.",
      },
      {
        icon: "notifications",
        iconColor: Colors.shared.palmGreen,
        title: "Turn on location for Guide Mode",
        body: "Enable location access in Settings to get automatic audio narration as you drive or walk near spots — no tapping required.",
      },
    ],
  },
];

export default function TipsModal({ visible, onClose }: TipsModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.header,
            {
              paddingTop: topPadding + 12,
              borderBottomColor: theme.border,
              backgroundColor: theme.surface,
            },
          ]}
        >
          <View style={styles.headerLeft} />
          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>Tips & FAQ</Text>
            <Text style={[styles.headerSub, { color: theme.textSecondary }]}>
              Get the most out of your guide
            </Text>
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={22} color={theme.textSecondary} />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomPadding + 32 },
          ]}
        >
          {SECTIONS.map((section) => (
            <View key={section.heading} style={styles.section}>
              <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                {section.heading}
              </Text>
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {section.items.map((item, idx) => (
                  <View
                    key={item.title}
                    style={[
                      styles.tipRow,
                      idx < section.items.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconWrap,
                        { backgroundColor: item.iconColor + "18" },
                      ]}
                    >
                      <Ionicons
                        name={item.icon as any}
                        size={18}
                        color={item.iconColor}
                      />
                    </View>
                    <View style={styles.tipContent}>
                      <Text style={[styles.tipTitle, { color: theme.text }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.tipBody, { color: theme.textSecondary }]}>
                        {item.body}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}

          <View style={[styles.footer, { borderColor: theme.border }]}>
            <Ionicons name="leaf" size={14} color={Colors.shared.palmGreen} />
            <Text style={[styles.footerText, { color: theme.textSecondary }]}>
              Your guide is powered by Grok xAI and gets smarter the more you explore.
            </Text>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    width: 36,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  closeBtn: {
    width: 36,
    alignItems: "flex-end",
  },
  scrollContent: {
    padding: 20,
  },
  section: {
    marginBottom: 28,
  },
  sectionHeading: {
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
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowColor: "#000",
    elevation: 2,
  },
  tipRow: {
    flexDirection: "row",
    padding: 14,
    gap: 12,
    alignItems: "flex-start",
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  tipContent: {
    flex: 1,
    gap: 4,
  },
  tipTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: -0.1,
  },
  tipBody: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
  },
  footer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingTop: 4,
  },
  footerText: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
});
