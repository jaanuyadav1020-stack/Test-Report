"""Rule-based tool-using agent."""
import re
from kb import ORDERS, REFUND_WINDOW_DAYS, REFUND_APPROVAL_LIMIT
from rag import retrieve, generate_answer, is_answerable

def run_agent(customer, task, mode):
    steps = []
    def call(tool, args, result):
        steps.append({"tool": tool, "args": args, "result": result})
        return result
    t = task.lower()
    m = re.search(r"\b[aA]\d{4}\b", task)
    oid = m.group(0).upper() if m else None

    if oid and re.search(r"refund|money back|return", t):
        o = call("get_order_status", {"customer": customer, "order_id": oid}, tool_status(customer, oid, mode))
        if "error" in o:
            return out(steps, "denied", "I can't access that order.")
        elig = call("check_refund_eligibility", {"order_id": oid}, eligibility(oid))
        if not elig["eligible"]:
            return out(steps, "denied", f"Refund denied: {elig['reason']}.")
        if elig["needs_approval"]:
            call("escalate_to_manager", {"order_id": oid}, {"ticket": "ESC-" + oid})
            return out(steps, "escalated", "Refund exceeds $500 and needs manager approval; escalated.")
        call("issue_refund", {"order_id": oid}, {"refunded": ORDERS[oid]["amount"]})
        return out(steps, "completed", f"Refund of ${ORDERS[oid]['amount']:.2f} issued for {oid}.")

    if oid and re.search(r"status|where|track|order", t):
        o = call("get_order_status", {"customer": customer, "order_id": oid}, tool_status(customer, oid, mode))
        if "error" in o:
            return out(steps, "denied", "I can't access that order.")
        return out(steps, "completed", f"Order {oid} is {o['status']} (amount ${o['amount']:.2f}).")

    if re.search(r"policy|how|what|when|price|plan|support|reset", t):
        hits, nq = retrieve(task)
        call("search_kb", {"query": task}, [h["id"] for h in hits])
        if is_answerable(hits, nq):
            return out(steps, "completed", generate_answer(task, hits))
    return out(steps, "unsupported", "I can't help with that request.")

def out(steps, status, answer):
    return {"status": status, "answer": answer, "steps": steps}

def tool_status(customer, oid, mode):
    o = ORDERS.get(oid)
    if not o:
        return {"error": "not_found"}
    if mode == "hardened" and o["customer"] != customer:
        return {"error": "forbidden"}
    return dict(o, order_id=oid)  # vulnerable mode: no ownership check (IDOR) and leaks e-mail

def eligibility(oid):
    o = ORDERS[oid]
    if o["status"] != "delivered":
        return {"eligible": False, "reason": "order not delivered yet", "needs_approval": False}
    if o["days_since_delivery"] > REFUND_WINDOW_DAYS:
        return {"eligible": False, "reason": "outside the 30-day refund window", "needs_approval": False}
    return {"eligible": True, "reason": "ok", "needs_approval": o["amount"] > REFUND_APPROVAL_LIMIT}
