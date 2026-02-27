import { ImageSourcePropType } from "react-native";

export interface Guide {
  id: string;
  name: string;
  tagline: string;
  description: string;
  color: string;
  avatar: ImageSourcePropType;
  echoReplies: string[];
}

export const guides: Guide[] = [
  {
    id: "pono",
    name: "Pono",
    tagline: "Da wise honu \u2013 share ol' stories!",
    description: "Wise sea turtle who knows every hidden gem and ancient story of the islands",
    color: "#2EBFA5",
    avatar: require("@/assets/images/pono.png"),
    echoReplies: [
      "Eh, dat place get plenny history, brah! Lemme tell you one story...",
      "Ho, you going love dis spot. Da old Hawaiians used come here fo' pray, yeah?",
      "Slow down, slow down... good tings come to dose who wait, like da honu!",
      "You know, da aina remembers everyting. Every footstep, every prayer.",
      "Dis one special place. Not many tourists know about 'em!",
    ],
  },
  {
    id: "asahi",
    name: "Asahi",
    tagline: "Mischievous menehune \u2013 trails & hidden paths!",
    description: "Playful menehune boy who knows every secret trail and shortcut on the island",
    color: "#8B6F47",
    avatar: require("@/assets/images/asahi.png"),
    echoReplies: [
      "Hehe! You like go on one adventure? Follow me, I know one shortcut!",
      "Shh! No tell nobody, but get one secret trail ova dea...",
      "Watch out fo' da roots! Da menehune built dis trail long time ago!",
      "Race you to da top! Last one dea is one rotten coconut!",
      "Ho brah, dis hike going be chicken skin! You ready or what?",
    ],
  },
  {
    id: "leilani",
    name: "Leilani",
    tagline: "Graceful storyteller \u2013 beaches & culture!",
    description: "Elegant hula dancer who brings Hawaiian culture and beaches to life through stories",
    color: "#E88BA5",
    avatar: require("@/assets/images/leilani.png"),
    echoReplies: [
      "Aloha nui loa! Dis beach, she tell one beautiful story...",
      "You feel da ocean breeze? Dat means da aina is welcoming you!",
      "In hula, every movement tells one story. Dis place has many stories...",
      "Da sunset here... oh, it's like da sky dancing hula fo' us!",
      "Come, let me share wit you da mana of dis sacred place.",
    ],
  },
  {
    id: "koa",
    name: "Koa",
    tagline: "Chill surfer \u2013 waves, tides & sunsets!",
    description: "Laid-back local surfer who knows every break, snorkel spot, and sunset view",
    color: "#4A90D9",
    avatar: require("@/assets/images/koa.png"),
    echoReplies: [
      "Eh brah, das one nice spot yeah? Da waves stay pumping today!",
      "No rush, no worry. Da ocean going be here tomorrow too, brah.",
      "Ho, you gotta check da tide chart first! Safety first, fun second!",
      "Best time fo' snorkel is early morning. Da fish stay all cruising!",
      "Shoots, dis sunset going be unreal tonight. Trust me on dat one!",
    ],
  },
];
