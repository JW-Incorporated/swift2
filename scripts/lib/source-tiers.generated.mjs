// GENERATED FILE — do not hand-edit. Source of truth:
// packages/shared/src/source-tiers.ts. Regenerate with
// `node scripts/sync-source-tiers.mjs` (or `npm run sync:content`);
// `npm run check:generated` fails CI if this drifts.

export const OFFICIAL_DOMAINS = new Set(["taylorswift.com","republicrecords.com","umusic.com","universalmusic.com"]);

export const OFFICIAL_YOUTUBE_CHANNEL_IDS = new Set(["UCqECaJ8Gagnn7YCbPEzWH6g"]);

export const OFFICIAL_TICKETING_IDS = new Set(["1094215","K8vZ9175dV7"]);

export const ESTABLISHED_DOMAINS = new Set([
  "billboard.com",
  "variety.com",
  "rollingstone.com",
  "hollywoodreporter.com",
  "wwd.com",
  "deadline.com",
  "stereogum.com",
  "theguardian.com",
  "bbc.co.uk",
  "bbc.com",
  "nytimes.com",
  "people.com",
  "etonline.com",
  "vogue.com",
  "elle.com",
  "harpersbazaar.com",
  "tennessean.com",
  "kansascity.com",
  "pitchfork.com",
  "forbes.com",
  "nbcnews.com",
  "cbsnews.com",
  "today.com",
  "apnews.com",
  "reuters.com",
  "usatoday.com",
  "snopes.com",
  "abcnews.go.com",
  "abcnews.com",
  "bostonglobe.com",
  "boston.com",
  "washingtonpost.com",
  "pollstar.com",
  "cnn.com",
  "foxnews.com",
  "independent.co.uk",
  "the-independent.com",
  "irishtimes.com",
  "latimes.com",
  "wsj.com",
  "barrons.com",
  "telegraph.co.uk",
  "cbc.ca",
  "scmp.com",
  "upi.com",
  "axios.com",
  "thewrap.com",
  "musicweek.com",
  "musicrow.com",
  "ew.com",
  "vulture.com",
  "thecut.com",
  "newsweek.com",
  "allure.com",
  "glamour.com"
]);

export const ESTABLISHED_SOURCE_NAMES = [
  "billboard",
  "variety",
  "rolling stone",
  "hollywood reporter",
  "wwd",
  "deadline",
  "stereogum",
  "the guardian",
  "bbc",
  "bbc news",
  "the new york times",
  "new york times",
  "people",
  "entertainment tonight",
  "et online",
  "vogue",
  "elle",
  "harper's bazaar",
  "the tennessean",
  "kansas city star",
  "pitchfork",
  "forbes",
  "nbc news",
  "cbs news",
  "today",
  "ap",
  "associated press",
  "reuters",
  "usa today",
  "snopes",
  "yahoo entertainment",
  "the sporting news",
  "w magazine",
  "fox 17"
];

export const VAULT_SOURCE_TIER_BY_TYPE = {
  "official": "official",
  "interview": "official",
  "reputable_press": "established",
  "chart_database": "established",
  "awards_database": "established",
  "fashion_database": "established",
  "wiki": "established",
  "fan_forum": "fan",
  "social": "fan",
  "video": "established",
  "image_source": "established"
};

export const RUMOR_SOURCE_TIERS = ["official","established","tabloid","social"];

