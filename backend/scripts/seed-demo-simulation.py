#!/usr/bin/env python3
"""
Demo simulyatsiya: turli kunlarga turli holatdagi sex buyurtmalari.

Holatlar:
  - completed — yuvildi, qadoqlandi, yetkazildi, to‘lov
  - ready     — qadoqlangan, yetkazish rejalashtirilgan (hali berilmagan)
  - packing   — yuvilgan, qadoqlash kutilyapti
  - washing   — yuvish boshlangan
  - queued    — sexga qabul qilingan, navbatda
  - pending   — mijoz keltirgan, qabul kutilmoqda
"""

from __future__ import annotations

import json
import subprocess
import urllib.error
import urllib.request
from typing import Any

BASE = "http://127.0.0.1:3000"
PASS = "admin123"
COMPANY = "4fcc8e75-9ba0-4ee5-aaf8-1c679913ac91"

PHONES = {
    "admin": "+998901234567",
    "operator": "+998901234568",
    "washer": "+998901234570",
    "washer2": "+998901234582",
    "packager": "+998901234571",
    "driver": "+998901234569",
    "cashier": "+998901234572",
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


def sql(query: str) -> str:
    return subprocess.check_output(
        [
            "docker",
            "exec",
            "-i",
            "cleanet-postgres",
            "psql",
            "-U",
            "postgres",
            "-d",
            "cleanet_erp",
            "-v",
            "ON_ERROR_STOP=1",
            "-c",
            query,
        ],
        text=True,
    )


def at(day: str, hour: int, minute: int = 0) -> str:
    """Toshkent (UTC+5) → UTC timestamp for SQL (hour >= 5)."""
    utc_h = hour - 5
    if utc_h < 0:
        raise ValueError("hour must be >= 5")
    return f"{day} {utc_h:02d}:{minute:02d}:00+00"


def order_total(order: dict) -> float:
    for key in ("finalAmount", "totalAmount", "subtotalAmount"):
        if order.get(key) is not None:
            return float(order[key])
    return 0.0


def create_base(
    *,
    op_tok: str,
    admin_tok: str,
    customer_id: str,
    lines: list[dict],
    note: str,
) -> dict:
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
            "notes": note,
        },
    )
    oid = order["id"]
    req(
        "POST",
        f"/orders/{oid}/receive-customer-intake",
        admin_tok,
        {"lines": lines},
    )
    return req(
        "POST",
        f"/orders/{oid}/receive-customer-intake",
        admin_tok,
        {},
    )


def confirm_intake(admin_tok: str, oid: str) -> dict:
    return req(
        "POST",
        f"/orders/{oid}/confirm-intake",
        admin_tok,
        {"intakeLocation": "A"},
    )


def wash_body(item: dict, measure: dict | None) -> dict[str, Any]:
    if float(item.get("width") or 0) > 0 and float(item.get("length") or 0) > 0:
        return {
            "width": float(item["width"]),
            "length": float(item["length"]),
        }
    return dict(measure) if measure else {}


def wash_all(wash_tok: str, items: list[dict], measure: dict | None) -> None:
    for item in items:
        iid = item["id"]
        req(
            "PATCH",
            f"/orders/items/{iid}/measure-and-wash",
            wash_tok,
            wash_body(item, measure),
        )
        req(
            "PATCH",
            f"/orders/items/{iid}/complete-wash",
            wash_tok,
            {"dryingLocation": "B"},
        )


def start_wash_only(
    wash_tok: str, items: list[dict], measure: dict | None
) -> None:
    for item in items:
        req(
            "PATCH",
            f"/orders/items/{item['id']}/measure-and-wash",
            wash_tok,
            wash_body(item, measure),
        )


def pack_all(pack_tok: str, items: list[dict]) -> None:
    for item in items:
        iid = item["id"]
        req("PATCH", f"/orders/items/{iid}/start-packaging", pack_tok, {})
        req(
            "PATCH",
            f"/orders/items/{iid}/complete-packaging",
            pack_tok,
            {"rackNumber": "C1"},
        )


def deliver_and_pay(
    *,
    admin_tok: str,
    drv_tok: str,
    cash_tok: str,
    oid: str,
    driver_id: str,
    day: str,
) -> None:
    req(
        "PATCH",
        f"/orders/{oid}/delivery-driver",
        admin_tok,
        {
            "deliveryDriverId": driver_id,
            "deliveryScheduledAt": f"{day}T12:00:00.000Z",
        },
    )
    req("POST", f"/orders/{oid}/workshop-release", admin_tok)
    req("POST", f"/orders/{oid}/workshop-release", drv_tok)
    req("POST", f"/orders/{oid}/start-delivery", drv_tok)
    order = req("GET", f"/orders/{oid}", admin_tok)
    total = order_total(order)
    req(
        "POST",
        f"/orders/{oid}/complete-delivery",
        drv_tok,
        {"payment": {"lines": [{"paymentMethod": "cash", "amount": total}]}},
    )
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


