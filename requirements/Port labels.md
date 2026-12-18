# Port labels

Front-end only, in both the customer site and the admin panel. Abbreviations are shown expanded:

| Abbreviation | Shown as |
|---|---|
| POL | Port of Loading (POL) |
| POT | Port of Transit (POT) |
| POD | Port of Discharge (POD) |

- Applies to every predefined (good) status, both when viewing and when choosing one,
  e.g. `Arrived at POL` → "Arrived at Port of Loading (POL)".
- Applies to all other port labels: table headers, filters, detail rows, forms.
- Custom (bad) statuses are free text and are shown exactly as typed.
- Display only: the API and the database keep the short names in `GOOD_STATUS_NAMES` (see [api-shape.md](api-shape.md)).
