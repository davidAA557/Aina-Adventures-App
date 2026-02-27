const ocean = "#00A896";
const coral = "#FF6B35";
const sand = "#FFEFD5";
const deepSea = "#0D1B2A";
const sunset = "#FF9F1C";
const foam = "#E8F4F8";
const volcanic = "#2D3436";
const palmGreen = "#2D9F6F";
const golden = "#FFD60A";
const turquoise = "#48CAE4";

export default {
  light: {
    text: "#1A1A1A",
    textSecondary: "#4A4A4A",
    background: "#F8F9FA",
    backgroundGradient: ["#FFEFD5", "#87CEEB"] as [string, string],
    surface: "#FFFFFF",
    surfaceElevated: "#FFFFFF",
    tint: coral,
    tintLight: "#FFF0EB",
    accent: ocean,
    accentSecondary: sunset,
    success: palmGreen,
    highlight: golden,
    tabIconDefault: "#B2BEC3",
    tabIconSelected: coral,
    border: "#E8EEF0",
    cardShadow: "rgba(0, 0, 0, 0.08)",
  },
  dark: {
    text: "#E0E0E0",
    textSecondary: "#A0A0A0",
    background: "#0D1B2A",
    backgroundGradient: ["#0D1B2A", "#1B263B"] as [string, string],
    surface: "#1B263B",
    surfaceElevated: "#1B263B",
    tint: sunset,
    tintLight: "#1B263B",
    accent: turquoise,
    accentSecondary: sunset,
    success: palmGreen,
    highlight: golden,
    tabIconDefault: "#4A5568",
    tabIconSelected: sunset,
    border: "#2A3A52",
    cardShadow: "rgba(0, 0, 0, 0.3)",
  },
  shared: {
    ocean,
    coral,
    sand,
    deepSea,
    sunset,
    foam,
    volcanic,
    palmGreen,
    golden,
    turquoise,
    pono: "#2EBFA5",
    asahi: "#8B6F47",
    leilani: "#E88BA5",
    koa: "#4A90D9",
  },
};
