# Trackings and statuses

Read [conventions.md](conventions.md) first (types, `Time`, errors, pagination).

## Status

```ts
type GoodStatus = {
	statusType: 'good',
	status: GoodStatusName,
	warnings: string[],  // empty array when none, never omitted
}

type BadStatus = {
	statusType: 'bad',
	status: string,  // any nonempty string
}

type StatusCustomer = (GoodStatus | BadStatus) & {
	id: string,
	occurringTime: Time,
	location: string,
}

type Status = StatusCustomer & {
	creatorId: string,
	creationTime: Time,  // when it was entered into the system
}

const GOOD_STATUS_NAMES = [
	'Tracking created', 'Ex-work', 'Customs clearance at POL', 'Arrived at POL',
	'Left POL', 'Arrived at POT', 'Left POT', 'Arrived at POD', 'Left POD',
	'Customs clearance at POD', 'Inland trucking to Place of Delivery',
	'Arrived at Place of Delivery', 'Finished',
] as const

type GoodStatusName = typeof GOOD_STATUS_NAMES[number]
```

- Clients must `switch`/`match` on `statusType`.
- Every tracking has at least the status `Tracking created`, added when it is created.
- Occurring time is always in the past.
- A tracking's **last status** has the greatest occurring time; ties are broken by the greatest creation time.
- Status order is not enforced. Any good status may be added at any time, including after *Finished* or a bad
  status. A backfilled status takes its place in the timeline by `occurringTime`, which may even be before the
  tracking's creation time.
- Statuses cannot be edited or deleted.

## Tracking

```ts
type TrackingBase = {
	trackingNumber: string,
	cont?: string,  // container
	seal?: string,
	pol: string,
	pod: string,
	physicalDetails?: {
		// At least one is present. Values are in kg and cm; `unit` is the unit to show them in.
		pcsCount?: number,
		weight?: { kg: number, unit: 'kg' | 'mt' },  // 'mt' = metric ton, shown as M/T
		volumeCbm?: number,
		dimensions?: {
			lengthCm: number,
			widthCm: number,
			heightCm: number,
			unit: 'cm' | 'm',
		},
	},
}

type Tracking = TrackingBase & {
	creatorId: string,
	creationTime: Time,
	lastStatus: Status,
	customerId?: string,
}
```

- `trackingNumber` is the key; trackings have no separate id.
- Only POL and POD are required. Container, seal and physical details are each optional, and all may be absent.
- Trackings cannot be edited or deleted after creation.

### Tracking number

The server generates it at random: `BLJ-XXXX-XXXX`, 8 symbols from a 32-symbol alphabet without 0/O/1/I (40
bits). Numbers are the only key to the **public** customer endpoint, so they must not be sequential or guessable.
A collision is retried, up to 5 attempts, before a 500. Mock data such as `BLJ-2026-0001` does not follow this format.

### Physical details

| Field | Units to choose from | Rule |
|---|---|---|
| Pieces | pcs | optional, whole number ≥ 1 |
| Weight | kg (default), M/T (1 M/T = 1000 kg) | optional, > 0 |
| Volume | CBM | optional, > 0 |
| Length, width, height | cm (default), m; one unit for all three | all three or none, each > 0 |

- If physical details are given, **at least one** of pieces, weight, volume or dimensions is required.
- Volume is typed by staff. It is never calculated from length × width × height.
- Values are sent and stored in kg and cm, next to the unit to show them in. Tracking pages (staff and customer)
  show weight and dimensions in the **unit that was entered**.

## Port labels

Front-end only, in both the customer site and the admin panel. Abbreviations are shown expanded:

| Abbreviation | Shown as |
|---|---|
| POL | Port of Loading (POL) |
| POT | Port of Transit (POT) |
| POD | Port of Discharge (POD) |

- Applies to every good status, both when viewing and when choosing one,
  e.g. `Arrived at POL` → "Arrived at Port of Loading (POL)".
- Applies to all other port labels: table headers, filters, detail rows, forms.
- Bad statuses are free text and are shown exactly as typed.
- Display only: the API and the database keep the short names in `GOOD_STATUS_NAMES`.

## `GET /api/tracking/:trackingNumber`

Public, used by the customer site.

