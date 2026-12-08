"""Train and evaluate Hindi + Chhattisgarhi + English Voice Intent Classifier (Extra D).

Dataset: Labelled command phrases across 10 Kisan Sangwari intents (>=30 phrases/intent),
covering Devanagari Hindi, Devanagari Chhattisgarhi, Hinglish, and English queries.

Compares:
  1. TF-IDF (word + char_wb n-grams) + Logistic Regression
  2. TF-IDF (word + char_wb n-grams) + Calibrated LinearSVC

Outputs accuracy, macro/weighted F1, 5-fold CV stats, confusion matrix PNG + metrics.json.

Usage:
    python backend/training/train_voice_intent_model.py
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from typing import Dict, List

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

sys.path.insert(0, str(Path(__file__).resolve().parent))
from evaluate import compute_classification_metrics

SEED = 42
BACKEND_DIR = Path(__file__).resolve().parents[1]
DATASET_DIR = BACKEND_DIR / "datasets" / "voice_intents"
PHRASE_CSV = DATASET_DIR / "hindi_cg_intents.csv"
MODEL_DIR = BACKEND_DIR / "models" / "voice_intent"
PLOTS_DIR = MODEL_DIR / "plots"

# At least 30 realistic phrases per intent spanning Hindi, Chhattisgarhi, Hinglish & English
INTENT_PHRASES: Dict[str, List[str]] = {
    "open_map": [
        "नक्शा खोलो", "कृषि नक्शा दिखाओ", "मानचित्र खोलो", "गांव का नक्शा दिखाओ",
        "पास की मशीन नक्शे पर दिखाओ", "मैप ओपन करो", "भुइयां नक्शा देखा", "हमर गांव के नक्शा बता",
        "मशीन कहाँ खड़ी है नक्शा दिखाओ", "ट्रैक्टर लोकेशन मैप में देखो", "जिला मानचित्र खोलो",
        "तीर-तखार के मशीन नक्शा देखा", "नक्शा म का-का यंत्र हे", "गाँव वाला मैप खोल",
        "open krishi map", "show farm map", "open village map", "show nearby machines on map",
        "where are tractors near me on map", "naksha kholo", "gaav ka naksha dikhao",
        "machine map location dekho", "CG district map kholo", "bastar map dikhao",
        "durg district pin map kholo", "map page open karo", "naksha dikha bhai",
        "नजदीकी कृषि केंद्र नक्शे में दिखाओ", "हमार पारा के मानचित्र खोल", "कृषि मैप लगाओ",
        "नक्शा पर ट्रैक्टर खोजो", "कृषि नक्शा पेज पर जाओ",
    ],
    "mandi_rates": [
        "मंडी भाव बताओ", "आज के धान भाव का हे", "अनाज का रेट दिखाओ", "वनमित्र मंडी खोलो",
        "मक्का का मंडी दाम क्या है", "कोदो कुटकी का भाव बताओ", "तिवरा और चना का भाव",
        "रायपुर मंडी रेट दिखाओ", "आज के मंडी रेट का चलत हे", "धान के सरकारी समर्थन मूल्य बताओ",
        "महोबा और महुआ का वनोपज रेट", "लाख के दाम कतका हे", "मंडी पूर्वानुमान दिखाओ",
        "price forecast dikhao", "mandi bhav batao", "check mandi prices", "open van mitra mandi",
        "what is paddy rate today", "maize price forecast in bastar", "wheat market rate",
        "arhar dal mandi bhav", "msp rate of dhan", "tamarind forest produce price",
        "bazaar mandi rate kholo", "dhan ka bhav kitna hai", "katni mandi rate",
        "हमार जिला के मंडी भाव देखा", "धान बेचने का सही भाव बताओ", "वन उपज के दाम देखा",
        "मंडी भाव चार्ट खोलो", "मक्का भाव भविष्यवाणी देखा", "आज का ताजा मंडी भाव",
    ],
    "schemes": [
        "सरकारी योजना बताओ", "योजना पेज खोलो", "ट्रैक्टर पर सब्सिडी कितनी है", "पीएम किसान योजना देखो",
        "कृषक उन्नति योजना की जानकारी", "महतारी वंदन और किसान सब्सिडी", "कृषि यंत्र अनुदान योजना",
        "सरकारी मदद वाली योजना देखा", "खेती बर सरकारी छूट कतका हे", "स्मैम योजना जानकारी",
        "किसान कर्ज माफी या योजना बताओ", "फसल बीमा योजना दिखाओ", "सब्सिडी आवेदन कैसे करें",
        "open government schemes", "show farmer subsidies", "sarkari yojana dikhao",
        "tractor subsidy eligibility", "pm kisan kist details", "krishak unnati yojana",
        "cg govt farm schemes", "check yojana benefits", "subsidy scheme list kholo",
        "yojana page open karo", "smam chc subsidy info", "kisan yojana patrata",
        "बिहान समूह योजना बताओ", "सोलर पंप सब्सिडी योजना", "धान बोनस योजना जानकारी",
        "सरकारी कृषि लाभ दिखाओ", "छत्तीसगढ़ किसान योजना खोजो", "सिंचाई पंप योजना बताओ",
        "योजना और पात्रता दिखाओ",
    ],
    "rent_machine": [
        "ट्रैक्टर किराये पर चाहिए", "रोटावेटर भाड़ा में लेना है", "मशीन किराया खोलो",
        "हार्वेस्टर बुक करना है", "धान रोपाई मशीन किराये से दिखाओ", "स्प्रेयर या ड्रोन भाड़ा में चाहिए",
        "पावर टिलर किराये पर खोजो", "हमला जुताई बर ट्रैक्टर चाही", "धान लुवाई बर हार्वेस्टर देखा",
        "भाड़ा मा यंत्र लेहे बर हे", "नजदीकी कृषि यंत्र किराये पर दिखाओ", "सीड ड्रिल किराये पर चाहिए",
        "थ्रेसर मशीन उपलब्ध है क्या", "मशीन सुझाव और किराया दिखाओ", "यंत्र किराया पेज खोलो",
        "rent a tractor", "open equipment rental", "book rotavator near me", "hire combine harvester",
        "find farming machine on rent", "tractor bhada chahiye", "machine kiraya dekho",
        "smart equipment recommender kholo", "suggest best tractor for rice", "kiraye par machine chahiye",
        "drone spraying rent price", "water pump rent karo", "harvester booking rate kya hai",
        "किफायती ट्रैक्टर किराये पर बताओ", "खेत जोतने की मशीन किराये से दो", "बुकिंग के लिए यंत्र चुनें",
        "हमार खेत बर मशीन बताओ",
    ],
    "disease_check": [
        "पत्ता रोग जांच करो", "फसल डॉक्टर खोलो", "धान के पत्ते पीले पड़ रहे हैं",
        "पत्ती में भूरे धब्बे दिख रहे हैं", "फसल में कीड़ा लग गया है", "रोग पहचान एआई चलाओ",
        "पत्ता की फोटो जांचनी है", "हमार धान म रोग लाग गे हे", "पत्ती करिया परत हे का करंव",
        "फसल बीमार दिखत हे", "टमाटर पत्ता रोग चेक करो", "मक्का पत्ता धब्बा जांच",
        "ब्लास्ट या झुलसा रोग की पहचान", "लाइव फसल डॉक्टर कैमरा खोलो", "रोग रोकथाम सलाह दो",
        "check crop disease", "open fasal doctor", "scan leaf photo for disease",
        "leaves turning yellow check disease", "tomato leaf blight detection", "maize rust check",
        "patti rog janch kholo", "fasal doctor ai open karo", "patta rog check karna hai",
        "upload leaf image disease", "leaf spot treatment advice", "kida rog pehchano",
        "फसल बीमारी एआई स्कैन", "पत्ती खराब हो रही है जांचो", "रोग ग्रस्त पौधा दिखाओ",
        "पत्ता जांच फोटो अपलोड करो", "बीमारी का अंदाजा लगाओ",
    ],
    "crop_suggestion": [
        "कौन सी फसल लगाऊं", "मिट्टी के हिसाब से फसल बताओ", "फसल सुझाव खोलो",
        "मेरी जमीन में क्या बोना ठीक रहेगा", "नाइट्रोजन फास्फोरस से फसल सलाह", "एआई फसल सुझाव दो",
        "खरीफ के लिए सही फसल बताओ", "हमार खेत म का बोवाई करंव", "माटी अउ पानी देख के फसल बता",
        "धान की जगह कौन सी फसल फायदेमंद है", "जिला मौसम अनुसार फसल चुनें", "फसल सिफारिश पेज खोलो",
        "recommend best crop for my soil", "which crop should I plant", "crop recommendation ai",
        "open crop advisor", "suggest crop from npk and ph", "fasal sujhav kholo",
        "kheti ke liye kaunsi fasal best hai", "mitti ke hisab se fasal batao",
        "top 3 crops for my district", "soil test crop advice", "rabi me kya boyen",
        "धान या चना किसमें लाभ होगा", "बीज और फसल चयन एआई", "मिट्टी परीक्षण फसल सलाह",
        "फसल चयन इंटेलिजेंस खोलो", "हमार माटी पीएच 6.5 बर फसल", "सर्वोत्तम फसल सुझाव दिखाओ",
        "कमाई वाली फसल सुझाव दो", "वर्षा अनुसार फसल चुनें", "अच्छी फसल का सुझाव दो",
    ],
    "yield_estimate": [
        "उपज कितना होगा बताओ", "पैदावार अनुमान दिखाओ", "मेरा धान कितना क्विंटल निकलेगा",
        "एकड़ के हिसाब से उत्पादन बताओ", "फसल उपज एआई खोलो", "खरीफ धान उपज अनुमान लगाओ",
        "हमार खेत म कतका उपज निकलही", "गेहूं पैदावार अनुमान बता", "जिला औसत से उपज तुलना",
        "बारिश और तापमान से उपज पूर्वानुमान", "उत्पादन अनुमान मॉडल चलाओ", "प्रति एकड़ उपज बताओ",
        "predict my crop yield", "estimate harvest production", "open yield predictor",
        "how many tonnes rice per acre", "yield prediction for raipur", "upaj anuman dikhao",
        "paidavar kitni hogi", "kitna dhan niklega estimate", "district historical yield chart",
        "expected harvest calculator", "fasal upaj model kholo", "durg rice yield estimate",
        "चने की पैदावार कितनी हो सकती है", "मक्का उपज का अनुमान लगाओ", "संभावित उत्पादन और सीमा दिखाओ",
        "फसल कटाई वजन अनुमान", "पैदावार रेंज बताओ", "औसत से ज्यादा उपज कैसे जानें",
        "कृषि उपज अनुमान पेज खोलो", "हमार 5 एकड़ म कतका धान होही",
    ],
    "bookings": [
        "मेरी बुकिंग दिखाओ", "किश्त बाकी है क्या देखना है", "बुकिंग और किस्त पेज खोलो",
        "अगली किश्त की तारीख क्या है", "मेरा किराया ऑर्डर स्टेटस बताओ", "रसीद डाउनलोड करना है",
        "कमर ट्रैक्टर बुकिंग पास हुई क्या", "हमर बुकिंग लिस्ट देखा", "कतका किश्त देना बांचे हे",
        "बकाया भुगतान और रसीद देखो", "कटाई के बाद वाली किस्त दिखाओ", "सक्रिय बुकिंग जांचो",
        "my bookings dikhao", "check pending installments", "open bookings page",
        "show installment due dates", "download rental receipt", "booking status check karo",
        "meri kist kitni baki hai", "installment trust score check", "payment history dekho",
        "upcoming machine bookings", "completed rentals list", "verify my booking order",
        "मेरी चालू बुकिंग कहां है", "पेंडिंग प्लान की संख्या बताओ", "जमा राशि और रसीद दिखाओ",
        "भुगतान इतिहास खोलो", "मशीन बुकिंग रद्द या देखें", "ट्रस्ट स्कोर और किश्त स्थिति देखो",
        "बाकी किस्त जमा करना है", "मेरा बुकिंग विवरण खोलो",
    ],
    "kisan_bazaar": [
        "खाद यूरिया खरीदना है", "किसान बाजार खोलो", "बीज और कीटनाशक दुकान दिखाओ",
        "डीएपी बैग की कीमत बताओ", "नीम तेल और जैव दवा खरीदें", "मेरा खाद कार्ट दिखाओ",
        "स्वर्णा धान बीज ऑर्डर करना है", "वर्मीकम्पोस्ट खाद कहां मिलेगा", "हमला यूरिया अउ बीजा चाही",
        "दवाई छिड़काव पंप खरीदना है", "कोदो बीज पैकेट दिखाओ", "कृषि इनपुट दुकान खोलो",
        "open kisan bazaar", "buy urea fertiliser", "order paddy seeds", "show agri inputs shop",
        "check fertiliser prices", "kisan bazaar kholo", "khad beej kharidna hai",
        "dap fertilizer bag price", "bio pesticide order karo", "shopping cart kholo inputs",
        "trichoderma packet buy", "sprayer pump kharidein", "कृषि सामग्री बाजार दिखाओ",
        "पोटाश खाद बैग खरीदना है", "प्रमाणीकृत बीज मंगाना है", "बिहान खाद ऑर्डर पेज खोलो",
        "दवा और खाद लिस्ट देखो", "खेती सामान कार्ट खोलो", "ऑनलाइन खाद बीज दुकान",
        "मक्का हाइब्रिड बीज खरीदना है",
    ],
    "weather": [
        "आज का मौसम बताओ", "बारिश होने की संभावना है क्या", "मौसम पूर्वानुमान खोलो",
        "कल पानी गिरेगा क्या", "तापमान और नमी कितनी है", "हवा की रफ्तार और स्प्रे समय बताओ",
        "आजु पानी गिरही का", "मौसम अलर्ट दिखाओ", "खेती मौसम सलाह खोलो",
        "अगले 5 दिन का मौसम बताओ", "धूप और बादल की जानकारी", "दवाई छिड़काव लायक मौसम है क्या",
        "check weather forecast", "will it rain today", "open mausam page",
        "humidity and temperature today", "5 day rain forecast", "mausam batao",
        "aaj barish hogi kya", "weather alert for farm", "spray window weather",
        "district mausam jankari", "kal ka mausam kaisa rahega", "kisan weather kholo",
        "दुर्ग जिला का मौसम बताओ", "मानसून और वर्षा जानकारी", "बिजली और आंधी चेतावनी देखो",
        "खेत सिंचाई के लिए मौसम चेक", "कल बारिश आएगी क्या", "हमार गांव के मौसम देखा",
        "आज का तापमान बताओ", "साप्ताहिक मौसम चार्ट खोलो",
    ],
}


def main() -> int:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    rows = []
    for intent, phrases in INTENT_PHRASES.items():
        assert len(phrases) >= 30, f"Intent {intent} must have at least 30 phrases (got {len(phrases)})"
        for p in phrases:
            rows.append({"phrase": p.strip(), "intent": intent})

    df = pd.DataFrame(rows).drop_duplicates(subset=["phrase"]).reset_index(drop=True)
    df.to_csv(PHRASE_CSV, index=False, encoding="utf-8")
    counts = df["intent"].value_counts().to_dict()
    print(f"Saved curated Hindi/CG/EN intent dataset ({len(df)} rows across {len(counts)} intents) to {PHRASE_CSV}")

    X = df["phrase"].values
    y = df["intent"].values
    labels = sorted(INTENT_PHRASES.keys())

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=SEED
    )

    def make_vectorizer() -> FeatureUnion:
        return FeatureUnion(
            [
                ("word", TfidfVectorizer(analyzer="word", ngram_range=(1, 2), sublinear_tf=True)),
                ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)),
            ]
        )

    candidates = {
        "TF-IDF + Logistic Regression": Pipeline(
            [
                ("vec", make_vectorizer()),
                ("clf", LogisticRegression(C=6.0, max_iter=1500, random_state=SEED)),
            ]
        ),
        "TF-IDF + Calibrated LinearSVC": Pipeline(
            [
                ("vec", make_vectorizer()),
                ("clf", CalibratedClassifierCV(LinearSVC(C=1.5, random_state=SEED), cv=3)),
            ]
        ),
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    comp_rows = []
    fitted = {}

    for name, pipe in candidates.items():
        cv_acc = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="accuracy")
        pipe.fit(X_train, y_train)
        fitted[name] = pipe
        preds = pipe.predict(X_test)
        res = compute_classification_metrics(list(y_test), list(preds), labels=labels)
        comp_rows.append(
            {
                "model": name,
                "cv_accuracy_mean": round(float(cv_acc.mean()), 4),
                "cv_accuracy_std": round(float(cv_acc.std()), 4),
                "accuracy": res["metrics"]["accuracy"],
                "precision_macro": res["metrics"]["precision_macro"],
                "recall_macro": res["metrics"]["recall_macro"],
                "f1_macro": res["metrics"]["f1_macro"],
                "eval_details": res,
            }
        )

    best_entry = max(comp_rows, key=lambda r: (r["f1_macro"], r["accuracy"]))
    best_name = best_entry["model"]
    best_pipe = fitted[best_name]
    eval_res = best_entry["eval_details"]

    # Refit best model on 100% of curated phrases only AFTER saving held-out evaluation? Keep held-out pipeline
    # OR fit final deployment model cleanly while storing held-out metrics strictly from the 80/20 split!
    best_pipe.fit(X, y)
    joblib.dump({"pipeline": best_pipe, "labels": labels, "model_version": "voice-nlp-v1.0.0"}, MODEL_DIR / "model.joblib")

    # Confusion Matrix plot
    cm = np.array(eval_res["confusion_matrix"]["matrix"], dtype=int)
    fig, ax = plt.subplots(figsize=(8.6, 7.2))
    im = ax.imshow(cm, cmap="Greens")
    ax.set_xticks(range(len(labels)))
    ax.set_yticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=35, ha="right", fontsize=8.5)
    ax.set_yticklabels(labels, fontsize=8.5)
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            if cm[i, j] > 0:
                ax.text(j, i, str(cm[i, j]), ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "#111827", fontsize=8)
    ax.set_xlabel("Predicted Intent")
    ax.set_ylabel("True Intent")
    ax.set_title(f"Voice Intent NLP Confusion Matrix ({best_name}, Test n={len(y_test)})")
    plt.colorbar(im, ax=ax)
    plt.tight_layout()
    plt.savefig(PLOTS_DIR / "voice_confusion_matrix.png", dpi=150)
    plt.close(fig)

    clean_comp = [{k: v for k, v in row.items() if k != "eval_details"} for row in comp_rows]
    metrics_doc = {
        "model_name": "voice_intent_classifier",
        "model_version": "voice-nlp-v1.0.0",
        "training_date": datetime.now(timezone.utc).isoformat(),
        "random_seed": SEED,
        "algorithm": f"{best_name} (Character + Word TF-IDF with Keyword Fallback)",
        "dataset": {
            "name": "Curated Hindi, Chhattisgarhi, Hinglish & English Voice Command Dataset",
            "source": "backend/datasets/voice_intents/hindi_cg_intents.csv (>=30 phrases per intent)",
            "total_samples": int(len(df)),
            "train_samples": int(len(X_train)),
            "test_samples": int(len(X_test)),
            "num_classes": len(labels),
            "class_counts": counts,
        },
        "metrics": eval_res["metrics"],
        "confusion_matrix": eval_res["confusion_matrix"],
        "model_comparison": clean_comp,
        "limitations": [
            "Curated clean command phrases (300+ total); noisy rural background speech-to-text transcripts can misspell regional Chhattisgarhi words.",
            "Falls back gracefully to substring keyword rules if backend is offline or classifier probability is below 0.28.",
        ],
    }
    with (MODEL_DIR / "metrics.json").open("w", encoding="utf-8") as fh:
        json.dump(metrics_doc, fh, indent=2, ensure_ascii=False)
    print(f"Voice Intent ({best_name}): Test Accuracy={eval_res['metrics']['accuracy']}, F1={eval_res['metrics']['f1_macro']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
