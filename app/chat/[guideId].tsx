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
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/constants/theme";
import { guides, Guide } from "@/constants/guides";
import { apiRequest } from "@/lib/query-client";
import { useState, useCallback, useRef, useEffect } from "react";
import { useIsFocused } from "@react-navigation/native";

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

function TypingIndicator({ guide, theme }: { guide: Guide; theme: any }) {
  return (
    <View style={[styles.bubbleRow, styles.bubbleRowGuide]}>
      <Image
        source={guide.avatar}
        style={styles.bubbleAvatar}
        contentFit="cover"
      />
      <View
        style={[
          styles.bubble,
          styles.bubbleGuide,
          { backgroundColor: theme.surfaceElevated },
        ]}
      >
        <View style={styles.typingDots}>
          <ActivityIndicator size="small" color={guide.color} />
          <Text
            style={[
              styles.typingText,
              { color: theme.textSecondary },
            ]}
          >
            {guide.name} is thinking...
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { guideId } = useLocalSearchParams<{ guideId: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);

  const guide = guides.find((g) => g.id === guideId);
  const videoSource = guide?.video || guides[0].video;

  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    if (isFocused && guide) {
      player.play();
    } else {
      player.pause();
    }
    return () => {
      player.pause();
    };
  }, [isFocused, guide, player]);

  if (!guide) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>Guide not found</Text>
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
    return <TypingIndicator guide={guide} theme={theme} />;
  }, [isLoading, guide, theme]);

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
        <View style={styles.headerAvatarContainer}>
          <VideoView
            player={player}
            style={styles.headerAvatar}
            nativeControls={false}
            contentFit="cover"
          />
        </View>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: theme.text }]}>
            {guide.name}
          </Text>
          <Text style={[styles.headerStatus, { color: guide.color }]}>
            {isLoading ? "Typing..." : "Online"}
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
        ListHeaderComponent={renderListHeader}
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <View style={styles.emptyChatAvatarContainer}>
              <VideoView
                player={player}
                style={styles.emptyChatAvatar}
                nativeControls={false}
                contentFit="cover"
              />
            </View>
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
  headerAvatarContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: "hidden",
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
  typingDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  typingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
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
  emptyChatAvatarContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    overflow: "hidden",
    marginBottom: 16,
  },
  emptyChatAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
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
