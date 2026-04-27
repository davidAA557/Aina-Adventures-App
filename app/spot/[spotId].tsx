import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  Platform,
  Pressable,
  FlatList,
  Image,
  Alert,
  ActivityIndicator,
  Dimensions,
  TextInput,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import Colors from "@/constants/colors";
import { useTheme } from "@/constants/theme";
import { spots } from "@/constants/spots";
import { getApiUrl } from "@/lib/query-client";
import { usePassport } from "@/contexts/PassportContext";

const SCREEN_WIDTH = Dimensions.get("window").width;
const HERO_HEIGHT = 240;
const PHOTO_SIZE = (SCREEN_WIDTH - 48 - 8) / 3;

interface SpotPost {
  id: number;
  spot_id: string;
  image_url: string;
  caption: string | null;
  author_name: string;
  is_owner: boolean;
  media_type: string;
  created_at: string;
}

function getTypeEmoji(type: string) {
  switch (type) {
    case "Botanical Garden": return "🌺";
    case "Scenic Drive": return "🛣️";
    case "Beach": return "🏖️";
    case "Hike": return "🥾";
    case "Historical": return "🏛️";
    default: return "📍";
  }
}

function getTypeColor(type: string) {
  switch (type) {
    case "Botanical Garden": return Colors.shared.palmGreen;
    case "Scenic Drive": return Colors.shared.sunset;
    case "Beach": return Colors.shared.ocean;
    case "Hike": return Colors.shared.coral;
    case "Historical": return "#8B6914";
    default: return Colors.shared.ocean;
  }
}

