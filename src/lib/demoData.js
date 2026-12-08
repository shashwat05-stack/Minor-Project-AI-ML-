import bazaarData from "@/data/bazaar.json";
import schemesData from "@/data/schemes.json";
import mandiData from "@/data/mandi.json";
import chaupalData from "@/data/chaupal.json";
import ownersData from "@/data/owners.json";
import { resolveImage } from "@/lib/imageManifest";

export const PICK = (lang, english, hindi, cg) => {
  if (lang === "cg") return cg || hindi || english;
  if (lang === "hi") return hindi || english;
  return english;
};

export const DISTRICTS = [
  { id: "durg", name: "Durg", hi: "दुर्ग", zone: "plains" },
  { id: "raipur", name: "Raipur", hi: "रायपुर", zone: "plains" },
  { id: "dhamtari", name: "Dhamtari", hi: "धमतरी", zone: "plains" },
  { id: "bilaspur", name: "Bilaspur", hi: "बिलासपुर", zone: "plains" },
  { id: "balod", name: "Balod", hi: "बालोद", zone: "plains" },
  { id: "rajnandgaon", name: "Rajnandgaon", hi: "राजनांदगांव", zone: "plains" },
  { id: "janjgir", name: "Janjgir-Champa", hi: "जांजगीर-चांपा", zone: "plains" },
  { id: "mahasamund", name: "Mahasamund", hi: "महासमुंद", zone: "plains" },
  { id: "bastar", name: "Bastar", hi: "बस्तर", zone: "bastar" },
  { id: "kanker", name: "Kanker", hi: "कांकेर", zone: "bastar" },
  { id: "kondagaon", name: "Kondagaon", hi: "कोंडागांव", zone: "bastar" },
  { id: "surguja", name: "Surguja", hi: "सरगुजा", zone: "hills" },
  { id: "korba", name: "Korba", hi: "कोरबा", zone: "hills" },
  { id: "raigarh", name: "Raigarh", hi: "रायगढ़", zone: "plains" },
];

export const MACHINE_TYPES = [
  "Tractor",
  "Rotavator",
  "Cultivator",
  "Seed Drill",
  "Paddy Transplanter",
  "Combine Harvester",
  "Thresher",
  "Power Tiller",
  "Sprayer",
  "Drone",
  "Water Pump",
];

export const PERSONAS = [
  { id: "farmer-1", name: "Tomanlal Sahu", hi: "तोमनलाल साहू", village: "Patan", district: "Durg", land: 4, crops: ["Paddy", "Wheat"], trust: 82, pendingPlans: 1, overdue: 0 },
  { id: "farmer-2", name: "Kamla Verma", hi: "कमला वर्मा", village: "Abhanpur", district: "Raipur", land: 3, crops: ["Paddy", "Vegetables"], trust: 88, pendingPlans: 0, overdue: 0 },
  { id: "farmer-3", name: "Bhupesh Netam", hi: "भूपेश नेताम", village: "Charama", district: "Kanker", land: 6, crops: ["Millet", "Paddy"], trust: 64, pendingPlans: 2, overdue: 1 },
  { id: "farmer-4", name: "Sukhriram Markam", hi: "सुखरीराम मरकाम", village: "Kurud", district: "Dhamtari", land: 5, crops: ["Paddy", "Pulses"], trust: 74, pendingPlans: 3, overdue: 0 },
  { id: "farmer-5", name: "Phulbai Kashyap", hi: "फूलबाई कश्यप", village: "Bakawand", district: "Bastar", land: 2.5, crops: ["Millet", "Maize"], trust: 91, pendingPlans: 1, overdue: 0 },
  { id: "farmer-6", name: "Hemant Chandrakar", hi: "हेमंत चंद्राकर", village: "Selud", district: "Durg", land: 7, crops: ["Paddy", "Vegetables"], trust: 76, pendingPlans: 0, overdue: 0 },
];

export const OWNERS = ownersData;
export const OWNER = {
  id: ownersData[0].id,
  name: ownersData[0].name,
  jobs: ownersData[0].jobsCompleted,
  acres: ownersData[0].acresServed,
  rating: ownersData[0].rating,
  response: ownersData[0].responseTime,
};

export const PRODUCTS = bazaarData.map((p) => ({
  ...p,
  image: resolveImage(p.imageId, "en").src,
}));

