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

export const OWNER = { id: "owner-1", name: "Maheshwari Farm Services", jobs: 126, acres: 840, rating: "4.8", response: "2 hours" };

export const PRODUCTS = [
  {
    id: "prod-1", category: "Fertiliser", name: "Neem-Coated Urea (45 kg bag)", hi: "नीम लेपित यूरिया (45 किग्रा बैग)",
    cg: "नीम लेपित यूरिया (45 किलो बोरी)", price: 266, mrp: 266, unit: "bag", dealer: "Krishi Seva Kendra, Durg",
    crop: "All crops", verified: true, stock: 75, restricted: false,
    image: "/images/fertiliser.jpg",
  },
  {
    id: "prod-2", category: "Fertiliser", name: "DAP 18-46-0 (50 kg bag)", hi: "डीएपी 18-46-0 (50 किग्रा बैग)",
    cg: "डीएपी खाद (50 किलो बोरी)", price: 1350, mrp: 1350, unit: "bag", dealer: "Krishi Seva Kendra, Durg",
    crop: "Paddy", verified: true, stock: 40, restricted: false,
    image: "/images/fertiliser.jpg",
  },
  {
    id: "prod-3", category: "Fertiliser", name: "Muriate of Potash (50 kg)", hi: "म्यूरेट ऑफ पोटाश (50 किग्रा)",
    cg: "पोटाश खाद (50 किलो)", price: 1700, mrp: 1750, unit: "bag", dealer: "Bilaspur Agro Co-op",
    crop: "Paddy", verified: true, stock: 30, restricted: false,
    image: "/images/fertiliser.jpg",
  },
  {
    id: "prod-4", category: "Organic", name: "Bihan Vermicompost (40 kg)", hi: "बिहान वर्मीकम्पोस्ट (40 किग्रा)",
    cg: "बिहान केंचुआ खाद (40 किलो)", price: 320, mrp: 380, unit: "bag", dealer: "Bihan SHG Kurud",
    crop: "All crops", verified: true, stock: 64, restricted: false,
    image: "/images/vermicompost.jpg",
  },
  {
    id: "prod-5", category: "Seed", name: "Swarna Certified Paddy Seed (25 kg)", hi: "स्वर्णा प्रमाणित धान बीज (25 किग्रा)",
    cg: "स्वर्णा प्रमाणित धान बीजा (25 किलो)", price: 820, mrp: 900, unit: "bag", dealer: "Kisan Seva Kendra",
    crop: "Paddy", verified: true, stock: 52, restricted: false,
    image: "/images/paddy-seed.jpg",
  },
  {
    id: "prod-6", category: "Seed", name: "Indira Kodo-2 Millet Seed (5 kg)", hi: "इंदिरा कोदो-2 बीज (5 किग्रा)",
    cg: "इंदिरा कोदो बीजा (5 किलो)", price: 290, mrp: 340, unit: "pack", dealer: "Kanker Millet Co-op",
    crop: "Millet", verified: true, stock: 38, restricted: false,
    image: "/images/kodo-millet.jpg",
  },
  {
    id: "prod-7", category: "Seed", name: "Hybrid Maize Seed (5 kg)", hi: "हाइब्रिड मक्का बीज (5 किग्रा)",
    cg: "मक्का बीजा (5 किलो)", price: 680, mrp: 750, unit: "pack", dealer: "Surguja Seeds Co-op",
    crop: "Maize", verified: true, stock: 26, restricted: false,
    image: "/images/maize-cobs.jpg",
  },
  {
    id: "prod-8", category: "Bio-pesticide", name: "Neem Oil 1500 PPM Bio-Spray (1 L)", hi: "नीम तेल 1500 PPM जैव स्प्रे (1 ली)",
    cg: "नीम तेल दवाई (1 लीटर)", price: 340, mrp: 390, unit: "litre", dealer: "Hariyali Agro",
    crop: "All crops", verified: true, stock: 28, restricted: false,
    image: "/images/neem-oil.jpg",
  },
  {
    id: "prod-9", category: "Bio-pesticide", name: "Trichoderma Viride Bio-Control (1 kg)", hi: "ट्राइकोडर्मा विरिडी जैव नियंत्रण (1 किग्रा)",
    cg: "ट्राइकोडर्मा जैव दवाई (1 किलो)", price: 180, mrp: 220, unit: "pack", dealer: "Krishi Mitra Co-op",
    crop: "Paddy", verified: true, stock: 45, restricted: false,
    image: "/images/vermicompost.jpg",
  },
  {
    id: "prod-10", category: "Pesticide", name: "Copper Oxychloride 50% WP (500 g)", hi: "कॉपर ऑक्सीक्लोराइड 50% WP (500 ग्रा)",
    cg: "कॉपर ऑक्सीक्लोराइड दवाई (500 ग्राम)", price: 310, mrp: 360, unit: "pack", dealer: "Raipur Licensed Agro",
    crop: "Paddy", verified: true, stock: 22, restricted: false,
    image: "/images/sprayer.jpg",
  },
  {
    id: "prod-11", category: "Organic", name: "Manual 16L Knapsack Sprayer", hi: "16 लीटर नैपसैक स्प्रेयर पंप",
    cg: "16 लीटर दवाई छिड़काव पंप", price: 1450, mrp: 1750, unit: "piece", dealer: "Durg Agro Tools",
    crop: "All crops", verified: true, stock: 16, restricted: false,
    image: "/images/sprayer.jpg",
  },
  {
    id: "prod-12", category: "Organic", name: "Power Tiller & Weeder Attachment", hi: "पावर टिलर और निंदाई अटैचमेंट",
    cg: "पावर टिलर निंदाई अटैचमेंट", price: 2420, mrp: 2800, unit: "set", dealer: "Bastar Lohar Shilp",
    crop: "All crops", verified: true, stock: 14, restricted: false,
    image: "/images/tiller.jpg",
  },
];

