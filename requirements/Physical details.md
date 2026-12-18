# Physical details

Optional metadata given when creating a tracking (`/tracking/new`, *Add physical details*).

| Field | Units to choose from | Rule |
|---|---|---|
| Pieces | pcs | optional, whole number ≥ 1 |
| Weight | kg (default), M/T (1 M/T = 1000 kg) | optional, > 0 |
| Volume | CBM | optional, > 0 |
| Length, width, height | cm (default), m; one unit for all three | all three or none, each > 0 |

- With the switch on, **at least one** of pieces, weight, volume or dimensions is required.
- Volume is typed by staff. It is never calculated from length × width × height.
- Tracking pages (staff and customer) show weight and dimensions in the **unit that was entered**.
- Changing the unit in the form does not convert the number already typed.
- Values are sent and stored in kg and cm, next to the unit to show them in (see [api-shape.md](api-shape.md)).