export const CHAUPAL_SEED = chaupalData.map((c) => ({
  ...c,
  image: resolveImage(c.imageId, "en").src,
}));

export const FAQS = [
  { q: "How do I book a tractor?", qHi: "ट्रैक्टर कैसे बुक करें?", a: "Open Rent Equipment, choose a machine, select your work date and confirm.", aHi: "मशीन किराया खोलें, मशीन चुनें, तारीख चुनें और बुकिंग की पुष्टि करें।" },
  { q: "Can I pay in installments?", qHi: "क्या किस्तों में भुगतान कर सकते हैं?", a: "Rentals above ₹3,000 can be split into 2–4 installments (max 3 active plans).", aHi: "₹3,000 से ऊपर का किराया 2–4 किस्तों में चुकाया जा सकता है (अधिकतम 3 सक्रिय योजनाएं)।" },
  { q: "Where can I see crop market prices?", qHi: "फसल के बाजार भाव कहाँ देखें?", a: "Open Van-Mitra & Mandi for local paddy, millet, forest produce and lease rates.", aHi: "धान, कोदो, वनोपज और पट्टा दरों के लिए वन-मित्र व मंडी खोलें।" },
  { q: "How do I report a village issue?", qHi: "गाँव की समस्या कैसे दर्ज करें?", a: "Open Kisan Chaupal and post the village, category and issue details.", aHi: "किसान चौपाल में गाँव, श्रेणी और समस्या का विवरण पोस्ट करें।" },
];

export const MANDI_META = mandiData.metadata;

export const MANDI_RATES = mandiData.crops.map((r) => ({
  ...r,
  image: resolveImage(r.imageId, "en").src,
}));

export const FOREST_RATES = mandiData.forestProduce.map((r) => ({
  ...r,
  image: resolveImage(r.imageId, "en").src,
}));

export const LEASE_RATES = mandiData.leaseRates;

export const SEASON_OUTLOOK = [
  { month: "June", rainfall: "normal", temp: "29–35°C", crop: "Prepare nursery beds", machine: "Power tiller + Rotavator" },
  { month: "July", rainfall: "above", temp: "27–32°C", crop: "Transplant paddy", machine: "Paddy transplanter" },
  { month: "August", rainfall: "normal", temp: "26–31°C", crop: "Weed and monitor pests", machine: "Drone / Boom sprayer" },
  { month: "November", rainfall: "below", temp: "21–29°C", crop: "Harvest Kharif paddy", machine: "Combine harvester + Thresher" },
];

export function getWeather() {
  const today = new Date();
  return {
    updated: today,
    now: { temp: 29, condition: "Partly cloudy", humidity: 72, wind: 12 },
    days: Array.from({ length: 5 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() + index);
      return { date, rain: index === 1 ? 68 : 25 + index * 6, condition: index === 1 ? "Light rain" : "Partly cloudy", max: 31 - index, min: 22 + Math.floor(index / 2) };
    }),
  };
}

export const SCHEMES = schemesData.map((s) => ({
  ...s,
  image: resolveImage(s.imageId, "en").src,
}));

export function getWeatherForDistrict() {
  return getWeather();
}

export const SLOGANS = {
  en: [
    "Jai Jawan, Jai Kisan",
    "Jai Chhattisgarh",
    "Chhattisgarhiya Sable Badhiya",
    "Dhan Ka Katora, Hamar Chhattisgarh",
    "Jai Johar",
    "Happy Hareli to every household",
    "May the provider of food be happy",
  ],
  hi: [
    "जय जवान, जय किसान",
    "जय छत्तीसगढ़",
    "छत्तीसगढ़िया सबले बढ़िया",
    "धान के कटोरा, हमर छत्तीसगढ़",
    "जय जोहार",
    "हरेली तिहार के गाड़ा गाड़ा बधाई",
    "अन्नदाता सुखी भवः",
  ],
  cg: [
    "जय जवान, जय किसान",
    "जय छत्तीसगढ़",
    "छत्तीसगढ़िया सबले बढ़िया",
    "धान के कटोरा, हमर छत्तीसगढ़",
    "जय जोहार",
    "हरेली तिहार के गाड़ा गाड़ा बधाई",
    "माटी के लाल, देश के शान",
  ],
};
