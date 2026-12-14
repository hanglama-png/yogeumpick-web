import gzip, json, re, ssl, urllib.request
from datetime import datetime, timezone
from pathlib import Path

def to_int_or_none(val):
    if val is None or isinstance(val, bool): return None
    if isinstance(val, (int, float)): return int(round(val))
    if isinstance(val, str):
        d = re.sub(r"[^0-9]", "", val)
        return int(d) if d else None
    return None

def to_float_or_none(val):
    if val is None or isinstance(val, bool): return None
    if isinstance(val, (int, float)): return float(val)
    if isinstance(val, str):
        m = re.search(r"[0-9]+(?:\.[0-9]+)?", val)
        return float(m.group(0)) if m else None
    return None

def fmt_num(val):
    f = float(val)
    return str(int(f)) if f.is_integer() else f"{f:.1f}"

def extract_records(raw):
    if isinstance(raw, list): return raw
    if isinstance(raw, dict):
        for k in ("plans", "items", "data", "checks", "results", "records", "list"):
            v = raw.get(k)
            if isinstance(v, list): return v
            if isinstance(v, dict): return [{"_key": key, **item} for key, item in v.items() if isinstance(item, dict)]
        return [{"_key": key, **v} for key, v in raw.items() if isinstance(v, dict)]
    return []

def main():
    ctx = ssl.create_default_context()
    headers = {"User-Agent": "Mozilla/5.0 (compatible; mvnopick-sync/1.0)", "Accept-Encoding": "gzip"}
    def get_json(url):
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=30, context=ctx) as r:
            raw = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
            return json.loads(raw.decode("utf-8"))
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
            monthly = to_int_or_none(p.get("monthly_display_fee_won") if p.get("monthly_display_fee_won") is not None else (p.get("monthly_price") or p.get("price") or p.get("fee")))
            if monthly is None:
                continue
            regular = to_int_or_none(p.get("after_discount_fee_won") if p.get("after_discount_fee_won") is not None else (p.get("regular_price") or p.get("after_price")))
            if regular is None:
                regular = monthly
            pm = to_int_or_none(p.get("discount_months") if p.get("discount_months") is not None else p.get("promo_months")) or 0
            name = str(p.get("name") or p.get("plan_name") or p.get("title") or "알뜰폰 요금제").strip()
            dt = str(p.get("discount_type") or "")
            is_lifetime = bool(p.get("is_lifetime") or "LIFETIME" in dt.upper() or "평생" in dt or "평생" in name or (pm == 0 and regular <= monthly))
            raw_mno = str(p.get("mno") or p.get("network") or "통신망").upper()
            network = "SKT" if "SK" in raw_mno else "KT" if "KT" in raw_mno else "LGU+" if ("LG" in raw_mno or "U+" in raw_mno) else raw_mno
            qos_kbps = to_int_or_none(p.get("qos_kbps")) or 0
            after_speed = (f"{int(qos_kbps/1000) if (qos_kbps/1000).is_integer() else qos_kbps/1000}Mbps" if qos_kbps >= 1000 else f"{qos_kbps}kbps") if qos_kbps > 0 else ""
            data_gb = to_float_or_none(p.get("data_gb")) or 0
            daily_gb = to_float_or_none(p.get("daily_data_gb")) or 0
            if data_gb > 0 and daily_gb > 0: data_summary = f"월 {fmt_num(data_gb)}GB + 매일 {fmt_num(daily_gb)}GB"
            elif daily_gb > 0: data_summary = f"매일 {fmt_num(daily_gb)}GB"
            elif data_gb > 0: data_summary = f"월 {fmt_num(data_gb)}GB"
            else: data_summary = "데이터 상세 확인"
            voice_text = "통화 기본제공" if p.get("voice_unlimited") else (f"통화 {to_int_or_none(p.get('voice_minutes'))}분" if to_int_or_none(p.get("voice_minutes")) else "")
            sms_text = "문자 기본제공" if p.get("sms_unlimited") else (f"문자 {to_int_or_none(p.get('sms_count'))}건" if to_int_or_none(p.get("sms_count")) else "")
            gen = str(p.get("generation") or ("5G" if re.search(r"(?<![0-9])5G(?!B)", name, re.I) else "LTE" if "LTE" in name.upper() else ""))
            out.append({
                "id": str(p.get("id") or p.get("plan_id") or p.get("_key") or name),
                "name": name, "monthly_price": monthly, "regular_price": regular, "promo_months": pm,
                "is_lifetime": is_lifetime, "carrier": str(p.get("brand") or p.get("carrier") or "알뜰폰").strip(),
                "network": network, "generation": gen, "qos_kbps": qos_kbps, "after_speed": after_speed,
                "data_gb": data_gb, "daily_gb": daily_gb, "data_summary": data_summary,
                "voice_text": voice_text, "sms_text": sms_text,
                "observed_date": str(p.get("observed_at_kst") or p.get("observed_at_utc") or "")[:10],
                "url": str(p.get("official_url") or p.get("url") or "#")
            })
    now = datetime.now(timezone.utc).isoformat()
    Path("public/data").mkdir(parents=True, exist_ok=True)
    Path("public/data/plans-live.json").write_text(json.dumps({"updated_at": now, "count": len(out), "plans": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    Path("public/data/sync-status.json").write_text(json.dumps({"updated_at": now, "matched_count": len(out), "status": "ok"}, ensure_ascii=False, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
