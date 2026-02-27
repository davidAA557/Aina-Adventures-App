import { useColorScheme } from "react-native";
import Colors from "./colors";

export function useTheme() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  return isDark ? Colors.dark : Colors.light;
}
