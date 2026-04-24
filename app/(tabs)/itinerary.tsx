import { useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  Image,
  Alert,
  Modal,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTheme } from "@/constants/theme";
import Colors from "@/constants/colors";
import { useItinerary, TimeSlot, ItineraryItem, AIGeneratedItem } from "@/contexts/ItineraryContext";
import { spots } from "@/constants/spots";
import { guides } from "@/constants/guides";
import { getApiUrl, apiRequest } from "@/lib/query-client";

const TIME_SLOTS: { key: TimeSlot; label: string; icon: string; color: string }[] = [
  { key: "morning", label: "Morning", icon: "sunny", color: Colors.shared.sunset },
  { key: "afternoon", label: "Afternoon", icon: "partly-sunny", color: Colors.shared.coral },
  { key: "evening", label: "Evening", icon: "moon", color: Colors.shared.ocean },
];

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

function ItemCard({
  item,
  onRemove,
  onUpdateNote,
  onMoveUp,
  onMoveDown,
}: {
  item: ItineraryItem;
  onRemove: () => void;
  onUpdateNote: (note: string) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const colors = useTheme();
  const [editing, setEditing] = useState(false);
  const [noteText, setNoteText] = useState(item.note);
  const imageUri = item.spotImage ? new URL(item.spotImage, getApiUrl()).toString() : null;

  return (
    <View style={[styles.itemCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.itemCardTop}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.itemThumb} />
        ) : (
          <View style={[styles.itemThumb, styles.itemThumbPlaceholder, { backgroundColor: colors.tintLight }]}>
            <Text style={{ fontSize: 20 }}>{getTypeEmoji(item.spotType)}</Text>
          </View>
        )}
        <View style={styles.itemInfo}>
          <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={1}>{item.spotName}</Text>
          <Text style={[styles.itemType, { color: colors.textSecondary }]}>{getTypeEmoji(item.spotType)} {item.spotType}</Text>
        </View>
        <View style={styles.itemActions}>
          <Pressable onPress={onMoveUp} hitSlop={8}>
            <Ionicons name="chevron-up" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable onPress={onMoveDown} hitSlop={8}>
            <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable onPress={onRemove} hitSlop={8}>
            <Ionicons name="trash-outline" size={16} color="#CC4444" />
          </Pressable>
        </View>
      </View>

      {item.note && !editing ? (
        <Pressable onPress={() => { setEditing(true); setNoteText(item.note); }}>
          <Text style={[styles.itemNote, { color: colors.textSecondary }]}>{item.note}</Text>
        </Pressable>
      ) : null}

      {editing ? (
        <View style={styles.noteEditRow}>
          <TextInput
            style={[styles.noteInput, { borderColor: colors.border, color: colors.text }]}
            value={noteText}
            onChangeText={setNoteText}
            placeholder="Add a note..."
            placeholderTextColor={colors.textSecondary}
            multiline
            autoFocus
          />
          <Pressable
            style={styles.noteSaveBtn}
            onPress={() => { onUpdateNote(noteText); setEditing(false); }}
          >
            <Ionicons name="checkmark" size={18} color="#FFF" />
          </Pressable>
        </View>
      ) : !item.note ? (
        <Pressable
          style={styles.addNoteBtn}
          onPress={() => { setEditing(true); setNoteText(""); }}
        >
          <Ionicons name="create-outline" size={14} color={Colors.shared.ocean} />
          <Text style={styles.addNoteText}>Add note</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function AddSpotSheet({
  visible,
  onClose,
  onAdd,
  dayIndex,
  timeSlot,
  existingSpotIds,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (spotId: string) => void;
  dayIndex: number;
  timeSlot: TimeSlot;
  existingSpotIds: string[];
}) {
  const colors = useTheme();
  const [search, setSearch] = useState("");
  const filtered = spots.filter(
    (s) =>
      !existingSpotIds.includes(s.id) &&
      s.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetOverlay} onPress={onClose}>
        <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface }]} onPress={(e) => e.stopPropagation()}>
          <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
          <Text style={[styles.sheetTitle, { color: colors.text }]}>Add to {TIME_SLOTS.find(t => t.key === timeSlot)?.label}</Text>
          <TextInput
            style={[styles.sheetSearch, { borderColor: colors.border, color: colors.text }]}
            value={search}
            onChangeText={setSearch}
            placeholder="Search spots..."
            placeholderTextColor={colors.textSecondary}
          />
          <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
            {filtered.map((spot) => {
              const imageUri = spot.image ? new URL(spot.image, getApiUrl()).toString() : null;
              return (
                <Pressable
                  key={spot.id}
                  style={[styles.sheetSpotRow, { borderBottomColor: colors.border }]}
                  onPress={() => { onAdd(spot.id); onClose(); }}
                >
                  {imageUri ? (
                    <Image source={{ uri: imageUri }} style={styles.sheetSpotThumb} />
                  ) : (
                    <View style={[styles.sheetSpotThumb, styles.itemThumbPlaceholder, { backgroundColor: colors.tintLight }]}>
                      <Text style={{ fontSize: 18 }}>{getTypeEmoji(spot.type)}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sheetSpotName, { color: colors.text }]}>{spot.name}</Text>
                    <Text style={[styles.sheetSpotType, { color: colors.textSecondary }]}>{spot.type}</Text>
                  </View>
                  <Ionicons name="add-circle" size={24} color={Colors.shared.coral} />
                </Pressable>
              );
            })}
            {filtered.length === 0 && (
              <Text style={[styles.sheetEmpty, { color: colors.textSecondary }]}>No matching spots</Text>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const INTEREST_OPTIONS = [
  { key: "Beach", label: "Beaches", icon: "beach-access" },
  { key: "Hike", label: "Hikes", icon: "terrain" },
  { key: "Botanical Garden", label: "Gardens", icon: "local-florist" },
  { key: "Historical", label: "Historical", icon: "account-balance" },
  { key: "Scenic Drive", label: "Scenic Drives", icon: "route" },
] as const;

const PACE_OPTIONS = [
  { key: "relaxed" as const, label: "Relaxed", desc: "1-2 spots/day" },
  { key: "moderate" as const, label: "Moderate", desc: "2-3 spots/day" },
  { key: "active" as const, label: "Active", desc: "3 spots/day" },
];

function PlanTripSheet({
  visible,
  onClose,
  onGenerate,
}: {
  visible: boolean;
  onClose: () => void;
  onGenerate: (prefs: { days: number; interests: string[]; pace: "relaxed" | "moderate" | "active"; guideId: string }) => void;
}) {
  const colors = useTheme();
  const [tripDays, setTripDays] = useState(1);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [pace, setPace] = useState<"relaxed" | "moderate" | "active">("moderate");
  const [selectedGuideId, setSelectedGuideId] = useState("pono");

  const toggleInterest = (key: string) => {
    setSelectedInterests((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetOverlay} onPress={onClose}>
        <Pressable style={[styles.sheetContent, { backgroundColor: colors.surface }]} onPress={(e) => e.stopPropagation()}>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={[styles.sheetHandle, { backgroundColor: colors.border }]} />
          <Text style={[styles.sheetTitle, { color: colors.text }]}>Plan My Trip</Text>

          <Text style={[styles.prefLabel, { color: colors.textSecondary }]}>Your Guide</Text>
          <View style={styles.guideRow}>
            {guides.map((g) => {
              const sel = selectedGuideId === g.id;
              return (
                <Pressable
                  key={g.id}
                  style={[
                    styles.guideChip,
                    { borderColor: sel ? g.color : colors.border, backgroundColor: sel ? g.color + "18" : "transparent" },
                  ]}
                  onPress={() => setSelectedGuideId(g.id)}
                >
                  <Image source={g.avatar as any} style={styles.guideChipAvatar} />
                  <Text style={[styles.guideChipName, { color: sel ? g.color : colors.text }]}>{g.name}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.prefLabel, { color: colors.textSecondary }]}>How many days?</Text>
          <View style={styles.daysRow}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <Pressable
                key={d}
                style={[
                  styles.dayChip,
                  { borderColor: colors.border },
                  tripDays === d && { backgroundColor: Colors.shared.ocean, borderColor: Colors.shared.ocean },
                ]}
                onPress={() => setTripDays(d)}
              >
                <Text
                  style={[
                    styles.dayChipText,
                    { color: colors.text },
                    tripDays === d && { color: "#FFF" },
                  ]}
                >
                  {d}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.prefLabel, { color: colors.textSecondary }]}>Interests</Text>
          <View style={styles.interestsGrid}>
            {INTEREST_OPTIONS.map((opt) => {
              const selected = selectedInterests.includes(opt.key);
              return (
                <Pressable
                  key={opt.key}
                  style={[
                    styles.interestChip,
                    { borderColor: colors.border },
                    selected && { backgroundColor: Colors.shared.coral + "20", borderColor: Colors.shared.coral },
                  ]}
                  onPress={() => toggleInterest(opt.key)}
                >
                  <MaterialIcons
                    name={opt.icon as any}
                    size={16}
                    color={selected ? Colors.shared.coral : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.interestChipText,
                      { color: colors.text },
                      selected && { color: Colors.shared.coral },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.prefLabel, { color: colors.textSecondary }]}>Pace</Text>
          <View style={styles.paceRow}>
            {PACE_OPTIONS.map((opt) => {
              const selected = pace === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  style={[
                    styles.paceChip,
                    { borderColor: colors.border },
                    selected && { backgroundColor: Colors.shared.ocean + "18", borderColor: Colors.shared.ocean },
                  ]}
                  onPress={() => setPace(opt.key)}
                >
                  <Text
                    style={[
                      styles.paceChipLabel,
                      { color: colors.text },
                      selected && { color: Colors.shared.ocean },
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <Text style={[styles.paceChipDesc, { color: colors.textSecondary }]}>{opt.desc}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            style={styles.generateBtn}
            onPress={() => {
              onGenerate({ days: tripDays, interests: selectedInterests, pace, guideId: selectedGuideId });
              onClose();
            }}
          >
            <Ionicons name="sparkles" size={18} color="#FFF" />
            <Text style={styles.generateBtnText}>Generate Itinerary</Text>
          </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function ItineraryScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { items, days, addItem, removeItem, updateNote, reorderItem, addDay, removeDay, clearAll, bulkAddFromAI } = useItinerary();
  const [addSheet, setAddSheet] = useState<{ dayIndex: number; timeSlot: TimeSlot } | null>(null);
  const [planSheet, setPlanSheet] = useState(false);
  const [generating, setGenerating] = useState(false);

  const topPadding = Platform.OS === "web" ? 67 : insets.top;
  const bottomPadding = Platform.OS === "web" ? 34 : insets.bottom;

  const handleGenerateItinerary = async (prefs: { days: number; interests: string[]; pace: "relaxed" | "moderate" | "active"; guideId: string }) => {
    setGenerating(true);
    try {
      const res = await apiRequest("POST", "/api/itinerary/generate", { preferences: prefs });
      const data = await res.json();
      const generated = data.items as AIGeneratedItem[];

      if (!generated || generated.length === 0) {
        Alert.alert("No Results", "Could not generate an itinerary. Try different preferences.");
        return;
      }

      bulkAddFromAI(generated, prefs.days);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to generate itinerary");
    } finally {
      setGenerating(false);
    }
  };

  const handleClearAll = () => {
    Alert.alert("Clear Itinerary", "Remove all items from your itinerary?", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear All", style: "destructive", onPress: clearAll },
    ]);
  };

  const handleRemoveDay = (dayIndex: number) => {
    const dayItems = items.filter((i) => i.dayIndex === dayIndex);
    if (dayItems.length > 0) {
      Alert.alert("Remove Day", `This will remove Day ${dayIndex + 1} and its ${dayItems.length} item(s).`, [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => removeDay(dayIndex) },
      ]);
    } else {
      removeDay(dayIndex);
    }
  };

  if (items.length === 0 && !generating) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPadding + 12, borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>My Itinerary</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Plan your island adventure</Text>
        </View>
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <Ionicons name="calendar-outline" size={48} color={Colors.shared.ocean} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No plans yet</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            Tap the + button on any spot from the map, or ask your guides for recommendations
          </Text>
          <View style={styles.emptyActions}>
            <Pressable
              style={styles.emptyAddBtn}
              onPress={() => setAddSheet({ dayIndex: 0, timeSlot: "morning" })}
            >
              <Ionicons name="add" size={20} color="#FFF" />
              <Text style={styles.emptyAddText}>Browse Spots</Text>
            </Pressable>
            <Pressable
              style={[styles.emptyAddBtn, { backgroundColor: Colors.shared.ocean }]}
              onPress={() => setPlanSheet(true)}
            >
              <Ionicons name="sparkles" size={18} color="#FFF" />
              <Text style={styles.emptyAddText}>Plan My Trip</Text>
            </Pressable>
          </View>
        </View>
        <AddSpotSheet
          visible={!!addSheet}
          onClose={() => setAddSheet(null)}
          onAdd={(spotId) => addSheet && addItem(spotId, addSheet.timeSlot, addSheet.dayIndex)}
          dayIndex={addSheet?.dayIndex ?? 0}
          timeSlot={addSheet?.timeSlot ?? "morning"}
          existingSpotIds={items.map((i) => i.spotId)}
        />
        <PlanTripSheet
          visible={planSheet}
          onClose={() => setPlanSheet(false)}
          onGenerate={handleGenerateItinerary}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 12, borderBottomColor: colors.border }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>My Itinerary</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{items.length} spot{items.length !== 1 ? "s" : ""} · {days} day{days !== 1 ? "s" : ""}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={[styles.headerBtn, { backgroundColor: Colors.shared.ocean + "15" }]} onPress={() => setPlanSheet(true)}>
              <Ionicons name="sparkles" size={16} color={Colors.shared.ocean} />
              <Text style={[styles.headerBtnText, { color: Colors.shared.ocean }]}>AI Plan</Text>
            </Pressable>
            <Pressable style={styles.headerBtn} onPress={addDay}>
              <Ionicons name="add" size={18} color={Colors.shared.coral} />
              <Text style={styles.headerBtnText}>Day</Text>
            </Pressable>
            <Pressable style={styles.headerBtnDanger} onPress={handleClearAll}>
              <Ionicons name="trash-outline" size={16} color="#CC4444" />
            </Pressable>
          </View>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 100 }]}
      >
        {Array.from({ length: days }, (_, dayIndex) => {
          const dayItems = items.filter((i) => i.dayIndex === dayIndex);
          return (
            <View key={dayIndex} style={styles.daySection}>
              <View style={styles.dayHeader}>
                <Text style={[styles.dayTitle, { color: colors.text }]}>Day {dayIndex + 1}</Text>
                {days > 1 && (
                  <Pressable onPress={() => handleRemoveDay(dayIndex)} hitSlop={8}>
                    <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
                  </Pressable>
                )}
              </View>

              {TIME_SLOTS.map((slot) => {
                const slotItems = dayItems
                  .filter((i) => i.timeSlot === slot.key)
                  .sort((a, b) => a.order - b.order);

                return (
                  <View key={slot.key} style={styles.slotSection}>
                    <View style={styles.slotHeader}>
                      <Ionicons name={slot.icon as any} size={16} color={slot.color} />
                      <Text style={[styles.slotLabel, { color: slot.color }]}>{slot.label}</Text>
                      <View style={[styles.slotLine, { backgroundColor: colors.border }]} />
                      <Pressable
                        style={styles.slotAddBtn}
                        onPress={() => setAddSheet({ dayIndex, timeSlot: slot.key })}
                        hitSlop={8}
                      >
                        <Ionicons name="add-circle" size={22} color={slot.color} />
                      </Pressable>
                    </View>

                    {slotItems.map((item) => (
                      <ItemCard
                        key={item.id}
                        item={item}
                        onRemove={() => removeItem(item.id)}
                        onUpdateNote={(note) => updateNote(item.id, note)}
                        onMoveUp={() => reorderItem(item.id, "up")}
                        onMoveDown={() => reorderItem(item.id, "down")}
                      />
                    ))}

                    {slotItems.length === 0 && (
                      <Pressable
                        style={[styles.emptySlot, { borderColor: colors.border }]}
                        onPress={() => setAddSheet({ dayIndex, timeSlot: slot.key })}
                      >
                        <Ionicons name="add" size={16} color={colors.textSecondary} />
                        <Text style={[styles.emptySlotText, { color: colors.textSecondary }]}>Add a spot</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      <AddSpotSheet
        visible={!!addSheet}
        onClose={() => setAddSheet(null)}
        onAdd={(spotId) => addSheet && addItem(spotId, addSheet.timeSlot, addSheet.dayIndex)}
        dayIndex={addSheet?.dayIndex ?? 0}
        timeSlot={addSheet?.timeSlot ?? "morning"}
        existingSpotIds={items.map((i) => i.spotId)}
      />

      <PlanTripSheet
        visible={planSheet}
        onClose={() => setPlanSheet(false)}
        onGenerate={handleGenerateItinerary}
      />

      {generating && (
        <View style={styles.generatingOverlay}>
          <View style={styles.generatingBox}>
            <ActivityIndicator size="large" color={Colors.shared.ocean} />
            <Text style={styles.generatingText}>Creating your itinerary...</Text>
            <Text style={styles.generatingSubtext}>Our AI is planning the perfect trip</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  headerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.shared.coral + "15",
  },
  headerBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.shared.coral,
  },
  headerBtnDanger: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "rgba(204,68,68,0.1)",
  },
  scrollContent: {
    padding: 16,
    gap: 20,
  },
  daySection: {
    gap: 4,
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  dayTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  slotSection: {
    marginBottom: 8,
  },
  slotHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  slotLabel: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  slotLine: {
    flex: 1,
    height: 1,
  },
  slotAddBtn: {
    padding: 2,
  },
  itemCard: {
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    gap: 8,
  },
  itemCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  itemThumbPlaceholder: {
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  itemType: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  itemActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  itemNote: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
    paddingLeft: 54,
  },
  noteEditRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-end",
    paddingLeft: 54,
  },
  noteInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    maxHeight: 80,
  },
  noteSaveBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.shared.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  addNoteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 54,
  },
  addNoteText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.shared.ocean,
  },
  emptySlot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    marginBottom: 8,
  },
  emptySlotText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingBottom: 120,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.shared.ocean + "12",
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 20,
  },
  emptyAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.shared.coral,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
  },
  emptyAddText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheetContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "web" ? 34 + 20 : 40,
    maxHeight: "70%",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginVertical: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginBottom: 12,
  },
  sheetSearch: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
  sheetList: {
    flex: 1,
  },
  sheetSpotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  sheetSpotThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  sheetSpotName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  sheetSpotType: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  sheetEmpty: {
    textAlign: "center",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    paddingVertical: 30,
  },
  emptyActions: {
    flexDirection: "column",
    gap: 12,
    alignItems: "center",
  },
  prefLabel: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 10,
    marginTop: 16,
  },
  guideRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 4,
  },
  guideChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  guideChipAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  guideChipName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  daysRow: {
    flexDirection: "row",
    gap: 8,
  },
  dayChip: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  dayChipText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  interestsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  interestChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  interestChipText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  paceRow: {
    flexDirection: "row",
    gap: 8,
  },
  paceChip: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: "center" as const,
  },
  paceChipLabel: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  paceChipDesc: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  generateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.shared.ocean,
    paddingVertical: 14,
    borderRadius: 24,
    marginTop: 24,
  },
  generateBtnText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "#FFF",
  },
  generatingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  generatingBox: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 32,
    alignItems: "center" as const,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  generatingText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: "#1A1A1A",
  },
  generatingSubtext: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#666",
  },
});
