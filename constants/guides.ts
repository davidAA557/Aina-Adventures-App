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
    tagline: "Happy lil' honu \u2013 let's go explore!",
    description: "Fun and happy little girl turtle who loves discovering hidden gems and sharing island stories",
    color: "#2EBFA5",
    avatar: require("@/assets/images/pono.png"),
    echoReplies: [
      "Ooh ooh! I know dis place! Come, come, lemme show you!",
      "Yay! Dat's one of my favorite spots! You going love it, promise!",
      "Hehe, you like adventures too?! We gon' be best friends!",
      "Ohhh dis place get da BEST stories! You ready? You ready?!",
      "I found one secret spot last week! No tell nobody, okay? Pinky promise!",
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
    tagline: "Flirty hula cutie \u2013 beaches & culture!",
    description: "Cute and flirty hula dancer who charms you with island culture, beach vibes, and playful stories",
    color: "#E88BA5",
    avatar: require("@/assets/images/leilani.png"),
    echoReplies: [
      "Aloha, cutie! You like come see da prettiest beach wit me?",
      "Mmm, dis sunset? Almost as beautiful as... well, nevermind! Hehe!",
      "You so sweet fo' asking! Come, I show you my favorite hidden beach...",
      "In hula, every sway tells one story... maybe I dance fo' you later, yeah?",
      "Aww, you making me blush! Okay okay, lemme tell you one secret spot...",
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