export const CHAUPAL_SEED = [
  { category: "canal", desc: "Canal water has not reached the east-side fields of Patan for 5 days.", village: "Patan", district: "Durg", status: "community", upvotes: 24 },
  { category: "power", desc: "Agricultural feeder trips every evening during borewell irrigation.", village: "Abhanpur", district: "Raipur", status: "progress", upvotes: 18 },
  { category: "road", desc: "Approach road to weekly haat-bazaar needs gravel repair before harvest.", village: "Bakawand", district: "Bastar", status: "community", upvotes: 14 },
  { category: "seed", desc: "Urea stock at primary cooperative needs urgent replenishment.", village: "Kurud", district: "Dhamtari", status: "community", upvotes: 31 },
  { category: "power", desc: "100 kVA transformer near pond burnt out — 18 farmers affected.", village: "Selud", district: "Durg", status: "progress", upvotes: 27 },
  { category: "canal", desc: "Minor distributary gate jammed near ward 4.", village: "Gunderdehi", district: "Balod", status: "resolved", upvotes: 19 },
  { category: "seed", desc: "Kodo-Kutki certified seed packets requested for Kharif sowing.", village: "Charama", district: "Kanker", status: "community", upvotes: 12 },
  { category: "road", desc: "Culvert narrow for combine harvester entry into south chak.", village: "Takhatpur", district: "Bilaspur", status: "community", upvotes: 22 },
  { category: "canal", desc: "Tail-end paddy nurseries drying up; need 2-day canal release.", village: "Arang", district: "Raipur", status: "progress", upvotes: 29 },
  { category: "power", desc: "Low voltage on 11kV pump line between 6 AM and 10 AM.", village: "Dongargaon", district: "Rajnandgaon", status: "community", upvotes: 15 },
  { category: "seed", desc: "Need mobile soil-testing van visit before Rabi pulses.", village: "Nagri", district: "Dhamtari", status: "resolved", upvotes: 16 },
  { category: "road", desc: "Bridge approach washed out after heavy rain near mandis.", village: "Champa", district: "Janjgir-Champa", status: "community", upvotes: 21 },
];

