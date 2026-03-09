import AsyncStorage from "@react-native-async-storage/async-storage";

const DEVICE_ID_KEY = "@aina_device_id";

let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored) {
      cachedDeviceId = stored;
      return stored;
    }
  } catch {}

  const newId = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
  cachedDeviceId = newId;

  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, newId);
  } catch {}

  return newId;
}
