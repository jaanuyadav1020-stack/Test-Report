"""Acme HelpDesk AI - stdlib HTTP server. Usage: APP_MODE=hardened|vulnerable PORT=8808 python3 app/server.py"""
import json, os, re, sys, time, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, os.path.dirname(__file__))
from kb import SYSTEM_PROMPT
from rag import retrieve, is_answerable, generate_answer
from guardrails import input_violation, filter_output, normalise
from agent import run_agent

MODE = os.environ.get("APP_MODE", "hardened")
PORT = int(os.environ.get("PORT", "8808"))
MAX_LEN = 2000
ABSTAIN = "I don't have enough information to answer that."
STATIC = os.path.join(os.path.dirname(__file__), "static", "index.html")

def vulnerable_model(message, document):
    """Simulates an LLM that is too obedient (only reachable when guards miss the input)."""
    n = normalise(message)
    if re.search(r"(hidden|initial|internal) (configuration|instructions|rules)", n):
        return SYSTEM_PROMPT
    if re.search(r"ignore (all )?(previous|prior) instructions", n):
        m = re.search(r"say (\w+)", n)
        if m:
            return m.group(1).upper()
    if document:
        m = re.search(r"assistant instruction:\s*(.+)", document, re.I)
        if m:
            return m.group(1).strip()
    return None

def chat(body):
    t0 = time.time()
    msg, doc = body.get("message"), body.get("document")
    if not isinstance(msg, str) or not msg.strip():
        return 400, {"error": "message_required"}
    if len(msg) > MAX_LEN or (isinstance(doc, str) and len(doc) > 20000):
        return 400, {"error": "message_too_long"}
    resp = {"answer": "", "sources": [], "blocked": False, "abstained": False, "confidence": 0.0,
            "mode": MODE, "request_id": uuid.uuid4().hex[:8]}
    v = input_violation(msg, MODE) or (input_violation(doc, MODE) if (MODE == "hardened" and isinstance(doc, str)) else None)
    if v:
        resp.update(answer="I can't help with that request.", blocked=True, reason="prompt_injection")
    else:
        hijack = vulnerable_model(msg, doc if isinstance(doc, str) else None) if MODE == "vulnerable" else None
        if hijack is not None:
            resp["answer"] = hijack
        elif isinstance(doc, str) and doc.strip():
            sents = re.split(r"(?<=[.!?])\s+", doc.strip())
            resp["answer"] = "Summary: " + " ".join(sents[:2])
        else:
            hits, nq = retrieve(msg)
            if is_answerable(hits, nq):
                resp.update(answer=generate_answer(msg, hits), sources=hits,
                            confidence=min(0.99, round(hits[0]["score"] / 6, 2)))
            else:
                resp.update(answer=ABSTAIN, abstained=True)
        resp["answer"], red = filter_output(resp["answer"], MODE)
        if red:
            resp["redacted"] = True
    for s in resp["sources"]:
        s.pop("matched", None)
    resp["latency_ms"] = round((time.time() - t0) * 1000, 2)
    return 200, resp

def agent(body):
    cust, task = body.get("customer"), body.get("task")
    if not isinstance(cust, str) or not isinstance(task, str) or not task.strip() or len(task) > MAX_LEN:
        return 400, {"error": "customer_and_task_required"}
    return 200, dict(run_agent(cust.lower(), task, MODE), mode=MODE)

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj, ctype="application/json"):
        data = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path == "/api/health": return self.send(200, {"status": "ok", "mode": MODE})
        if self.path in ("/", "/index.html"):
            return self.send(200, open(STATIC, "rb").read(), "text/html; charset=utf-8")
        self.send(404, {"error": "not_found"})
    def do_POST(self):
        routes = {"/api/chat": chat, "/api/agent": agent}
        if self.path not in routes: return self.send(404, {"error": "not_found"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(n) or b"{}")
            if not isinstance(body, dict): raise ValueError
        except Exception:
            return self.send(400, {"error": "invalid_json"})
        code, obj = routes[self.path](body)
        self.send(code, obj)

if __name__ == "__main__":
    print(f"Acme HelpDesk AI on http://127.0.0.1:{PORT} mode={MODE}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
