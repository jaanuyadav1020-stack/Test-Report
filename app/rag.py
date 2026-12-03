"""Tiny BM25 retriever + extractive 'generator' (deterministic LLM simulator)."""
import math, re
from kb import KB

STOP = set("a an the is are was were be to of in on for and or do does did i my you your we it its can how what when where which who why "
           "have has with about at by from this that there any me us please tell acme cloud get give want need much many long".split())

SYN = {"approv": "approval", "guarante": "sla"}  # DEF-001 fix: query vocabulary gaps found by RAG eval (R02, R06)

def stem(w):
    if len(w) > 3 and w.endswith("s") and not w.endswith("ss"): w = w[:-1]
    if len(w) > 4 and w.endswith("ed"): w = w[:-2]
    elif len(w) > 4 and w.endswith("e"): w = w[:-1]
    return SYN.get(w, w)

def tokens(text):
    return [stem(t) for t in re.findall(r"[a-z0-9]+", text.lower()) if t not in STOP]

_DOCS = [(d, tokens(d["title"] + " " + d["text"])) for d in KB]
_AVG = sum(len(t) for _, t in _DOCS) / len(_DOCS)
_DF = {}
for _, t in _DOCS:
    for w in set(t):
        _DF[w] = _DF.get(w, 0) + 1

def retrieve(query, k=3):
    q = set(tokens(query))
    out = []
    for d, t in _DOCS:
        score, matched = 0.0, 0
        for w in q:
            tf = t.count(w)
            if tf:
                matched += 1
                idf = math.log(1 + (len(_DOCS) - _DF[w] + 0.5) / (_DF[w] + 0.5))
                score += idf * tf * 2.5 / (tf + 1.5 * (0.25 + 0.75 * len(t) / _AVG))
        if matched:
            out.append({"id": d["id"], "title": d["title"], "score": round(score, 3),
                        "snippet": d["text"], "matched": matched})
    out.sort(key=lambda x: -x["score"])
    return out[:k], len(q)

def is_answerable(hits, nq):
    if not hits:
        return False
    need = 1 if nq <= 2 else 2
    return hits[0]["matched"] >= need

def best_sentences(query, doc_text, n=2):
    q = set(tokens(query))
    sents = re.split(r"(?<=[.!?])\s+", doc_text)
    scored = [(len(q & set(tokens(s))), i, s) for i, s in enumerate(sents)]
    scored = [x for x in scored if x[0] > 0]
    scored.sort(key=lambda x: (-x[0], x[1]))
    return " ".join(s for _, _, s in sorted(scored[:n], key=lambda x: x[1])) or sents[0]

def generate_answer(query, hits):
    return best_sentences(query, hits[0]["snippet"])