def backdate(oid: str, day: str, stage: str) -> None:
    created = at(day, 10)
    intake = at(day, 11)
    wash_start = at(day, 12)
    wash_done = at(day, 14)
    pack_start = at(day, 15)
    pack_done = at(day, 16)
    delivered = at(day, 17)

    sets = [f"created_at = '{created}'", f"updated_at = '{created}'"]
    if stage != "pending":
        sets.append(f"picked_up_at = '{intake}'")
    if stage in ("ready", "completed"):
        sets.append(f"delivery_scheduled_at = '{pack_done}'")
    if stage == "completed":
        sets += [
            f"delivered_at = '{delivered}'",
            f"workshop_released_at = '{pack_done}'",
            f"workshop_dispatch_staff_at = '{pack_done}'",
            f"workshop_dispatch_driver_at = '{pack_done}'",
            f"completed_at = '{delivered}'",
        ]

    sql(
        f"UPDATE orders SET {', '.join(sets)} "
        f"WHERE id = '{oid}' AND company_id = '{COMPANY}';"
    )

    item_sets: list[str] = []
    if stage in ("washing", "packing", "ready", "completed"):
        item_sets.append(f"washing_started_at = '{wash_start}'")
    if stage in ("packing", "ready", "completed"):
        item_sets.append(f"washed_at = '{wash_done}'")
        item_sets.append("drying_location = 'B'")
    if stage in ("ready", "completed"):
        item_sets += [
            f"packaging_started_at = '{pack_start}'",
            f"packaged_at = '{pack_done}'",
            "rack_number = 'C1'",
        ]
    if item_sets:
        sql(
            f"UPDATE order_items SET {', '.join(item_sets)} "
            f"WHERE order_id = '{oid}' AND company_id = '{COMPANY}';"
        )

    if stage in ("packing", "ready", "completed", "washing"):
        wash_ts = wash_start if stage == "washing" else wash_done
        sql(
            f"""
            UPDATE order_item_work_logs wl
            SET completed_at = CASE
              WHEN wl.role IN ('washer', 'on_site_washer') THEN '{wash_ts}'
              WHEN wl.role = 'packager' THEN '{pack_done}'
              ELSE wl.completed_at
            END,
            created_at = '{wash_start}',
            updated_at = '{wash_done}'
            WHERE wl.order_id = '{oid}' AND wl.company_id = '{COMPANY}';
            """
        )

    if stage == "completed":
        sql(
            f"""
            UPDATE payments SET created_at = '{delivered}', updated_at = '{delivered}',
              confirmed_at = COALESCE(confirmed_at, '{delivered}')
            WHERE order_id = '{oid}' AND company_id = '{COMPANY}';
            """
        )


