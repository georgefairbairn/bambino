#!/usr/bin/env python3
"""Bambino monthly P&L, in CAD.

Money in comes from RevenueCat (gross and Apple-net proceeds). Ad spend comes
from the Meta Marketing API. Every other cost comes from a recurring-cost
register (CSV) that the Finance department keeps outside this public repo.

Usage:
  python3 scripts/finance-pnl.py --costs costs.csv [--ledger ledger.csv] [--since 2026-01]

Env: REVENUECAT_API_KEY, META_ADS_TOKEN.
No figures live in this repo: the repo is public, so the ledger and cost
register are written to the project's private files, never committed.

Cost register columns:
  vendor,item,amount_cad,period,start,end,status,note
  period: monthly | yearly | one-off   (yearly is spread evenly, 1/12 a month)
  start/end: YYYY-MM (end blank = ongoing)
  status: confirmed | estimate
"""
import argparse
import csv
import datetime as dt
import json
import os
import sys
import urllib.parse
import urllib.request

RC_PROJECT = "proje0f94e36"
META_ACT = "act_1834736517542998"


def get_json(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def month_key(ts):
    return dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m")


def months_between(a, b):
    y, m = map(int, a.split("-"))
    out = []
    while f"{y:04d}-{m:02d}" <= b:
        out.append(f"{y:04d}-{m:02d}")
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return out


def revenuecat(since, today):
    key = os.environ["REVENUECAT_API_KEY"]
    base = f"https://api.revenuecat.com/v2/projects/{RC_PROJECT}/charts/revenue"
    out = {}
    for label, sel in (("gross", None), ("proceeds", {"revenue_type": "proceeds"})):
        q = {
            "currency": "CAD",
            "resolution": "month",
            "start_date": f"{since}-01",
            "end_date": today.isoformat(),
        }
        if sel:
            q["selectors"] = json.dumps(sel)
        d = get_json(f"{base}?{urllib.parse.urlencode(q)}", {"Authorization": f"Bearer {key}"})
        for v in d["values"]:
            m = month_key(v["cohort"])
            row = out.setdefault(m, {"gross": 0.0, "proceeds": 0.0, "purchases": 0})
            if v["measure"] == 0:
                row[label] = round(v["value"], 2)
            elif label == "gross":
                row["purchases"] = int(v["value"])
    return out


def meta_spend(since, today):
    tok = os.environ["META_ADS_TOKEN"]
    q = {
        "fields": "spend",
        "time_increment": "monthly",
        "time_range": json.dumps({"since": f"{since}-01", "until": today.isoformat()}),
        "access_token": tok,
    }
    d = get_json(f"https://graph.facebook.com/v21.0/{META_ACT}/insights?{urllib.parse.urlencode(q)}")
    out = {}
    for r in d.get("data", []):
        m = r["date_start"][:7]
        out[m] = round(out.get(m, 0.0) + float(r["spend"]), 2)
    return out


def fixed_costs(path, months):
    """Return {month: [(vendor, item, amount, status)]} from the register."""
    out = {m: [] for m in months}
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            amt = float(r["amount_cad"] or 0)
            start, end = r["start"], r["end"] or "9999-12"
            for m in months:
                if not (start <= m <= end):
                    continue
                if r["period"] == "monthly":
                    a = amt
                elif r["period"] == "yearly":
                    a = amt / 12
                elif r["period"] == "one-off":
                    a = amt if m == start else 0
                else:
                    sys.exit(f"bad period {r['period']!r} for {r['vendor']}")
                if a:
                    out[m].append((r["vendor"], r["item"], round(a, 2), r["status"]))
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--costs", required=True)
    p.add_argument("--ledger", help="write the monthly ledger CSV here")
    p.add_argument("--since", default="2026-01")
    a = p.parse_args()

    today = dt.date.today()
    months = months_between(a.since, today.strftime("%Y-%m"))
    rev = revenuecat(a.since, today)
    ads = meta_spend(a.since, today)
    fixed = fixed_costs(a.costs, months)

    rows = []
    for m in months:
        r = rev.get(m, {"gross": 0.0, "proceeds": 0.0, "purchases": 0})
        fx = fixed[m]
        fixed_total = round(sum(x[2] for x in fx), 2)
        est = round(sum(x[2] for x in fx if x[3] != "confirmed"), 2)
        ad = ads.get(m, 0.0)
        net = round(r["proceeds"] - ad - fixed_total, 2)
        rows.append({
            "month": m,
            "purchases": r["purchases"],
            "gross_cad": r["gross"],
            "apple_fee_cad": round(r["gross"] - r["proceeds"], 2),
            "proceeds_cad": r["proceeds"],
            "meta_ads_cad": ad,
            "fixed_costs_cad": fixed_total,
            "of_which_estimated_cad": est,
            "net_cad": net,
            "fixed_detail": "; ".join(f"{v} {i} {amt:.2f}{'' if s == 'confirmed' else '*'}" for v, i, amt, s in fx),
        })

    if a.ledger:
        with open(a.ledger, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)

    hdr = f"{'month':8} {'buys':>4} {'gross':>8} {'proceeds':>9} {'meta':>8} {'fixed':>8} {'net':>9}"
    print(hdr)
    for r in rows:
        print(f"{r['month']:8} {r['purchases']:>4} {r['gross_cad']:>8.2f} {r['proceeds_cad']:>9.2f} "
              f"{r['meta_ads_cad']:>8.2f} {r['fixed_costs_cad']:>8.2f} {r['net_cad']:>9.2f}")
    tot = {k: round(sum(r[k] for r in rows), 2) for k in ("purchases", "gross_cad", "proceeds_cad", "meta_ads_cad", "fixed_costs_cad", "net_cad")}
    print(f"{'total':8} {tot['purchases']:>4} {tot['gross_cad']:>8.2f} {tot['proceeds_cad']:>9.2f} "
          f"{tot['meta_ads_cad']:>8.2f} {tot['fixed_costs_cad']:>8.2f} {tot['net_cad']:>9.2f}")
    print("(* = estimated cost, not yet confirmed)")


if __name__ == "__main__":
    main()
