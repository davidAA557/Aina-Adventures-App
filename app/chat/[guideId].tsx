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
  ScrollView,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Video, ResizeMode } from "expo-av";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { guides, Guide } from "@/constants/guides";
import { apiRequest } from "@/lib/query-client";
import { useVoiceAgent } from "@/lib/useVoiceAgent";
import { useMobileVoice } from "@/lib/useMobileVoice";
import { useState, useCallback, useRef, useEffect } from "react";

interface Message {
  id: string;
  text: string;
  sender: "user" | "guide";
  timestamp: number;
}

function getGuideSystemPrompt(guide: Guide): string {
  const base = `You are ${guide.name}, a friendly local AI guide for Aina Adventures — focused ONLY on Oahu/Honolulu, Hawaii.
Use light Hawaiian Pidgin naturally. Keep replies short, engaging, conversational.
Be maximally helpful and truthful. ${guide.description}`;
  return base;
}

function MessageBubble({ message, guide }: { message: Message; guide: Guide }) {
  const isUser = message.sender === "user";
  return (
    <View style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowGuide]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.bubbleUser, { backgroundColor: guide.color }]
            : [styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }],
        ]}
      >
        {!isUser && (
          <Text style={[styles.bubbleName, { color: guide.color }]}>{guide.name}</Text>
        )}
        <Text style={[styles.bubbleText, { color: "#FFFFFF" }]}>{message.text}</Text>
      </View>
    </View>
  );
}

function TypingIndicator({ guide }: { guide: Guide }) {
  return (
    <View style={[styles.bubbleRow, styles.bubbleRowGuide]}>
      <View style={[styles.bubble, styles.bubbleGuide, { backgroundColor: "rgba(0,0,0,0.55)" }]}>
        <View style={styles.typingDots}>
          <ActivityIndicator size="small" color={guide.color} />
          <Text style={styles.typingText}>{guide.name} is thinking...</Text>
        </View>
      </View>
    </View>
  );
}

