import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TextInput,
  Pressable,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/constants/theme";
import { guides, Guide } from "@/constants/guides";
import { useState, useCallback } from "react";

interface Message {
  id: string;
  text: string;
  sender: "user" | "guide";
  timestamp: number;
}

function MessageBubble({
  message,
  guide,
  theme,
}: {
  message: Message;
  guide: Guide;
  theme: any;
}) {
  const isUser = message.sender === "user";

  return (
    <View
      style={[
        styles.bubbleRow,
        isUser ? styles.bubbleRowUser : styles.bubbleRowGuide,
      ]}
    >
      {!isUser && (
        <Image
          source={guide.avatar}
          style={styles.bubbleAvatar}
          contentFit="cover"
        />
      )}
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.bubbleUser, { backgroundColor: guide.color }]
            : [styles.bubbleGuide, { backgroundColor: theme.surfaceElevated }],
        ]}
      >
        <Text
          style={[
            styles.bubbleText,
            { color: isUser ? "#FFFFFF" : theme.text },
          ]}
        >
          {message.text}
        </Text>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { guideId } = useLocalSearchParams<{ guideId: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  const guide = guides.find((g) => g.id === guideId);

  if (!guide) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>Guide not found</Text>
      </View>
    );
  }

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  const sendMessage = useCallback(() => {
    const text = inputText.trim();
    if (!text) return;

    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    const msgId = Date.now().toString(36) + Math.random().toString(36).slice(2);

    const userMsg: Message = {
      id: msgId + "-u",
      text,
      sender: "user",
      timestamp: Date.now(),
    };

    const randomReply =
      guide.echoReplies[Math.floor(Math.random() * guide.echoReplies.length)];

    const guideMsg: Message = {
      id: msgId + "-g",
      text: randomReply,
      sender: "guide",
      timestamp: Date.now() + 1,
    };

    setMessages((prev) => [guideMsg, userMsg, ...prev]);
    setInputText("");
  }, [inputText, guide]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
    >
      <View
        style={[
          styles.chatHeader,
          {
            paddingTop: topPadding + 8,
            backgroundColor: theme.surface,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={26} color={theme.tint} />
        </Pressable>
        <Image
          source={guide.avatar}
          style={styles.headerAvatar}
          contentFit="cover"
        />
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: theme.text }]}>
            {guide.name}
          </Text>
          <Text style={[styles.headerStatus, { color: guide.color }]}>
            Online
          </Text>
        </View>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MessageBubble message={item} guide={guide} theme={theme} />
        )}
        inverted
        contentContainerStyle={styles.messageList}
        scrollEnabled={!!messages.length}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <Image
              source={guide.avatar}
              style={styles.emptyChatAvatar}
              contentFit="cover"
            />
            <Text style={[styles.emptyChatTitle, { color: theme.text }]}>
              Talk story with {guide.name}
            </Text>
            <Text
              style={[styles.emptyChatText, { color: theme.textSecondary }]}
            >
              {guide.description}
            </Text>
          </View>
        }
      />

      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: bottomPadding + 8,
          },
        ]}
      >
        <View
          style={[
            styles.inputWrapper,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.border,
            },
          ]}
        >
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder={`Message ${guide.name}...`}
            placeholderTextColor={theme.textSecondary}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={500}
            returnKeyType="default"
          />
          <Pressable
            style={[
              styles.sendButton,
              {
                backgroundColor: inputText.trim()
                  ? guide.color
                  : guide.color + "40",
              },
            ]}
            onPress={sendMessage}
            disabled={!inputText.trim()}
          >
            <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  backButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
  },
  headerStatus: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  messageList: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexGrow: 1,
  },
  bubbleRow: {
    flexDirection: "row",
    marginBottom: 12,
    maxWidth: "85%",
  },
  bubbleRowUser: {
    alignSelf: "flex-end",
  },
  bubbleRowGuide: {
    alignSelf: "flex-start",
    alignItems: "flex-end",
  },
  bubbleAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 8,
    marginBottom: 2,
  },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    maxWidth: "100%",
  },
  bubbleUser: {
    borderBottomRightRadius: 4,
  },
  bubbleGuide: {
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
  inputContainer: {
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopWidth: 1,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 100,
    paddingVertical: Platform.OS === "web" ? 8 : 6,
  },
  sendButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyChat: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingVertical: 60,
    transform: [{ scaleY: -1 }],
  },
  emptyChatAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 16,
  },
  emptyChatTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
    textAlign: "center",
  },
  emptyChatText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
});