def main() -> None:
    print("1) Login…")
    admin_tok = login(PHONES["admin"])
    # Admin ko‘p sex amallarini qila oladi — login lim tidan qochamiz
    op_tok = admin_tok
    wash_tok = admin_tok
    wash2_tok = admin_tok
    pack_tok = admin_tok
    drv_tok = login(PHONES["driver"])
    cash_tok = login(PHONES["cashier"])

    users = req("GET", "/users?limit=50", admin_tok)
    ulist = users.get("data") or users.get("items") or users
    driver = next(u for u in ulist if u["phone"] == PHONES["driver"])

    customers = req("GET", "/customers", admin_tok)
    clist = customers.get("data") or customers.get("items") or customers
    services = req("GET", "/services", admin_tok)
    slist = services.get("data") or services.get("items") or services
    gilam = next(s for s in slist if s["name"] == "Gilam yuvish")
    korpacha = next(
        s for s in slist if "rpacha" in s["name"] or "Ko'" in s["name"]
    )

    scenarios: list[dict[str, Any]] = [
        {
            "label": "10-sent — yakunlangan",
            "day": "2026-09-10",
            "stage": "completed",
            "customer": clist[0]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 2,
                    "length": 2.5,
                }
            ],
            "measure": {"width": 2, "length": 2.5},
            "washer": wash_tok,
        },
        {
            "label": "12-sent — yakunlangan (2 buyum)",
            "day": "2026-09-12",
            "stage": "completed",
            "customer": clist[1]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 3,
                    "length": 3,
                },
                {"serviceId": korpacha["id"], "quantity": 1},
            ],
            "measure": {"width": 3, "length": 3},
            "washer": wash2_tok,
        },
        {
            "label": "14-sent — yetkazish kutilmoqda",
            "day": "2026-09-14",
            "stage": "ready",
            "customer": clist[2]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 2,
                    "length": 4,
                }
            ],
            "measure": {"width": 2, "length": 4},
            "washer": wash_tok,
        },
        {
            "label": "15-sent — qadoqlash kutilyapti",
            "day": "2026-09-15",
            "stage": "packing",
            "customer": clist[0]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 2.5,
                    "length": 3.5,
                },
                {"serviceId": korpacha["id"], "quantity": 2},
            ],
            "measure": {"width": 2.5, "length": 3.5},
            "washer": wash_tok,
        },
        {
            "label": "16-sent — hozir yuvilyapti",
            "day": "2026-09-16",
            "stage": "washing",
            "customer": clist[1]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 3,
                    "length": 4,
                }
            ],
            "measure": {"width": 3, "length": 4},
            "washer": wash2_tok,
        },
        {
            "label": "13-sent — navbatda",
            "day": "2026-09-13",
            "stage": "queued",
            "customer": clist[2]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 2,
                    "length": 3,
                }
            ],
            "measure": None,
            "washer": wash_tok,
        },
        {
            "label": "17-sent — qabul kutilmoqda",
            "day": "2026-09-17",
            "stage": "pending",
            "customer": clist[0]["id"],
            "lines": [
                {
                    "serviceId": gilam["id"],
                    "quantity": 1,
                    "width": 2,
                    "length": 2,
                }
            ],
            "measure": None,
            "washer": wash_tok,
        },
    ]

    print("2) Buyurtmalar…")
    created: list[tuple[str, str, str]] = []

    scenarios = scenarios  # barcha stsenariylar
    for sc in scenarios:
        print(f"\n=== {sc['label']} ===")
        order = create_base(
            op_tok=op_tok,
            admin_tok=admin_tok,
            customer_id=sc["customer"],
            lines=sc["lines"],
            note=f"Simulyatsiya: {sc['label']}",
        )
        oid = order["id"]
        stage = sc["stage"]

        if stage == "pending":
            print(f"  #{order.get('orderNumber')} → pending_intake")
            backdate(oid, sc["day"], stage)
            created.append((oid, sc["day"], stage))
            continue

        order = confirm_intake(admin_tok, oid)
        items = order.get("items") or []

        if stage == "queued":
            print(f"  #{order.get('orderNumber')} → queued")
            backdate(oid, sc["day"], stage)
            created.append((oid, sc["day"], stage))
            continue

        if stage == "washing":
            start_wash_only(sc["washer"], items, sc["measure"])
            order = req("GET", f"/orders/{oid}", admin_tok)
            print(f"  #{order.get('orderNumber')} → {order.get('status')}")
            backdate(oid, sc["day"], stage)
            created.append((oid, sc["day"], stage))
            continue

        wash_all(sc["washer"], items, sc["measure"])
        order = req("GET", f"/orders/{oid}", admin_tok)
        items = order.get("items") or []

        if stage == "packing":
            print(f"  #{order.get('orderNumber')} → {order.get('status')}")
            backdate(oid, sc["day"], stage)
            created.append((oid, sc["day"], stage))
            continue

        pack_all(pack_tok, items)
        order = req("GET", f"/orders/{oid}", admin_tok)

        if stage == "ready":
            req(
                "PATCH",
                f"/orders/{oid}/delivery-driver",
                admin_tok,
                {
                    "deliveryDriverId": driver["id"],
                    "deliveryScheduledAt": f"{sc['day']}T12:00:00.000Z",
                },
            )
            order = req("GET", f"/orders/{oid}", admin_tok)
            print(f"  #{order.get('orderNumber')} → {order.get('status')}")
            backdate(oid, sc["day"], stage)
            created.append((oid, sc["day"], stage))
            continue

        deliver_and_pay(
            admin_tok=admin_tok,
            drv_tok=drv_tok,
            cash_tok=cash_tok,
            oid=oid,
            driver_id=driver["id"],
            day=sc["day"],
        )
        order = req("GET", f"/orders/{oid}", admin_tok)
        print(f"  #{order.get('orderNumber')} → {order.get('status')}")
        backdate(oid, sc["day"], stage)
        created.append((oid, sc["day"], stage))

    for oid, day, _stage in created:
        sql(
            f"UPDATE orders SET created_at = '{at(day, 10)}' "
            f"WHERE id = '{oid}' AND company_id = '{COMPANY}';"
        )

    print("\n3) Natija:")
    print(
        sql(
            """
            SELECT order_number, status,
                   (created_at AT TIME ZONE 'Asia/Tashkent')::date AS kun,
                   (SELECT count(*) FROM order_items i WHERE i.order_id = o.id) AS buyum
            FROM orders o
            WHERE company_id = '4fcc8e75-9ba0-4ee5-aaf8-1c679913ac91'
            ORDER BY order_number;
            """
        )
    )
    print(
        sql(
            """
            SELECT (completed_at AT TIME ZONE 'Asia/Tashkent')::date AS kun,
                   role, count(*)
            FROM order_item_work_logs
            WHERE company_id = '4fcc8e75-9ba0-4ee5-aaf8-1c679913ac91'
            GROUP BY 1, 2
            ORDER BY 1, 2;
            """
        )
    )
    print("Tayyor.")


if __name__ == "__main__":
    main()
