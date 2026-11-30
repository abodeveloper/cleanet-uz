# Vehicles — index

Applies to: `backend/src/modules/driver-tracking/vehicle-*.ts`, `backend/src/entities/vehicle*.ts`, `frontend/src/components/vehicles/**`, `frontend/src/pages/vehicles/**`, `deploy/traccar.xml`
Guard specs: none
Last verified: 2026-11-30

A vehicle is company property with an OPTIONAL GPS tracker (Traccar), a time log of who drove it, rules
and zones, and a monthly report. A driver's phone tracking and the dispatcher map are in
[../logistics/README.md](../logistics/README.md). Rationale and rejected variants:
[ADR 0004](../../decisions/0004-logistics-vehicles.md). Terms: [../glossary.md](../glossary.md).

| File | When to read |
|---|---|
| [tracker-and-engine.md](tracker-and-engine.md) | Tracker → Traccar → Cleanet pipeline, trackerless vehicles, archive, events, one position source, remote engine block. |
| [assignment-handover.md](assignment-handover.md) | Who drives a vehicle: self-take, requests, owner replacement, `keeps_overnight`, «Ishdan ketdim». |
| [rules-zones-report.md](rules-zones-report.md) | `VEHICLE_MANAGE`, vehicle notifications, overspeed / after-hours / return-to-base rules, zones, monthly report. |
| [ui-detail-map.md](ui-detail-map.md) | Vehicle list and detail page, map drawing and replay, vehicle texts, plate, place names. |
