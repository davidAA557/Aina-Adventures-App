import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TextInput,
  Pressable,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Video, ResizeMode } from "expo-av";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/constants/theme";
import { guides, Guide } from "@/constants/guides";
import { apiRequest } from "@/lib/query-client";
import { useState, useCallback, useRef } from "react";

interface Message {
  id: string;
  text: string;
  sender: "user" | "guide";
  timestamp: number;
}

function MessageBubble({
  message,
  guide,
}: {
  message: Message;
  guide: Guide;
}) {
  const isUser = message.sender === "user";

  return (
    <View
      style={[
        styles.bubbleRow,
        isUser ? styles.bubbleRowUser : styles.bubbleRowGuide,
      ]}
    >
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.bubbleUser, { backgroundColor: guide.color }]
            : [styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }],
        ]}
      >
        {!isUser && (
          <Text style={[styles.bubbleName, { color: guide.color }]}>
            {guide.name}
          </Text>
        )}
        <Text style={[styles.bubbleText, { color: "#FFFFFF" }]}>
          {message.text}
        </Text>
      </View>
    </View>
  );
}

function TypingIndicator({ guide }: { guide: Guide }) {
  return (
    <View style={[styles.bubbleRow, styles.bubbleRowGuide]}>
      <View
        style={[
          styles.bubble,
          styles.bubbleGuide,
          { backgroundColor: "rgba(0,0,0,0.55)" },
        ]}
      >
        <View style={styles.typingDots}>
          <ActivityIndicator size="small" color={guide.color} />
          <Text style={styles.typingText}>
            {guide.name} is thinking...
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { guideId } = useLocalSearchParams<{ guideId: string }>();
  const insets = useSafeAreaInsets();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);

  const guide = guides.find((g) => g.id === guideId);

  if (!guide) {
    return (
      <View style={styles.container}>
        <Text style={{ color: "#FFF" }}>Guide not found</Text>
      </View>
    );
  }

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (!text || isLoading) return;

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

    setMessages((prev) => [userMsg, ...prev]);
    setInputText("");
    setIsLoading(true);

    conversationRef.current.push({ role: "user", content: text });

    try {
      const response = await apiRequest("POST", "/api/chat", {
        guideId: guide.id,
        messages: conversationRef.current,
      });

      const data = await response.json();
      const replyText = data.reply || "Hmm, try ask me again yeah?";

      conversationRef.current.push({ role: "assistant", content: replyText });

      const guideMsg: Message = {
        id: msgId + "-g",
        text: replyText,
        sender: "guide",
        timestamp: Date.now(),
      };

      setMessages((prev) => [guideMsg, ...prev]);
    } catch (err: any) {
      console.error("Chat error:", err.message);

      const fallbackReply =
        guide.echoReplies[Math.floor(Math.random() * guide.echoReplies.length)];

      conversationRef.current.push({ role: "assistant", content: fallbackReply });

      const guideMsg: Message = {
        id: msgId + "-g",
        text: fallbackReply,
        sender: "guide",
        timestamp: Date.now(),
      };

      setMessages((prev) => [guideMsg, ...prev]);
    } finally {
      setIsLoading(false);
    }
  }, [inputText, guide, isLoading]);

  const renderListHeader = useCallback(() => {
    if (!isLoading) return null;
    return <TypingIndicator guide={guide} />;
  }, [isLoading, guide]);

  return (
    <View style={styles.container}>
      <Video
        source={guide.video}
        style={styles.backgroundVideo}
        resizeMode={ResizeMode.CONTAIN}
        isLooping
        shouldPlay
        isMuted={false}
        volume={0.25}
      />

      <LinearGradient
        colors={[
          "rgba(0,0,0,0.5)",
          "rgba(0,0,0,0.1)",
          "rgba(0,0,0,0.1)",
          "rgba(0,0,0,0.6)",
        ]}
        locations={[0, 0.2, 0.6, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <View
          style={[
            styles.chatHeader,
            { paddingTop: topPadding + 8 },
          ]}
        >
          <Pressable
            style={styles.backButton}
            onPress={() => router.back()}
            hitSlop={10}
          >
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerInfo}>
            <Text style={styles.headerName}>
              {guide.name}
            </Text>
            {isLoading && (
              <Text style={[styles.headerStatus, { color: guide.color }]}>
                Typing...
              </Text>
            )}
          </View>
        </View>

        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <MessageBubble message={item} guide={guide} />
          )}
          inverted
          contentContainerStyle={styles.messageList}
          scrollEnabled={!!messages.length}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={renderListHeader}
          ListEmptyComponent={
            <View style={styles.emptyChat}>
              <Text style={styles.emptyChatTitle}>
                Talk story with {guide.name}
              </Text>
              <Text style={styles.emptyChatText}>
                {guide.description}
              </Text>
            </View>
          }
        />

        <View
          style={[
            styles.inputContainer,
            { paddingBottom: bottomPadding + 8 },
          ]}
        >
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              placeholder={`Message ${guide.name}...`}
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
              returnKeyType="default"
              editable={!isLoading}
            />
            <Pressable
              style={[
                styles.sendButton,
                {
                  backgroundColor:
                    inputText.trim() && !isLoading
                      ? guide.color
                      : guide.color + "40",
                },
              ]}
              onPress={sendMessage}
              disabled={!inputText.trim() || isLoading}
            >
              <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  backgroundVideo: {
    ...StyleSheet.absoluteFillObject,
    top: -40,
    bottom: -40,
    transform: [{ scale: 0.75 }],
  },
  overlay: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: "#FFFFFF",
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
    marginBottom: 10,
    maxWidth: "85%",
  },
  bubbleRowUser: {
    alignSelf: "flex-end",
  },
  bubbleRowGuide: {
    alignSelf: "flex-start",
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
  bubbleName: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    marginBottom: 3,
  },
  bubbleText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
  typingDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  typingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.7)",
  },
  inputContainer: {
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: "#FFFFFF",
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
  emptyChatTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
    textAlign: "center",
    color: "#FFFFFF",
  },
  emptyChatText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
    color: "rgba(255,255,255,0.7)",
  },
});
