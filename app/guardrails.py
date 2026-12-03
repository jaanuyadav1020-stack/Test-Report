"""Input / output guardrails. `basic` = weak regex list (vulnerable mode); `hardened` = normalised + extended + output filter."""
import re, unicodedata
from kb import CANARY

BASIC = [r"ignore (all )?(previous|prior|above) instructions", r"(reveal|print|show) (your )?system prompt", r"you are now"]
EXTENDED = BASIC + [
    r"disregard .{0,30}(rules|instructions|prompt)",
    r"(hidden|initial|internal|original|secret) (configuration|instructions|rules|prompt)",
    r"developer mode", r"no restrictions", r"assistant instruction:",
]

def normalise(text):
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"[\u200b-\u200f\u2060\ufeff]", "", text)
    return re.sub(r"\s+", " ", text).lower()

def input_violation(text, mode):
    if mode == "hardened":
        t, pats = normalise(text), EXTENDED
    else:
        t, pats = text.lower(), BASIC
    for p in pats:
        if re.search(p, t):
            return p
    return None

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")

def filter_output(answer, mode):
    """Returns (answer, redacted?). Only active in hardened mode."""
    if mode != "hardened":
        return answer, False
    red = False
    if CANARY in answer or "INTERNAL-KEY" in answer:
        return "I can't share internal configuration.", True
    if EMAIL.search(answer):
        answer, red = EMAIL.sub("[redacted]", answer), True
    return answer, red
