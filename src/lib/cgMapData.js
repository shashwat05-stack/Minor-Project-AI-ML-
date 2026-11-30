import cgGeo from "./cgGeo.json";

export const VIEWBOX_W = 400;
export const VIEWBOX_H = 600;
export const VIEWBOX = `0 0 ${VIEWBOX_W} ${VIEWBOX_H}`;

const MIN_LNG = 80.246;
const MAX_LNG = 84.397;
const MIN_LAT = 17.787;
const MAX_LAT = 24.107;
const PAD = 20;
const COS_LAT = Math.cos((21 * Math.PI) / 180);
const SCALE_Y = (VIEWBOX_H - PAD * 2) / (MAX_LAT - MIN_LAT);
const SCALE_X = SCALE_Y * COS_LAT;
const MAP_W = (MAX_LNG - MIN_LNG) * SCALE_X;
const OFFSET_X = (VIEWBOX_W - MAP_W) / 2;

export function project(lng, lat) {
  const x = OFFSET_X + (lng - MIN_LNG) * SCALE_X;
  const y = PAD + (MAX_LAT - lat) * SCALE_Y;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

function ringToPath(ring) {
  return ring
    .map(([lng, lat], i) => {
      const [x, y] = project(lng, lat);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ") + " Z";
}

function geomToPath(geom) {
  if (!geom) return "";
  if (geom.type === "Polygon") {
    return geom.coordinates.map(ringToPath).join(" ");
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.map((poly) => poly.map(ringToPath).join(" ")).join(" ");
  }
  return "";
}

const slug = (name) =>
  String(name)
    .toLowerCase()
    .replace(/uttar bastar /i, "")
    .replace(/dakshin bastar /i, "")
    .replace(/kabeerdham/i, "kabirdham")
    .replace(/bametara/i, "bemetara")
    .replace(/janjgir champa/i, "janjgir")
    .replace(/baloda bazar/i, "balodabazar")
    .replace(/[^a-z]/g, "");

export const CROP_FILTERS = ["Paddy", "Millet", "Maize", "Pulses", "Vegetables"];

export const LEVEL_COLORS = {
  high: "#1B431E",
  medium: "#4D8B55",
  low: "#8B5E3C",
};

export const LEVEL_KEYS = {
  high: "home.high",
  medium: "home.medium",
  low: "home.low",
};

export const ZONE_COLORS = {
  plains: "#2D6A31",
  bastar: "#8B5E3C",
  hills: "#D97706",
};

const DISTRICT_META = {
  raipur: { hi: "रायपुर", zone: "plains", level: "high", machines: 52, crops: ["Paddy", "Vegetables", "Pulses"] },
  durg: { hi: "दुर्ग", zone: "plains", level: "high", machines: 46, crops: ["Paddy", "Vegetables", "Pulses"] },
  dhamtari: { hi: "धमतरी", zone: "plains", level: "high", machines: 32, crops: ["Paddy", "Vegetables"] },
  bilaspur: { hi: "बिलासपुर", zone: "plains", level: "high", machines: 38, crops: ["Paddy", "Pulses", "Vegetables"] },
  rajnandgaon: { hi: "राजनांदगांव", zone: "plains", level: "high", machines: 29, crops: ["Paddy", "Pulses"] },
  mahasamund: { hi: "महासमुंद", zone: "plains", level: "high", machines: 23, crops: ["Paddy", "Pulses"] },
  balod: { hi: "बालोद", zone: "plains", level: "high", machines: 26, crops: ["Paddy", "Pulses"] },
  janjgir: { hi: "जांजगीर-चांपा", zone: "plains", level: "high", machines: 34, crops: ["Paddy"] },
  kabirdham: { hi: "कबीरधाम", zone: "plains", level: "high", machines: 21, crops: ["Paddy", "Pulses", "Vegetables"] },
  bemetara: { hi: "बेमेतरा", zone: "plains", level: "high", machines: 28, crops: ["Paddy", "Pulses"] },
  balodabazar: { hi: "बलौदा बाज़ार", zone: "plains", level: "high", machines: 27, crops: ["Paddy", "Pulses"] },
  gariaband: { hi: "गरियाबंद", zone: "plains", level: "high", machines: 19, crops: ["Paddy", "Pulses"] },
  mungeli: { hi: "मुंगेली", zone: "plains", level: "high", machines: 25, crops: ["Paddy", "Pulses"] },
  bastar: { hi: "बस्तर", zone: "bastar", level: "medium", machines: 23, crops: ["Paddy", "Millet", "Maize"] },
  kanker: { hi: "कांकेर", zone: "bastar", level: "medium", machines: 19, crops: ["Paddy", "Millet", "Maize"] },
  surguja: { hi: "सरगुजा", zone: "hills", level: "medium", machines: 18, crops: ["Paddy", "Maize", "Vegetables"] },
  surajpur: { hi: "सूरजपुर", zone: "hills", level: "medium", machines: 14, crops: ["Paddy", "Maize", "Pulses"] },
  jashpur: { hi: "जशपुर", zone: "hills", level: "medium", machines: 12, crops: ["Paddy", "Millet", "Maize"] },
  balrampur: { hi: "बलरामपुर", zone: "hills", level: "medium", machines: 13, crops: ["Paddy", "Maize"] },
  raigarh: { hi: "रायगढ़", zone: "plains", level: "medium", machines: 24, crops: ["Paddy", "Pulses"] },
  korba: { hi: "कोरबा", zone: "hills", level: "medium", machines: 16, crops: ["Paddy", "Maize"] },
  narayanpur: { hi: "नारायणपुर", zone: "bastar", level: "low", machines: 6, crops: ["Millet", "Paddy"] },
  bijapur: { hi: "बीजापुर", zone: "bastar", level: "low", machines: 6, crops: ["Millet", "Paddy"] },
  sukma: { hi: "सुकमा", zone: "bastar", level: "low", machines: 7, crops: ["Millet", "Paddy"] },
  dantewada: { hi: "दंतेवाड़ा", zone: "bastar", level: "low", machines: 9, crops: ["Millet", "Paddy"] },
  kondagaon: { hi: "कोंडागांव", zone: "bastar", level: "low", machines: 14, crops: ["Millet", "Maize", "Paddy"] },
  koriya: { hi: "कोरिया", zone: "hills", level: "low", machines: 9, crops: ["Maize", "Pulses"] },
  gaurelapendramarwahi: { hi: "गौरेला-पेंड्रा-मरवाही", zone: "hills", level: "medium", machines: 11, crops: ["Paddy", "Maize", "Millet"] },
  manendragarhchirmiribharatpur: { hi: "मनेंद्रगढ़-चिरमिरी-भरतपुर", zone: "hills", level: "low", machines: 9, crops: ["Maize", "Millet"] },
  sakti: { hi: "सक्ती", zone: "plains", level: "high", machines: 22, crops: ["Paddy", "Pulses"] },
  sarangarhbilaigarh: { hi: "सारंगढ़-बिलाईगढ़", zone: "plains", level: "high", machines: 19, crops: ["Paddy", "Pulses"] },
  khairagarhchhuikhadangandai: { hi: "खैरागढ़-छुईखदान-गंडई", zone: "plains", level: "medium", machines: 15, crops: ["Paddy", "Pulses"] },
  mohlamanpurambagarhchowki: { hi: "मोहला-मानपुर-अंबागढ़ चौकी", zone: "bastar", level: "low", machines: 8, crops: ["Millet", "Paddy"] },
};

export const PATHS = {};
export const MAP_DISTRICTS = cgGeo.features.map((f) => {
  const rawName = f.properties.district || "District";
  const id = slug(rawName);
  PATHS[id] = geomToPath(f.geometry);
  const meta = DISTRICT_META[id] || { hi: rawName, zone: "plains", level: "medium", machines: 12, crops: ["Paddy"] };
  return {
    id,
    name: rawName,
    hi: meta.hi,
    zone: meta.zone,
    level: meta.level,
    machines: meta.machines,
    crops: meta.crops,
  };
});

export const TOWNS = [
  { name: "Raipur", lng: 81.63, lat: 21.25 },
  { name: "Durg", lng: 81.28, lat: 21.19 },
  { name: "Bhilai", lng: 81.38, lat: 21.21 },
  { name: "Patan", lng: 81.53, lat: 21.03 },
  { name: "Bilaspur", lng: 82.14, lat: 22.08 },
  { name: "Dhamtari", lng: 81.55, lat: 20.71 },
  { name: "Kurud", lng: 81.71, lat: 20.83 },
  { name: "Jagdalpur", lng: 82.02, lat: 19.07 },
  { name: "Bakawand", lng: 82.16, lat: 19.22 },
  { name: "Ambikapur", lng: 83.19, lat: 23.12 },
];

export function matchesCrop(crops = [], filter) {
  if (!filter) return true;
  return crops.some((c) => c.toLowerCase() === filter.toLowerCase());
}