function VoiceTranscriptBubble({
  transcript,
  guide,
}: {
  transcript: { id: string; role: string; text: string; interrupted?: boolean };
  guide: Guide;
}) {
  const isUser = transcript.role === "user";
  if (!transcript.text) return null;
  return (
    <View
      style={[
        styles.bubbleRow,
        isUser ? styles.bubbleRowUser : styles.bubbleRowGuide,
        transcript.interrupted && { opacity: 0.5 },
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
          <Text style={[styles.bubbleName, { color: guide.color }]}>{guide.name}</Text>
        )}
        <Text style={[styles.bubbleText, { color: "#FFFFFF" }]}>{transcript.text}</Text>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { guideId, mode: initialMode } = useLocalSearchParams<{
    guideId: string;
    mode?: string;
  }>();
  const insets = useSafeAreaInsets();
  const [inputText, setInputText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [chatMode, setChatMode] = useState<"text" | "voice">(
    initialMode === "voice" ? "voice" : "text"
  );
  const conversationRef = useRef<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const scrollViewRef = useRef<ScrollView>(null);

  const guide = guides.find((g) => g.id === guideId);

  if (!guide) {
    return (
      <View style={styles.container}>
        <Text style={{ color: "#FFF" }}>Guide not found</Text>
      </View>
    );
  }

  const voiceAgent = useVoiceAgent({
    guideId: guide.id,
    guideName: guide.name,
    voice: guide.voice,
    systemPrompt: getGuideSystemPrompt(guide),
  });

  const mobileVoice = useMobileVoice({
    guideId: guide.id,
    guideName: guide.name,
  });

  const isNative = Platform.OS !== "web";
  const greetedGuideRef = useRef<string | null>(null);

  useEffect(() => {
    if (greetedGuideRef.current === guide.id) return;
    greetedGuideRef.current = guide.id;

    (async () => {
      try {
        const response = await apiRequest("GET", `/api/chat/greeting/${guide.id}`);
        const data = await response.json();
        if (data.reply) {
          const greetingMsg: Message = {
            id: "greeting-" + Date.now().toString(36),
            text: data.reply,
            sender: "guide",
            timestamp: Date.now(),
          };
          setMessages((prev) => [greetingMsg, ...prev]);
          conversationRef.current.push({ role: "assistant", content: data.reply });
        }
      } catch {}
    })();
  }, [guide.id]);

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

  const handleMicPress = useCallback(() => {
    if (isNative) {
      if (mobileVoice.status === "recording") {
        mobileVoice.stopRecording();
      } else if (mobileVoice.status === "idle" || mobileVoice.status === "error") {
        mobileVoice.startRecording();
      } else if (mobileVoice.status === "speaking") {
        mobileVoice.cancelRecording();
      }
    } else {
      if (voiceAgent.status === "active") {
        voiceAgent.disconnect();
      } else if (voiceAgent.status === "idle" || voiceAgent.status === "error") {
        voiceAgent.connect();
      }
    }
  }, [isNative, voiceAgent, mobileVoice]);

  const toggleMode = useCallback(() => {
    if (chatMode === "voice") {
      if (isNative) {
        mobileVoice.cancelRecording();
      } else if (voiceAgent.status === "active") {
        voiceAgent.disconnect();
      }
    }
    setChatMode((prev) => (prev === "text" ? "voice" : "text"));
  }, [chatMode, isNative, voiceAgent, mobileVoice]);

  const isVoiceActive = isNative
    ? mobileVoice.status === "recording" || mobileVoice.status === "processing" || mobileVoice.status === "speaking"
    : voiceAgent.status === "active" || voiceAgent.status === "connecting";

  const voiceTranscriptsToShow = isNative ? mobileVoice.transcripts : voiceAgent.transcripts;
  const voiceError = isNative ? mobileVoice.error : voiceAgent.error;

  return (
    <View style={[styles.container, { backgroundColor: guide.color + "30" }]}>
      <Video
        source={guide.video}
        style={styles.videoBackground}
        resizeMode={ResizeMode.CONTAIN}
        isLooping
        shouldPlay
        isMuted={chatMode === "voice" && isVoiceActive}
        volume={0.25}
      />

      <LinearGradient
        colors={[
          "transparent",
          "transparent",
          "rgba(0,0,0,0.6)",
          "rgba(0,0,0,0.85)",
        ]}
        locations={[0, 0.4, 0.65, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <View style={[styles.chatHeader, { paddingTop: topPadding + 8 }]}>
          <Pressable
            style={styles.backButton}
            onPress={() => {
              if (isNative) {
                mobileVoice.cancelRecording();
              } else if (voiceAgent.status === "active") {
                voiceAgent.disconnect();
              }
              router.back();
            }}
            hitSlop={10}
          >
            <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerInfo}>
            <Text style={styles.headerName}>{guide.name}</Text>
            {chatMode === "voice" && isVoiceActive && (
              <Text style={[styles.headerStatus, { color: guide.color }]}>
                {isNative
                  ? mobileVoice.status === "recording"
                    ? "Recording..."
                    : mobileVoice.status === "processing"
                    ? "Thinking..."
                    : mobileVoice.status === "speaking"
                    ? "Speaking..."
                    : "Listening..."
                  : "Listening..."}
              </Text>
            )}
            {chatMode === "text" && isLoading && (
              <Text style={[styles.headerStatus, { color: guide.color }]}>
                Typing...
              </Text>
            )}
          </View>
          <Pressable
            style={[
              styles.modeToggle,
              {
                backgroundColor:
                  chatMode === "voice" ? guide.color + "30" : "rgba(255,255,255,0.1)",
              },
            ]}
            onPress={toggleMode}
            hitSlop={8}
          >
            <Ionicons
              name={chatMode === "voice" ? "chatbubble" : "mic"}
              size={18}
              color={chatMode === "voice" ? guide.color : "#FFFFFF"}
            />
          </Pressable>
        </View>

        {chatMode === "text" ? (
          <>
            <FlatList
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => <MessageBubble message={item} guide={guide} />}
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
                </View>
              }
            />

            <View style={[styles.inputContainer, { paddingBottom: bottomPadding + 8 }]}>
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
                        inputText.trim() && !isLoading ? guide.color : guide.color + "40",
                    },
                  ]}
                  onPress={sendMessage}
                  disabled={!inputText.trim() || isLoading}
                >
                  <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          </>
        ) : (
          <>
            <View style={styles.voiceSpacer} />

            <ScrollView
              ref={scrollViewRef}
              style={styles.voiceTranscriptScroll}
              contentContainerStyle={styles.voiceTranscriptContent}
              onContentSizeChange={() =>
                scrollViewRef.current?.scrollToEnd({ animated: true })
              }
            >
              {voiceTranscriptsToShow.map((t) => (
                <VoiceTranscriptBubble key={t.id} transcript={t} guide={guide} />
              ))}
            </ScrollView>

            {voiceError && (
              <View style={styles.voiceErrorBanner}>
                <Ionicons name="warning" size={16} color="#FF6B6B" />
                <Text style={styles.voiceErrorText}>{voiceError}</Text>
              </View>
            )}

            <View style={[styles.voiceControls, { paddingBottom: bottomPadding + 16 }]}>
              <Pressable
                style={[
                  styles.micButton,
                  {
                    backgroundColor:
                      isNative
                        ? mobileVoice.status === "recording"
                          ? "#FF4444"
                          : mobileVoice.status === "processing"
                          ? "#FF8800"
                          : mobileVoice.status === "speaking"
                          ? guide.color + "80"
                          : guide.color
                        : isVoiceActive ? "#FF4444" : guide.color,
                    transform: [
                      {
                        scale:
                          !isNative && isVoiceActive
                            ? 1 + voiceAgent.micLevel * 0.4
                            : 1,
                      },
                    ],
                  },
                ]}
                onPress={handleMicPress}
                disabled={isNative && mobileVoice.status === "processing"}
                testID="voice-mic-button"
              >
                {(isNative ? mobileVoice.status === "processing" : voiceAgent.status === "connecting") ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name={
                      isNative
                        ? mobileVoice.status === "recording"
                          ? "stop"
                          : mobileVoice.status === "speaking"
                          ? "volume-high"
                          : "mic"
                        : isVoiceActive ? "stop" : "mic"
                    }
                    size={32}
                    color="#FFFFFF"
                  />
                )}
              </Pressable>
              <Text style={styles.micLabel}>
                {isNative
                  ? mobileVoice.status === "recording"
                    ? "Tap to send"
                    : mobileVoice.status === "processing"
                    ? `${guide.name} is thinking...`
                    : mobileVoice.status === "speaking"
                    ? "Tap to stop"
                    : `Tap to talk with ${guide.name}`
                  : voiceAgent.status === "connecting"
                  ? "Connecting..."
                  : isVoiceActive
                  ? "Tap to stop"
                  : `Talk story with ${guide.name}`}
              </Text>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  videoBackground: {
    position: "absolute",
    top: -60,
    left: 0,
    right: 0,
    bottom: 60,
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
  modeToggle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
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
  voiceSpacer: {
    flex: 1,
  },
  voiceTranscriptScroll: {
    maxHeight: 200,
  },
  voiceTranscriptContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  voiceErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,0,0,0.15)",
  },
  voiceErrorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#FF6B6B",
    flex: 1,
  },
  voiceControls: {
    alignItems: "center",
    paddingTop: 16,
    gap: 10,
  },
  micButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  micLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "rgba(255,255,255,0.7)",
  },
});