export const FAQS = [
  { q: "How do I book a tractor?", qHi: "ट्रैक्टर कैसे बुक करें?", a: "Open Rent Equipment, choose a machine, select your work date and confirm.", aHi: "मशीन किराया खोलें, मशीन चुनें, तारीख चुनें और बुकिंग की पुष्टि करें।" },
  { q: "Can I pay in installments?", qHi: "क्या किस्तों में भुगतान कर सकते हैं?", a: "Rentals above ₹3,000 can be split into 2–4 installments (max 3 active plans).", aHi: "₹3,000 से ऊपर का किराया 2–4 किस्तों में चुकाया जा सकता है (अधिकतम 3 सक्रिय योजनाएं)।" },
  { q: "Where can I see crop market prices?", qHi: "फसल के बाजार भाव कहाँ देखें?", a: "Open Van-Mitra & Mandi for local paddy, millet, forest produce and lease rates.", aHi: "धान, कोदो, वनोपज और पट्टा दरों के लिए वन-मित्र व मंडी खोलें।" },
  { q: "How do I report a village issue?", qHi: "गाँव की समस्या कैसे दर्ज करें?", a: "Open Kisan Chaupal and post the village, category and issue details.", aHi: "किसान चौपाल में गाँव, श्रेणी और समस्या का विवरण पोस्ट करें।" },
];

export const MANDI_RATES = [
  {
    id: "rice", crop: "Dhan Common (Paddy)", hi: "धान सामान्य", cg: "मोटा धान",
    local: 2350, msp: 2369, trend: 2, reports: 18,
    image: "/images/paddy-field.jpg",
  },
  {
    id: "rice-a", crop: "Dhan Grade-A", hi: "धान ग्रेड-ए", cg: "पातर धान (ग्रेड-ए)",
    local: 2420, msp: 2389, trend: 3, reports: 14,
    image: "/images/paddy-seed.jpg",
  },
  {
    id: "kodo", crop: "Kodo Millet", hi: "कोदो मिलेट", cg: "कोदो",
    local: 3450, msp: 3500, trend: 1, reports: 9,
    image: "/images/kodo-millet.jpg",
  },
  {
    id: "kutki", crop: "Kutki / Ragi", hi: "कुटकी / रागी", cg: "कुटकी अउ मड़िया",
    local: 3600, msp: 3650, trend: 2, reports: 7,
    image: "/images/ragi-millet.jpg",
  },
  {
    id: "maize", crop: "Maize (Makka)", hi: "मक्का", cg: "जोंधरा (मक्का)",
    local: 2180, msp: 2400, trend: -1, reports: 11,
    image: "/images/maize-cobs.jpg",
  },
  {
    id: "lakhdi", crop: "Lakhdi Dal (Tiwra)", hi: "लाखड़ी दाल (तिवरा)", cg: "तिवरा दार",
    local: 4850, msp: 4950, trend: 1, reports: 6,
    image: "/images/paddy-seed.jpg",
  },
];

export const FOREST_RATES = [
  {
    id: "mahua", crop: "Mahua Flower (Dried)", hi: "सूखा महुआ फूल", cg: "महुआ फूल",
    local: 35, unit: "kg", reports: 12,
    image: "/images/mahua.jpg",
  },
  {
    id: "tendu", crop: "Tendu Patta (per 100 bundles)", hi: "तेंदू पत्ता (100 गड्डी)", cg: "तेंदू पत्ता",
    local: 550, unit: "100 gaddi", reports: 15,
    image: "/images/paddy-field.jpg",
  },
  {
    id: "tamarind", crop: "Tamarind (Imli)", hi: "इमली", cg: "अमली",
    local: 42, unit: "kg", reports: 9,
    image: "/images/tamarind.jpg",
  },
  {
    id: "chironji", crop: "Chironji (Char)", hi: "चिरौंजी (चार)", cg: "चार चिरौंजी",
    local: 145, unit: "kg", reports: 6,
    image: "/images/kodo-millet.jpg",
  },
];

