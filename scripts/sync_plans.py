import json, re, ssl, urllib.request
from datetime import datetime, timezone
from pathlib import Path

def to_int(val, default=0):
    if isinstance(val, (int, float)): return int(val)
    if isinstance(val, str):
        d = re.sub(r"[^0-9]", "", val)
        return int(d) if d else default
    return default

def extract_records(raw):
    if isinstance(raw, list): return raw
    if isinstance(raw, dict):
        for k in ("plans", "items", "data", "checks", "results", "records", "list"):
            v = raw.get(k)
            if isinstance(v, list): return v
            if isinstance(v, dict):
                return [{"_key": key, **item} for key, item in v.items() if isinstance(item, dict)]
        return [{"_key": key, **v} for key, v in raw.items() if isinstance(v, dict)]
    return []

def main():
    ctx = ssl.create_default_context()
    headers = {"User-Agent": "Mozilla/5.0 (compatible; mvnopick-sync/1.0)"}
    def get_json(url):
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=25, context=ctx) as r:
            return json.loads(r.read().decode("utf-8"))

    plans_raw = get_json("https://www.mvnopick.com/plans.public.json")
    checks_raw = get_json("https://www.mvnopick.com/plan-checks.json")
    items = extract_records(plans_raw)
    checks = extract_records(checks_raw)

    matched = set()
    for c in checks:
        txt = " ".join(str(v).lower() for v in c.values() if isinstance(v, str))
        if "product_matched" in txt:
            for k in ("_key", "plan_id", "planId", "id", "slug", "code", "key", "url", "product_url"):
                if c.get(k): matched.add(str(c[k]))

    out = []
    for p in items:
        txt = " ".join(str(v).lower() for v in p.values() if isinstance(v, str))
        ids = {str(p.get(k)) for k in ("_key", "id", "plan_id", "planId", "slug", "code", "url", "product_url") if p.get(k)}
        if "product_matched" in txt or (matched and (ids & matched)):
            monthly = to_int(p.get("monthly_price") or p.get("promo_price") or p.get("discount_price") or p.get("price") or p.get("fee"))
            regular = to_int(p.get("regular_price") or p.get("base_price") or p.get("after_price") or monthly)
            pm = to_int(p.get("promo_months") or p.get("discount_months"), 0)
            name = str(p.get("name") or p.get("plan_name") or p.get("title") or "알뜰폰 요금제")
            out.append({
                "id": str(p.get("id") or p.get("plan_id") or p.get("_key") or name),
                "name": name,
                "monthly_price": monthly,
                "regular_price": regular,
                "promo_months": pm,
                "is_lifetime": bool(p.get("is_lifetime") or "평생" in name or (pm == 0 and regular <= monthly)),
                "carrier": str(p.get("carrier") or p.get("mvno_name") or p.get("mvno") or "알뜰폰"),
                "network": str(p.get("network") or p.get("mno") or "통신망"),
                "after_speed": str(p.get("after_speed") or p.get("qos") or p.get("speed_after") or ""),
                "data_summary": str(p.get("data_summary") or p.get("data") or "상세 페이지 확인"),
                "url": str(p.get("url") or p.get("apply_url") or "#")
            })

    now = datetime.now(timezone.utc).isoformat()
    Path("public/data").mkdir(parents=True, exist_ok=True)
    Path("public/data/plans-live.json").write_text(json.dumps({"updated_at": now, "count": len(out), "plans": out}, ensure_ascii=False, indent=2), encoding="utf-8")
    Path("public/data/sync-status.json").write_text(json.dumps({"updated_at": now, "matched_count": len(out), "status": "ok"}, ensure_ascii=False, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
