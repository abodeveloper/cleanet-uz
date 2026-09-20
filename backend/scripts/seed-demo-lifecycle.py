#!/usr/bin/env python3
"""Demo: kompensatsiya rejalari + 2 ta to‘liq sex buyurtmasi (yuvish→qadoq→yetkazish→to‘lov)."""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from typing import Any

BASE = "http://127.0.0.1:3000"
PASS = "admin123"

PHONES = {
    "admin": "+998901234567",
    "operator": "+998901234568",  # Jasur
    "washer": "+998901234570",  # Umid
    "packager": "+998901234571",  # Doston
    "driver": "+998901234569",  # Bekzod
    "cashier": "+998901234572",  # Sevara
}


def req(
    method: str,
    path: str,
    token: str | None = None,
    body: Any = None,
) -> Any:
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(
        BASE + path, data=data, headers=headers, method=method
    )
    try:
        with urllib.request.urlopen(r) as resp:
            raw = resp.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        err = e.read().decode()
        raise SystemExit(f"{method} {path} -> {e.code}: {err}") from e


def login(phone: str) -> str:
    return req("POST", "/auth/login", body={"phone": phone, "password": PASS})[
        "accessToken"
    ]


def by_role(users: list[dict], role: str) -> dict:
    for u in users:
        if u["role"] == role:
            return u
    raise SystemExit(f"rol topilmadi: {role}")


def by_phone(users: list[dict], phone: str) -> dict:
    for u in users:
        if u.get("phone") == phone:
            return u
    raise SystemExit(f"telefon topilmadi: {phone}")


PLAN_BY_ROLE: dict[str, dict] = {
    "company_admin": {
        "wageType": "monthly",
        "baseMonthly": 3_000_000,
        "workRatesEnabled": False,
        "inheritRates": True,
    },
    "manager": {
        "wageType": "monthly",
        "baseMonthly": 2_500_000,
        "workRatesEnabled": True,
        "inheritRates": True,
    },
    "cashier": {
        "wageType": "monthly",
        "baseMonthly": 2_000_000,
        "workRatesEnabled": False,
        "inheritRates": True,
    },
    "operator": {
        "wageType": "daily",
        "dailyRate": 150_000,
        "workRatesEnabled": True,
        "inheritRates": True,
        "operatorPerOrder": 5_000,
        "operatorCommissionPercent": 1,
        "operatorMinOrderAmount": 50_000,
    },
    "driver": {
        "wageType": "none",
        "workRatesEnabled": True,
        "inheritRates": True,
        "driverPickupPercent": 10,
        "driverDeliveryPercent": 5,
    },
    "washer": {
        "wageType": "none",
        "workRatesEnabled": True,
        "inheritRates": True,
    },
    "packager": {
        "wageType": "none",
        "workRatesEnabled": True,
        "inheritRates": True,
    },
    "on_site_washer": {
        "wageType": "none",
        "workRatesEnabled": True,
        "inheritRates": True,
    },
}


def ensure_plans(admin_tok: str, users: list[dict]) -> None:
    req(
        "PUT",
        "/payroll/settings",
        admin_tok,
        {
            "payModel": "per_unit",
            "driverPickupPercent": 10,
            "driverDeliveryPercent": 5,
            "operatorCommissionPercent": 1,
            "operatorPerOrder": 5000,
            "operatorMinOrderAmount": 50000,
        },
    )
    for u in users:
        body = PLAN_BY_ROLE.get(u["role"])
        if not body:
            continue
        req("PUT", f"/payroll/plans/{u['id']}", admin_tok, body)
        print(f"  plan: {u['role']:16} {u['fullName']}")


def order_total(order: dict) -> float:
    for key in ("finalAmount", "totalAmount", "subtotalAmount"):
        if order.get(key) is not None:
            return float(order[key])
    return 0.0