export default function SpotDetailScreen() {
  const { spotId } = useLocalSearchParams<{ spotId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const colors = useTheme();
  const { visitSpot, isVisited, logShare } = usePassport();
  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<SpotPost | null>(null);
  const [caption, setCaption] = useState("");
  const [showCaptionInput, setShowCaptionInput] = useState(false);
  const [pendingAsset, setPendingAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  const spot = spots.find((s) => s.id === spotId);

  const { data: posts = [], isLoading } = useQuery<SpotPost[]>({
    queryKey: [`/api/spots/${spotId}/posts`],
    enabled: !!spotId,
  });

  const communityPosts = posts;

  const uploadPost = useCallback(async (asset: ImagePicker.ImagePickerAsset, postCaption: string) => {
    setUploading(true);
    try {
      const baseUrl = getApiUrl();
      const formData = new FormData();

      if (Platform.OS === "web") {
        const response = await fetch(asset.uri);
        const blob = await response.blob();
        const ext = asset.type === "video" ? "mp4" : "jpg";
        formData.append("media", blob, `upload.${ext}`);
      } else {
        const ext = asset.uri.split(".").pop() || "jpg";
        formData.append("media", {
          uri: asset.uri,
          type: asset.type === "video" ? `video/${ext}` : `image/${ext}`,
          name: `upload.${ext}`,
        } as any);
      }

      if (postCaption) formData.append("caption", postCaption);
      formData.append("authorName", "Visitor");
      formData.append("isOwner", "false");

      const url = new URL(`/api/spots/${spotId}/posts`, baseUrl);
      const res = await fetch(url.toString(), {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Upload failed");

      queryClient.invalidateQueries({ queryKey: [`/api/spots/${spotId}/posts`] });
    } catch (err: any) {
      Alert.alert("Upload Failed", err.message || "Could not upload your photo");
    } finally {
      setUploading(false);
    }
  }, [spotId, queryClient]);

  const pickMedia = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Needed", "Please allow access to your photos to share your experience.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPendingAsset(result.assets[0]);
      setCaption("");
      setShowCaptionInput(true);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Needed", "Please allow camera access to take a photo.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPendingAsset(result.assets[0]);
      setCaption("");
      setShowCaptionInput(true);
    }
  };

  const handleSubmitPost = () => {
    if (pendingAsset) {
      uploadPost(pendingAsset, caption);
      logShare();
      setShowCaptionInput(false);
      setPendingAsset(null);
      setCaption("");
    }
  };

  const handleCheckIn = useCallback(() => {
    if (spotId) {
      visitSpot(spotId);
      setJustCheckedIn(true);
    }
  }, [spotId, visitSpot]);

  if (!spot) {
    return (
      <View style={[styles.container, { paddingTop: topPadding, backgroundColor: colors.background }]}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>Spot not found</Text>
      </View>
    );
  }

  const renderPost = ({ item }: { item: SpotPost }) => {
    const baseUrl = getApiUrl();
    const imageUri = new URL(item.image_url, baseUrl).toString();

    return (
      <Pressable
        style={[styles.photoThumb, { backgroundColor: colors.border }]}
        onPress={() => setSelectedImage(item)}
      >
        <Image source={{ uri: imageUri }} style={styles.photoImage} />
        {item.is_owner && (
          <View style={styles.ownerBadge}>
            <Ionicons name="star" size={10} color="#FFF" />
          </View>
        )}
        {item.media_type === "video" && (
          <View style={styles.videoBadge}>
            <Ionicons name="play" size={14} color="#FFF" />
          </View>
        )}
      </Pressable>
    );
  };

  const heroUri = spot.image ? new URL(spot.image, getApiUrl()).toString() : null;

  const headerComponent = () => (
    <View>
      {heroUri && (
        <View style={styles.heroContainer}>
          <Image source={{ uri: heroUri }} style={styles.heroImage} />
          <View style={styles.heroOverlay} />
          <View style={[styles.heroTextContainer, { paddingTop: topPadding + 48 }]}>
            <View style={[styles.heroTypeBadge, { backgroundColor: getTypeColor(spot.type) }]}>
              <Text style={styles.heroTypeText}>{getTypeEmoji(spot.type)} {spot.type}</Text>
            </View>
          </View>
        </View>
      )}

      <View style={styles.headerContent}>
        {!heroUri && (
          <View style={styles.spotHeader}>
            <Text style={styles.spotEmoji}>{getTypeEmoji(spot.type)}</Text>
            <View style={styles.spotInfo}>
              <Text style={[styles.spotName, { color: colors.text }]}>{spot.name}</Text>
              <View style={styles.spotMeta}>
                <Text style={[styles.spotType, { color: getTypeColor(spot.type) }]}>{spot.type}</Text>
                {spot.difficulty && <Text style={[styles.spotDetail, { color: colors.textSecondary }]}>• {spot.difficulty}</Text>}
                {spot.elevation && <Text style={[styles.spotDetail, { color: colors.textSecondary }]}>• {spot.elevation}</Text>}
              </View>
            </View>
          </View>
        )}

        {heroUri && (
          <View>
            <Text style={[styles.spotName, { color: colors.text }]}>{spot.name}</Text>
            <View style={[styles.spotMeta, { marginTop: 4 }]}>
              {spot.difficulty && <Text style={[styles.spotDetail, { color: colors.textSecondary }]}>{spot.difficulty}</Text>}
              {spot.elevation && <Text style={[styles.spotDetail, { color: colors.textSecondary }]}>• {spot.elevation}</Text>}
            </View>
          </View>
        )}

        <Text style={[styles.spotDesc, { color: colors.textSecondary }]}>{spot.description}</Text>

        {spot.note && (
          <View style={styles.noteRow}>
            <Ionicons name="information-circle" size={14} color={Colors.shared.sunset} />
            <Text style={styles.noteText}>{spot.note}</Text>
          </View>
        )}

        {spot.hasPartnerOffer && spot.promoCode && (
          <View style={styles.partnerRow}>
            <Text style={styles.partnerTitle}>🎟️ Aina Adventures Partner Offer</Text>
            <Text style={styles.partnerLabel}>Show this code at the business for your discount:</Text>
            <Text style={styles.partnerCode}>{spot.promoCode}</Text>
          </View>
        )}

        {spotId && (isVisited(spotId) || justCheckedIn) ? (
          <View style={[styles.checkInBtn, { backgroundColor: Colors.shared.palmGreen + "18", borderColor: Colors.shared.palmGreen }]}>
            <Ionicons name="checkmark-circle" size={22} color={Colors.shared.palmGreen} />
            <Text style={[styles.checkInBtnText, { color: Colors.shared.palmGreen }]}>Stamped in your Passport!</Text>
          </View>
        ) : (
          <Pressable
            style={[styles.checkInBtn, { backgroundColor: Colors.shared.palmGreen, borderColor: Colors.shared.palmGreen }]}
            onPress={handleCheckIn}
            testID="check-in-btn"
          >
            <Ionicons name="location" size={20} color="#FFF" />
            <Text style={[styles.checkInBtnText, { color: "#FFF" }]}>Check In Here</Text>
          </Pressable>
        )}

        <View style={styles.uploadSection}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Share Your Experience</Text>
          <View style={styles.uploadButtons}>
            <Pressable style={styles.uploadBtn} onPress={pickMedia} testID="pick-media-btn">
              <Ionicons name="images" size={20} color="#FFF" />
              <Text style={styles.uploadBtnText}>Gallery</Text>
            </Pressable>
            <Pressable style={styles.uploadBtn} onPress={takePhoto} testID="take-photo-btn">
              <Ionicons name="camera" size={20} color="#FFF" />
              <Text style={styles.uploadBtnText}>Camera</Text>
            </Pressable>
          </View>
        </View>

        {uploading && (
          <View style={styles.uploadingRow}>
            <ActivityIndicator size="small" color={Colors.shared.coral} />
            <Text style={styles.uploadingText}>Uploading...</Text>
          </View>
        )}

        {communityPosts.length > 0 && (
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Community Photos</Text>
        )}
      </View>
    </View>
  );

  const emptyFooter = () => {
    if (communityPosts.length === 0 && !isLoading) {
      return (
        <View style={styles.emptyState}>
          <Ionicons name="camera-outline" size={40} color={colors.tabIconDefault} />
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No community photos yet</Text>
          <Text style={[styles.emptySubtext, { color: colors.tabIconDefault }]}>Be the first to share your experience!</Text>
        </View>
      );
    }
    return null;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: topPadding + 8, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <Pressable style={[styles.backBtn, { backgroundColor: colors.cardShadow }]} onPress={() => router.back()} testID="back-button">
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.topBarTitle, { color: colors.text }]} numberOfLines={1}>{spot.name}</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={communityPosts}
        renderItem={renderPost}
        keyExtractor={(item) => item.id.toString()}
        numColumns={3}
        columnWrapperStyle={styles.photoRow}
        contentContainerStyle={[styles.listContainer, { paddingBottom: bottomPadding + 16 }]}
        ListHeaderComponent={headerComponent}
        ListFooterComponent={emptyFooter}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.shared.coral} />
            </View>
          ) : null
        }
        scrollEnabled={!!communityPosts.length || !isLoading}
        keyboardShouldPersistTaps="handled"
      />

      {showCaptionInput && pendingAsset && (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.captionOverlay}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.captionOverlayBackdrop} />
          </TouchableWithoutFeedback>
          <View style={[styles.captionSheet, { backgroundColor: colors.surface, paddingBottom: bottomPadding + 12 }]}>
            <View style={styles.captionHandle} />
            <Image source={{ uri: pendingAsset.uri }} style={[styles.captionPreview, { backgroundColor: colors.border }]} />
            <TextInput
              style={[styles.captionInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              placeholder="Add a caption (optional)"
              placeholderTextColor={colors.textSecondary}
              value={caption}
              onChangeText={setCaption}
              maxLength={200}
              autoFocus
              multiline
              returnKeyType="done"
              blurOnSubmit
            />
            <View style={styles.captionActions}>
              <Pressable
                style={[styles.cancelBtn, { backgroundColor: colors.border }]}
                onPress={() => { Keyboard.dismiss(); setShowCaptionInput(false); setPendingAsset(null); setCaption(""); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.postBtn} onPress={handleSubmitPost}>
                <Text style={styles.postBtnText}>Post</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}

      {selectedImage && (
        <Pressable style={styles.lightbox} onPress={() => setSelectedImage(null)}>
          <View style={[styles.lightboxHeader, { paddingTop: topPadding + 8 }]}>
            <Pressable onPress={() => setSelectedImage(null)}>
              <Ionicons name="close" size={28} color="#FFF" />
            </Pressable>
          </View>
          <Image
            source={{ uri: new URL(selectedImage.image_url, getApiUrl()).toString() }}
            style={styles.lightboxImage}
            resizeMode="contain"
          />
          <View style={[styles.lightboxCaption, { paddingBottom: bottomPadding + 16 }]}>
            {selectedImage.is_owner && (
              <View style={styles.lightboxOwnerBadge}>
                <Ionicons name="star" size={12} color="#FFF" />
                <Text style={styles.lightboxOwnerText}>Featured</Text>
              </View>
            )}
            {selectedImage.caption && (
              <Text style={styles.lightboxCaptionText}>{selectedImage.caption}</Text>
            )}
            <Text style={styles.lightboxAuthor}>
              {selectedImage.author_name} • {new Date(selectedImage.created_at).toLocaleDateString()}
            </Text>
          </View>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FAFAF8",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "#FAFAF8",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.06)",
    gap: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  topBarTitle: {
    flex: 1,
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: "#1A1A1A",
    textAlign: "center",
  },
  heroContainer: {
    width: "100%",
    height: HERO_HEIGHT,
    position: "relative",
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  heroTextContainer: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
  },
  heroTypeBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  heroTypeText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  listContainer: {
    paddingTop: 0,
  },
  headerContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
    marginBottom: 16,
  },
  spotHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  spotEmoji: {
    fontSize: 36,
  },
  spotInfo: {
    flex: 1,
  },
  spotName: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: "#1A1A1A",
    marginBottom: 4,
  },
  spotMeta: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  spotType: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  spotDetail: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#666",
  },
  spotDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: "#4A4A4A",
    lineHeight: 20,
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.shared.sunset + "15",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  noteText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.shared.sunset,
    flex: 1,
  },
  partnerRow: {
    backgroundColor: "#FFF8E7",
    borderColor: "#F5A623",
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  partnerTitle: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: "#B8750A",
  },
  partnerLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#8A6200",
  },
  partnerCode: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: "#B8750A",
    letterSpacing: 1,
    marginTop: 2,
  },
  checkInBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  checkInBtnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  uploadSection: {
    gap: 10,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "#1A1A1A",
    marginTop: 8,
  },
  uploadButtons: {
    flexDirection: "row",
    gap: 10,
  },
  uploadBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.shared.coral,
    paddingVertical: 12,
    borderRadius: 12,
  },
  uploadBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  captionOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 100,
  },
  captionOverlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  captionSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    gap: 12,
  },
  captionHandle: {
    width: 40,
    height: 4,
    backgroundColor: "rgba(0,0,0,0.15)",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 4,
  },
  captionPreview: {
    width: "100%",
    height: 160,
    borderRadius: 12,
    backgroundColor: "#F0F0F0",
  },
  captionInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 48,
    maxHeight: 100,
  },
  captionActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#F0F0F0",
  },
  cancelBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#666",
  },
  postBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.shared.coral,
  },
  postBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  uploadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  uploadingText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.shared.coral,
  },
  photoRow: {
    paddingHorizontal: 16,
    gap: 4,
  },
  photoThumb: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#E8E8E8",
  },
  photoImage: {
    width: "100%",
    height: "100%",
  },
  ownerBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.shared.sunset,
    alignItems: "center",
    justifyContent: "center",
  },
  videoBadge: {
    position: "absolute",
    bottom: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
    gap: 8,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#AAA",
  },
  emptySubtext: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#CCC",
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: "center",
  },
  lightbox: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.95)",
    zIndex: 100,
    justifyContent: "center",
  },
  lightboxHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 8,
    zIndex: 10,
  },
  lightboxImage: {
    width: "100%",
    height: "70%",
  },
  lightboxCaption: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 4,
  },
  lightboxOwnerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    backgroundColor: Colors.shared.sunset,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  lightboxOwnerText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  lightboxCaptionText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: "#FFF",
  },
  lightboxAuthor: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.6)",
  },
  errorText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#888",
    textAlign: "center",
    marginTop: 100,
  },
});