```ts
type TrackingResponse = {
	details: TrackingBase,
	statuses: StatusCustomer[],  // oldest first: occurringTime ASC, ties by creationTime ASC
}
```

The last status is the last entry of `statuses`. Entries carry no `creationTime`, so clients rely on this order for ties. An unknown number returns 404 with the message
"No shipment found for this tracking code".

## `GET /api/admin/tracking`

Any logged-in role. Every role sees all trackings. [Pagination](conventions.md#pagination) applies.

### Filters

| Parameter | Default | Matches trackings where |
|---|---|---|
| `trackingNumber` | `""` | the tracking number **contains** the value |
| `pol`, `pod` | `""` | the port **starts with** the value |
| `creationTimeMin` | `1970-01-01T00:00:00.000Z` | `creationTime >=` the value |
| `creationTimeMax` | current server time | `creationTime <=` the value |
| `lastStatusOccurringTimeMin` | `1970-01-01T00:00:00.000Z` | `lastStatus.occurringTime >=` the value |
| `lastStatusOccurringTimeMax` | current server time | `lastStatus.occurringTime <=` the value |

### Sorting

- `sortBy`: `trackingNumber`, `pol`, `pod`, `lastStatusOccurringTime` (default) or `creationTime`. It defines the
  `desc` ordering as the key list `sortBy DESC`, `lastStatusOccurringTime DESC`, `lastStatus.creationTime DESC`
  (not selectable via `sortBy`), `creationTime DESC`, `trackingNumber ASC`. Keys repeating an earlier key are skipped.
- `sortDirection`: `asc` or `desc`. The default is `asc` for `pol`, `pod` and `trackingNumber`, and `desc` for the
  rest. `asc` is the exact reverse of `desc`: every key flips direction, including tiebreakers.

### Response

```ts
type TrackingListResponse = {
	trackings: Tracking[],
	page: number,
	pageCount: number,
	pageSize: number,
}
```

Besides the pagination rules, these return 400:

- `{anything}Min > {anything}Max`.
- A time greater than current server time + `acceptedBuffer`.
- A value outside the parameter's possible values, or of the wrong type.

## `POST /api/admin/tracking`

Any logged-in role. Creates a tracking and its first status in one transaction.

```ts
type TrackingCreate = Omit<TrackingBase, 'trackingNumber'>
```

- `pol`, `pod`: trimmed, nonempty, at most 200 characters.
- `cont`, `seal`: free text, trimmed, at most 100 characters. Blank means absent. There is no ISO 6346 check.
- `physicalDetails`: the rules [above](#physical-details). Numbers are at most 1e9. `unit` is required with its measure.
- `trackingNumber` and `customerId` are not accepted (400). No customer entity exists yet.

The first status is `Tracking created` (good, no warnings), with `occurringTime = creationTime = now`,
`location = pol`, and the logged-in user as creator.

Returns 200 with an `AdminTrackingResponse`, so the client can show the detail page without another request.

## `GET /api/admin/tracking/:trackingNumber`

Any logged-in role. Returns 404 for an unknown number.

```ts
type AdminTrackingResponse = {
	details: Omit<Tracking, 'lastStatus'>,
	statuses: Status[],  // same order as the customer endpoint; the last entry is the last status
}
```

## `POST /api/admin/tracking/:trackingNumber/status`

Any logged-in role. Returns 200 with the created `Status`, or 404 for an unknown number.

```ts
type StatusCreate = (GoodStatus | BadStatus) & {
	occurringTime: Time,
	location: string,
}
```

- `occurringTime`: no later than now + `acceptedBuffer`. A time inside that buffer is **stored as now**, so it is
  never in the future and the tracking stays inside the list's default `lastStatusOccurringTimeMax`. The
  response shows the stored value.
- `location`: trimmed, nonempty, at most 200 characters.
- Good: `status` is one of `GOOD_STATUS_NAMES`. `warnings` may be missing or `null` in the request (meaning `[]`);
  at most 20, each trimmed, nonempty and at most 500 characters.
- Bad: `status` is trimmed, nonempty, at most 500 characters. Sending `warnings` returns 400.
- The server sets `id`, `creatorId` (the logged-in user) and `creationTime` (now). Sending them returns 400.