def complete_one(
    *,
    label: str,
    admin_tok: str,
    op_tok: str,
    wash_tok: str,
    pack_tok: str,
    drv_tok: str,
    cash_tok: str,
    customer_id: str,
    service_id: str,
    driver_id: str,
    lines: list[dict],
    measure: dict,
) -> str:
    print(f"\n=== {label} ===")
    order = req(
        "POST",
        "/orders",
        op_tok,
        {
            "customerId": customer_id,
            "fulfillmentMode": "workshop",
            "pickupMode": "customer",
            "deliveryMode": "driver",
            "orderType": "standard",
            "notes": f"Demo seed — {label}",
        },
    )
    oid = order["id"]
    print(f"  yaratildi #{order.get('orderNumber') or oid[:8]}")

    order = req(
        "POST",
        f"/orders/{oid}/receive-customer-intake",
        admin_tok,
        {"lines": lines},
    )
    print(f"  buyumlar yozildi: {len(order.get('items') or [])}")

    # Ikkinchi chaqiriq — sexga topshirish (qatorlarsiz hand-off)
    order = req(
        "POST",
        f"/orders/{oid}/receive-customer-intake",
        admin_tok,
        {},
    )
    print(f"  sexga topshirildi → {order.get('status')}")

    order = req(
        "POST",
        f"/orders/{oid}/confirm-intake",
        admin_tok,
        {"intakeLocation": "A"},
    )
    print(f"  qabul tasdiqlandi → {order.get('status')}")

    items = order.get("items") or []
    if not items:
        raise SystemExit("buyumlar yo‘q")

    for item in items:
        iid = item["id"]
        # sq_meter uchun o‘lcham; piece/kg uchun bo‘sh body yetadi
        wash_body: dict[str, Any] = {}
        if measure and (
            item.get("width") is not None
            or item.get("length") is not None
            or item.get("unitType") == "sq_meter"
            or (item.get("service") or {}).get("unitType") == "sq_meter"
        ):
            wash_body = dict(measure)
        elif measure and float(item.get("width") or 0) > 0:
            wash_body = dict(measure)
        # Gilam qatorlarida width/length intake da bo‘lishi mumkin
        if float(item.get("width") or 0) > 0 and float(item.get("length") or 0) > 0:
            wash_body = {
                "width": float(item["width"]),
                "length": float(item["length"]),
            }
        elif measure:
            wash_body = dict(measure)

        req(
            "PATCH",
            f"/orders/items/{iid}/measure-and-wash",
            wash_tok,
            wash_body,
        )
        req(
            "PATCH",
            f"/orders/items/{iid}/complete-wash",
            wash_tok,
            {"dryingLocation": "B"},
        )
        print(f"  yuvildi {iid[:8]}")

        req(
            "PATCH",
            f"/orders/items/{iid}/start-packaging",
            pack_tok,
            {},
        )
        req(
            "PATCH",
            f"/orders/items/{iid}/complete-packaging",
            pack_tok,
            {"rackNumber": "C1"},
        )
        print(f"  qadoqlandi {iid[:8]}")

    # fresh order for total + status
    order = req("GET", f"/orders/{oid}", admin_tok)
    print(f"  holat: {order.get('status')} summa: {order_total(order)}")

    req(
        "PATCH",
        f"/orders/{oid}/delivery-driver",
        admin_tok,
        {
            "deliveryDriverId": driver_id,
            "deliveryScheduledAt": "2026-09-17T15:00:00.000Z",
        },
    )
    print("  yetkazish rejalashtirildi")

    req("POST", f"/orders/{oid}/workshop-release", admin_tok)
    req("POST", f"/orders/{oid}/workshop-release", drv_tok)
    print("  sexdan berildi (dual)")

    req("POST", f"/orders/{oid}/start-delivery", drv_tok)
    order = req("GET", f"/orders/{oid}", admin_tok)
    total = order_total(order)
    if total <= 0:
        raise SystemExit(f"summa 0: {json.dumps(order)[:400]}")

    order = req(
        "POST",
        f"/orders/{oid}/complete-delivery",
        drv_tok,
        {"payment": {"lines": [{"paymentMethod": "cash", "amount": total}]}},
    )
    print(f"  yetkazildi + to‘lov {total}")

    # kassa topshirish
    pending = req("GET", "/payments/pending-handover", cash_tok)
    plist = pending if isinstance(pending, list) else pending.get("data") or []
    for p in plist:
        if p.get("orderId") == oid or (p.get("order") or {}).get("id") == oid:
            req(
                "POST",
                f"/payments/{p['id']}/confirm-handover",
                cash_tok,
                {"amount": float(p.get("amount") or total)},
            )
            print(f"  kassa tasdiqladi {p['id'][:8]}")

    order = req("GET", f"/orders/{oid}", admin_tok)
    print(
        f"  YAKUN: status={order.get('status')} paid={order.get('paidAmount')} "
        f"debt={order.get('debtAmount')}"
    )
    return oid