export const OUTLET_TIER_MAP = {
  "billboard.com": {
    "name": "Billboard",
    "tier": "established"
  },
  "variety.com": {
    "name": "Variety",
    "tier": "established"
  },
  "rollingstone.com": {
    "name": "Rolling Stone",
    "tier": "established"
  },
  "hollywoodreporter.com": {
    "name": "The Hollywood Reporter",
    "tier": "established"
  },
  "wwd.com": {
    "name": "WWD",
    "tier": "established"
  },
  "deadline.com": {
    "name": "Deadline",
    "tier": "established"
  },
  "stereogum.com": {
    "name": "Stereogum",
    "tier": "established"
  },
  "theguardian.com": {
    "name": "The Guardian",
    "tier": "established"
  },
  "bbc.co.uk": {
    "name": "BBC News",
    "tier": "established"
  },
  "bbc.com": {
    "name": "BBC News",
    "tier": "established"
  },
  "nytimes.com": {
    "name": "The New York Times",
    "tier": "established"
  },
  "people.com": {
    "name": "People",
    "tier": "established"
  },
  "etonline.com": {
    "name": "Entertainment Tonight",
    "tier": "established"
  },
  "vogue.com": {
    "name": "Vogue",
    "tier": "established"
  },
  "elle.com": {
    "name": "Elle",
    "tier": "established"
  },
  "harpersbazaar.com": {
    "name": "Harper's Bazaar",
    "tier": "established"
  },
  "tennessean.com": {
    "name": "The Tennessean",
    "tier": "established"
  },
  "kansascity.com": {
    "name": "The Kansas City Star",
    "tier": "established"
  },
  "pitchfork.com": {
    "name": "Pitchfork",
    "tier": "established"
  },
  "forbes.com": {
    "name": "Forbes",
    "tier": "established"
  },
  "nbcnews.com": {
    "name": "NBC News",
    "tier": "established"
  },
  "cbsnews.com": {
    "name": "CBS News",
    "tier": "established"
  },
  "today.com": {
    "name": "Today",
    "tier": "established"
  },
  "apnews.com": {
    "name": "The Associated Press",
    "tier": "established"
  },
  "reuters.com": {
    "name": "Reuters",
    "tier": "established"
  },
  "usatoday.com": {
    "name": "USA Today",
    "tier": "established"
  },
  "snopes.com": {
    "name": "Snopes",
    "tier": "established"
  },
  "abcnews.go.com": {
    "name": "ABC News",
    "tier": "established"
  },
  "abcnews.com": {
    "name": "ABC News",
    "tier": "established"
  },
  "bostonglobe.com": {
    "name": "The Boston Globe",
    "tier": "established"
  },
  "boston.com": {
    "name": "Boston.com",
    "tier": "established"
  },
  "washingtonpost.com": {
    "name": "The Washington Post",
    "tier": "established"
  },
  "pollstar.com": {
    "name": "Pollstar",
    "tier": "established"
  },
  "cnn.com": {
    "name": "CNN",
    "tier": "established"
  },
  "foxnews.com": {
    "name": "Fox News",
    "tier": "established"
  },
  "independent.co.uk": {
    "name": "The Independent",
    "tier": "established"
  },
  "the-independent.com": {
    "name": "The Independent",
    "tier": "established"
  },
  "irishtimes.com": {
    "name": "The Irish Times",
    "tier": "established"
  },
  "latimes.com": {
    "name": "Los Angeles Times",
    "tier": "established"
  },
  "wsj.com": {
    "name": "The Wall Street Journal",
    "tier": "established"
  },
  "barrons.com": {
    "name": "Barron's",
    "tier": "established"
  },
  "telegraph.co.uk": {
    "name": "The Telegraph",
    "tier": "established"
  },
  "cbc.ca": {
    "name": "CBC News",
    "tier": "established"
  },
  "scmp.com": {
    "name": "South China Morning Post",
    "tier": "established"
  },
  "upi.com": {
    "name": "UPI",
    "tier": "established"
  },
  "axios.com": {
    "name": "Axios",
    "tier": "established"
  },
  "thewrap.com": {
    "name": "TheWrap",
    "tier": "established"
  },
  "musicweek.com": {
    "name": "Music Week",
    "tier": "established"
  },
  "musicrow.com": {
    "name": "MusicRow",
    "tier": "established"
  },
  "ew.com": {
    "name": "Entertainment Weekly",
    "tier": "established"
  },
  "vulture.com": {
    "name": "Vulture",
    "tier": "established"
  },
  "thecut.com": {
    "name": "The Cut",
    "tier": "established"
  },
  "newsweek.com": {
    "name": "Newsweek",
    "tier": "established"
  },
  "allure.com": {
    "name": "Allure",
    "tier": "established"
  },
  "glamour.com": {
    "name": "Glamour",
    "tier": "established"
  }
};
