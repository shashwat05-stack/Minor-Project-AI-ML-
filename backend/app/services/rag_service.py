"""Simple TF-IDF vector RAG retriever over curated markdown files in `backend/app/data/kb/`."""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import re
from typing import List, Tuple

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

KB_DIR = Path(__file__).resolve().parent.parent / "data" / "kb"
MIN_RAG_SCORE = 0.06

# Bilingual Hindi / Chhattisgarhi -> English query enrichment tokens so cross-script searches match cleanly
BILINGUAL_SYNONYMS = {
    "धान": "paddy rice kharif blast blight",
    "चावल": "paddy rice",
    "गेहूं": "wheat rabi",
    "चना": "gram chickpea rabi pulses",
    "मक्का": "maize corn",
    "कोदो": "millet kodo ragi",
    "कुटकी": "millet kodo ragi",
    "सरसों": "mustard rapeseed rabi",
    "टमाटर": "tomato blight",
    "आलू": "potato blight",
    "मिट्टी": "soil ph npk fertilizer",
    "माटी": "soil ph npk fertilizer",
    "खाद": "fertilizer npk nitrogen phosphorus potassium soil health card",
    "रोग": "disease blight blast rust symptoms prevention kvk",
    "बीमारी": "disease blight blast rust symptoms prevention kvk",
    "पत्ता": "leaf disease blight blast spots",
    "दवाई": "pesticide safety label kvk officer no dosage",
    "कीटनाशक": "pesticide safety label kvk officer",
    "किराया": "rental cost fee deposit installment",
    "भाड़ा": "rental cost fee deposit installment",
    "किस्त": "installment plans maximum 3 pending deposit",
    "किश्त": "installment plans maximum 3 pending deposit",
    "यंत्र": "tractor rotavator transplanter harvester machinery equipment",
    "मशीन": "tractor rotavator transplanter harvester machinery equipment",
    "ट्रैक्टर": "tractor rotavator puddling land preparation",
    "योजना": "scheme smam subsidy pm-kisan pmfby bihan chc",
    "सब्सिडी": "smam subsidy chc custom hiring bihan",
    "बीमा": "pmfby crop insurance",
    "खरीफ": "kharif paddy monsoon june october",
    "रबी": "rabi gram wheat mustard november march",
    "मौसम": "rainfall humidity temperature weather season",
    "पानी": "rainfall irrigation drainage water pump",
    "बारिश": "rainfall kharif drainage storm",
    "सुझाव": "recommendation model crop equipment",
    "उपज": "yield production tonnes",
    "खरीद": "rent vs buy purchase price ownership",
}


@dataclass(frozen=True)
class KbChunk:
    source_file: str
    section: str
    text: str


class CuratedKbIndex:
    """In-memory TF-IDF vector index over curated markdown documentation."""

    def __init__(self, kb_dir: Path = KB_DIR) -> None:
        self.kb_dir = Path(kb_dir)
        self.chunks: List[KbChunk] = []
        self.vectorizer: TfidfVectorizer | None = None
        self.matrix = None
        self._build()

    def _build(self) -> None:
        chunks: List[KbChunk] = []
        if self.kb_dir.is_dir():
            for md_file in sorted(self.kb_dir.glob("*.md")):
                content = md_file.read_text(encoding="utf-8")
                current_heading = md_file.stem.replace("_", " ").title()
                buf: List[str] = []
                for line in content.splitlines():
                    if line.startswith("## "):
                        text = "\n".join(buf).strip()
                        if len(text) > 40:
                            chunks.append(KbChunk(md_file.name, current_heading, text))
                        current_heading = line[3:].strip()
                        buf = []
                    elif line.startswith("# "):
                        if not buf:
                            current_heading = line[2:].strip()
                    else:
                        buf.append(line)
                tail = "\n".join(buf).strip()
                if len(tail) > 40:
                    chunks.append(KbChunk(md_file.name, current_heading, tail))

        self.chunks = chunks
        if not chunks:
            return

        corpus = [f"{c.section}\n{c.text}" for c in chunks]
        self.vectorizer = TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
            token_pattern=r"(?u)\b\w+\b",
        )
        self.matrix = self.vectorizer.fit_transform(corpus)

    def _expand_query(self, query: str) -> str:
        extra: List[str] = [query]
        low = query.lower()
        for dev_term, en_syn in BILINGUAL_SYNONYMS.items():
            if dev_term in low:
                extra.append(en_syn)
        return " ".join(extra)

    def search(self, query: str, top_k: int = 3, min_score: float = MIN_RAG_SCORE) -> List[Tuple[KbChunk, float]]:
        if not self.chunks or self.vectorizer is None or self.matrix is None:
            return []
        expanded = self._expand_query(query)
        q_vec = self.vectorizer.transform([expanded])
        sims = cosine_similarity(q_vec, self.matrix).reshape(-1)
        ranked_idx = np.argsort(sims)[::-1][:top_k]
        hits: List[Tuple[KbChunk, float]] = []
        for idx in ranked_idx:
            score = float(sims[idx])
            if score >= min_score:
                hits.append((self.chunks[int(idx)], round(score, 4)))
        return hits


@lru_cache
def get_kb_index() -> CuratedKbIndex:
    return CuratedKbIndex()


def clean_excerpt(text: str, max_chars: int = 260) -> str:
    single = re.sub(r"\s+", " ", text).strip()
    return single if len(single) <= max_chars else single[: max_chars - 1].rstrip() + "…"