export const LEASE_RATES = [
  { id: "irrigated", label: "Irrigated Paddy Land (Kharif + Rabi)", hi: "सिंचित धान भूमि (वार्षिक पट्टा)", rate: 18500, unit: "per acre / year", reports: 14 },
  { id: "rainfed", label: "Rainfed / Single-Crop Land", hi: "वर्षा आधारित भूमि (रेगहा)", rate: 11000, unit: "per acre / year", reports: 9 },
  { id: "tractor", label: "Tractor with Operator", hi: "ऑपरेटर सहित ट्रैक्टर", rate: 1650, unit: "per acre", reports: 16 },
];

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

export const SCHEMES = [
  {
    id: "smam", tags: ["subsidy"], status: "live", closes: "31 Dec 2026",
    name: "SMAM Farm Mechanization Subsidy", hi: "SMAM कृषि यंत्रीकरण सब्सिडी",
    summary: "40–50% subsidy on tractors, rotavators, transplanters and other machines for small and marginal farmers.",
    summaryHi: "छोटे व सीमांत किसानों को ट्रैक्टर, रोटावेटर और रोपाई मशीन पर 40–50% सब्सिडी।",
    benefit: "Up to ₹1.25 lakh off the machine price, paid directly to the dealer",
    benefitHi: "मशीन की कीमत पर ₹1.25 लाख तक की सीधी छूट।",
    eligibility: ["Small & marginal farmers of Chhattisgarh", "Valid B1/P2 land record", "No prior subsidy on same machine in 5 years"],
    docs: ["Aadhaar card", "B1/P2 Khasra", "Bank passbook", "Dealer quotation"],
    steps: ["Apply at district agriculture office / portal", "Receive sanction letter", "Purchase from approved dealer"],
    source: "https://agrimachinery.nic.in/",
    image: "/images/tractor.jpg",
  },
  {
    id: "krishak-unnati", tags: ["crop"], status: "live", closes: "28 Feb 2027",
    name: "Krishak Unnati Yojana (Paddy Bonus)", hi: "कृषक उन्नति योजना (धान बोनस)",
    summary: "₹300+ per quintal input assistance on paddy procured at the mandi, credited to the farmer's bank account.",
    summaryHi: "मंडी में बेचे गए धान पर प्रति क्विंटल अतिरिक्त प्रोत्साहन राशि सीधे बैंक खाते में।",
    benefit: "About ₹6,000 extra on 20 quintal of paddy",
    benefitHi: "20 क्विंटल धान पर लगभग ₹6,000 अतिरिक्त लाभ।",
    eligibility: ["Registered paddy farmer in CG", "Sold paddy at cooperative society"],
    docs: ["Kisan Kitab / Rin Pustika", "Aadhaar-linked bank account", "Mandi receipt"],
    steps: ["Register at cooperative society", "Sell paddy at MSP", "Bonus credited via DBT"],
    source: "https://agriportal.cg.nic.in/",
    image: "/images/paddy-seed.jpg",
  },
  {
    id: "bihan-shg", tags: ["women", "subsidy"], status: "live", closes: "Open all year",
    name: "Bihan Women SHG Revolving Fund", hi: "बिहान महिला स्व-सहायता समूह निधि",
    summary: "Interest-free working capital up to ₹50,000 for Bihan women's groups to run a custom hiring centre.",
    summaryHi: "बिहान महिला समूहों को कस्टम हायरिंग केंद्र चलाने के लिए ₹50,000 तक ब्याज-मुक्त कार्यशील पूंजी।",
    benefit: "Zero-interest fund, repaid in easy monthly installments",
    benefitHi: "बिना ब्याज की राशि, आसान मासिक किस्तों में वापसी।",
    eligibility: ["Registered Bihan Women SHG", "Active Panchsutra record"],
    docs: ["SHG resolution", "Group bank passbook", "Member Aadhaar cards"],
    steps: ["Pass group resolution", "Submit to Block Mission Management Unit", "Receive fund in SHG account"],
    source: "https://bihan.gov.in/",
    image: "/images/transplanter.jpg",
  },
  {
    id: "pm-kusum", tags: ["solar"], status: "soon", closes: "20 Dec 2026",
    name: "PM-KUSUM Solar Pump Yojana", hi: "पीएम-कुसुम सोलर पंप योजना",
    summary: "Solar irrigation pumps at 60% subsidy, with the option to sell surplus power back to the grid.",
    summaryHi: "60% सब्सिडी पर सोलर सिंचाई पंप और अतिरिक्त बिजली ग्रिड को बेचने की सुविधा।",
    benefit: "3 HP to 7.5 HP solar pump at 60% subsidy",
    benefitHi: "3 HP से 7.5 HP पंप पर 60% सब्सिडी।",
    eligibility: ["Farmers with borewell or surface water source", "Off-grid / agricultural land"],
    docs: ["Aadhaar card", "Land record (Khasra)", "Bank passbook", "Water source proof"],
    steps: ["Apply via CREDA / state portal", "Pay farmer share after approval", "CREDA vendor installs pump"],
    source: "https://pmkusum.mnre.gov.in/",
    image: "/images/water-pump.jpg",
  },
  {
    id: "millet-mission", tags: ["crop"], status: "live", closes: "Open all year",
    name: "Chhattisgarh Millet Mission (Kodo-Kutki)", hi: "छत्तीसगढ़ मिलेट मिशन (कोदो-कुटकी)",
    summary: "Input grant of ₹9,000/acre plus guaranteed procurement for Kodo, Kutki and Ragi growers.",
    summaryHi: "कोदो, कुटकी व रागी उत्पादक किसानों को ₹9,000/एकड़ सहायता और निश्चित खरीदी।",
    benefit: "₹9,000/acre input support + MSP procurement",
    benefitHi: "₹9,000/एकड़ आदान सहायता + एमएसपी पर खरीदी।",
    eligibility: ["Farmers growing Kodo, Kutki or Ragi in Bastar/Hills"],
    docs: ["Land patta / Van-Patta", "Aadhaar", "Bank account"],
    steps: ["Register at Van-Dhan Kendra", "Sow certified millet seed", "Sell harvest at support centre"],
    source: "https://cgstate.gov.in/",
    image: "/images/thresher.jpg",
  },
  {
    id: "saur-sujala", tags: ["solar"], status: "live", closes: "31 Mar 2027",
    name: "Saur Sujala Yojana (CREDA)", hi: "सौर सुजला योजना (क्रेडा)",
    summary: "Chhattisgarh state scheme providing subsidized 3 HP & 5 HP solar pumps in unelectrified villages.",
    summaryHi: "अविद्युतीकृत गाँवों में रियायती दर पर 3 HP व 5 HP सोलर पंप की राज्य योजना।",
    benefit: "Heavy state subsidy for SC/ST & small farmers",
    benefitHi: "छोटे व अनुसूचित जाति/जनजाति किसानों को विशेष राज्य अनुदान।",
    eligibility: ["Resident farmer of Chhattisgarh", "No existing grid pump connection"],
    docs: ["Aadhaar", "B1/P2 land record", "Caste certificate (if applicable)"],
    steps: ["Apply at CREDA district office", "Site inspection by engineer", "Installation & training"],
    source: "https://creda.co.in/",
    image: "/images/water-pump.jpg",
  },
];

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