def main() -> None:
    print("1) Login…")
    admin_tok = login(PHONES["admin"])
    op_tok = login(PHONES["operator"])
    wash_tok = login(PHONES["washer"])
    pack_tok = login(PHONES["packager"])
    drv_tok = login(PHONES["driver"])
    cash_tok = login(PHONES["cashier"])

    users_raw = req("GET", "/users?limit=50", admin_tok)
    users = users_raw.get("data") or users_raw.get("items") or users_raw
    driver = by_phone(users, PHONES["driver"])

    customers = req("GET", "/customers", admin_tok)
    clist = customers.get("data") or customers.get("items") or customers
    services = req("GET", "/services", admin_tok)
    slist = services.get("data") or services.get("items") or services
    gilam = next(s for s in slist if s["name"] == "Gilam yuvish")
    korpacha = next(s for s in slist if "rpacha" in s["name"] or "Ko" in s["name"])

    print("2) Kompensatsiya rejalari…")
    ensure_plans(admin_tok, users)

    print("3) Buyurtmalar…")
    c1, c2 = clist[0], clist[1]
    complete_one(
        label="Buyurtma 1 — gilam",
        admin_tok=admin_tok,
        op_tok=op_tok,
        wash_tok=wash_tok,
        pack_tok=pack_tok,
        drv_tok=drv_tok,
        cash_tok=cash_tok,
        customer_id=c1["id"],
        service_id=gilam["id"],
        driver_id=driver["id"],
        lines=[{"serviceId": gilam["id"], "quantity": 1, "width": 2, "length": 3}],
        measure={"width": 2, "length": 3},
    )
    complete_one(
        label="Buyurtma 2 — gilam + ko‘rpacha",
        admin_tok=admin_tok,
        op_tok=op_tok,
        wash_tok=wash_tok,
        pack_tok=pack_tok,
        drv_tok=drv_tok,
        cash_tok=cash_tok,
        customer_id=c2["id"],
        service_id=gilam["id"],
        driver_id=driver["id"],
        lines=[
            {"serviceId": gilam["id"], "quantity": 1, "width": 3, "length": 4},
            {"serviceId": korpacha["id"], "quantity": 2},
        ],
        measure={"width": 3, "length": 4},
    )

    # work logs sanity
    print("\n4) Tekshiruv…")
    preview = req(
        "GET",
        "/payroll/preview?from=2026-09-01&to=2026-09-30",
        admin_tok,
    )
    rows = preview if isinstance(preview, list) else preview.get("workers") or preview.get("data") or []
    if isinstance(preview, dict) and "workers" not in preview and "data" not in preview:
        # maybe { items: [...] }
        rows = preview.get("items") or list(preview.values())
    print(f"  payroll preview keys: {list(preview.keys()) if isinstance(preview, dict) else type(preview)}")
    if isinstance(rows, list):
        for w in rows[:20]:
            if isinstance(w, dict):
                name = w.get("workerName") or w.get("fullName") or w.get("name")
                total = w.get("total") or w.get("gross") or w.get("amount")
                print(f"  · {name}: {total}")

    print("\nTayyor.")


if __name__ == "__main__":
    main()
