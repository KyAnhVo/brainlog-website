# Mock data

There are three mock setups:

| Setup | Source | Data |
|---|---|---|
| Admin client (MSW) | `admin-panel-client/src/mocks/` (`data.ts`, `handlers.ts`) | the dataset below |
| Go server | `server/internal/seed/seed.go` | the same dataset |
| Customer client (MSW) | `customer-facing-client/src/mocks/handlers.ts` | [its own two trackings](#customer-client-mock) |

MSW runs only in `bun run dev`; production builds never include it. `VITE_USE_MOCKS=false` switches a client to the real
server through Vite's `/api` proxy (`localhost:8080`).

## Accounts

| Name | Email | Password | Role | ID | Created (UTC) |
|---|---|---|---|---|---|
| Alice Nguyen | `admin@brainlog.test` | `Admin123!` | admin | `0199a3f0-1c2e-7a41-9b3e-5d2f8c1a0e01` | 2026-01-05T08:00:00.000Z |
| Bình Trần | `staff@brainlog.test` | `Staff123!` | user | `0199a3f0-4d7b-7c12-8f60-2b9e4a7d1c02` | 2026-02-11T02:30:00.000Z |
| Chloé Martin | `ops@brainlog.test` | `Ops12345!` | user | `0199a3f1-0a93-7e55-a1c4-8e3f6b2d9a03` | 2026-03-20T14:15:00.000Z |
| Dũng Phạm | `dung@brainlog.test` | `Dung1234!` | admin | `0199a3f1-77c2-7f08-b2d1-4c5e9f1a6b04` | 2026-06-01T09:45:00.000Z |

A deleted account, `01989e2c-5b10-7d3a-9e77-0f1a2b3c4d99`, still appears as the creator of
`BLJ-2026-0006` and some of its statuses. Looking up its name returns 404, so the UI shows "Unknown account".

Login email matching is case-insensitive; the password must match exactly.

## Triggering specific cases

In the admin panel. Cases marked † work only with the MSW mock.

| Want to see | Do this |
|---|---|
| 401 on login | wrong password |
| Redirect to `/login` | log out, then open `/tracking` (you return to it after logging in) |
| Accounts tab hidden / route blocked | log in as `staff@brainlog.test` |
| Empty result | Search with tracking number `zzz` |
| Accent-insensitive search | POL `da` matches **Đà Nẵng**; POL `ho chi` matches **Hồ Chí Minh** |
| Multiple pages | Rows per page = 10 (24 trackings → 3 pages) |
| 400 from list | edit the URL, e.g. `?page=99&pageSize=20` or `?pageSize=15` |
| Tie on occurring time | `BLJ-good-code`: the last two statuses share `occurringTime`; the one entered later is last |
| Backfilled status | `BLJ-2026-0009`: last status was entered 2 days after it occurred |
| Bad last status | `BLJ-good-code-fail-shipment`, `BLJ-2026-0008`, `BLJ-2026-0013`, `BLX-SAMPLE-0021` |
| Bad status in the middle | `BLJ-2026-0004` (typhoon diversion, then arrived with a warning) |
| Multiple warnings | `BLJ-2026-0011` |
| Unknown creator | `BLJ-2026-0006` |
| 404 detail | open `/tracking/does-not-exist` |
| Create a tracking | *New tracking* on the list → random `BLJ-XXXX-XXXX`, first status at the POL (kept until reload or server restart) |
| 409 on create | create an account with `ops@brainlog.test` |
| 500 on create † | create an account whose email starts with `error500@` |
| 404 on delete | delete `ghost@brainlog.test` |
| Delete yourself | as Alice, delete `admin@brainlog.test` → you are sent to `/login` and that login no longer works until reload (or server restart) |
| 403 on update | edit any account and enter a wrong current password |

## Trackings

❌ is a bad status and ⚠️ a good status with warnings. Physical details and full status histories are in `data.ts`.

| Tracking number | Cont | Seal | POL | POD | Created (UTC) | Creator | Customer | Last status | Last status time (UTC) |
|---|---|---|---|---|---|---|---|---|---|
| `BLJ-good-code` | MSKU1234567 | SL998877 | Hải Phòng, VN | Singapore, SG | 2026-10-15T09:11:00.000Z | Alice Nguyen | customer-1 | Inland trucking to Place of Delivery | 2026-10-24T11:45:00.000Z |
| `BLJ-good-code-fail-shipment` | — | — | Đà Nẵng, VN | Busan, KR | 2026-10-15T09:11:00.000Z | Alice Nguyen | — | ❌ Rejected by customs: prohibited item | 2026-10-22T08:00:00.000Z |
| `BLJ-2026-0001` | TGHU8821340 | HL220031 | Hồ Chí Minh, VN | Los Angeles, US | 2026-09-02T01:05:00.000Z | Bình Trần | customer-2 | Finished | 2026-10-03T00:00:00.000Z |
| `BLJ-2026-0002` | CMAU5530912 | — | Hồ Chí Minh, VN | Rotterdam, NL | 2026-09-14T03:00:00.000Z | Bình Trần | — | Customs clearance at POD | 2026-10-21T11:00:00.000Z |
| `BLJ-2026-0003` | — | — | Đà Nẵng, VN | Tokyo, JP | 2026-10-01T06:30:00.000Z | Chloé Martin | customer-3 | Finished | 2026-10-09T05:30:00.000Z |
| `BLJ-2026-0004` | OOLU7781203 | OO551200 | Shanghai, CN | Hải Phòng, VN | 2026-10-05T10:00:00.000Z | Alice Nguyen | — | ⚠️ Arrived at POD | 2026-10-14T12:00:00.000Z |
| `BLJ-2026-0005` | — | — | Singapore, SG | Hồ Chí Minh, VN | 2026-10-10T02:15:00.000Z | Dũng Phạm | — | ⚠️ Customs clearance at POD | 2026-10-14T02:00:00.000Z |
| `BLJ-2026-0006` | HLXU2209981 | — | Hải Phòng, VN | Hamburg, DE | 2026-08-20T07:00:00.000Z | *(deleted account)* | customer-4 | Finished | 2026-09-27T14:00:00.000Z |
| `BLJ-2026-0007` | — | — | Port Klang, MY | Đà Nẵng, VN | 2026-10-25T04:40:00.000Z | Bình Trần | — | Arrived at POD | 2026-10-31T10:00:00.000Z |
| `BLJ-2026-0008` | EGLV1100293 | EG093311 | Laem Chabang, TH | Hồ Chí Minh, VN | 2026-10-28T08:20:00.000Z | Chloé Martin | — | ❌ Container damaged during loading | 2026-10-30T07:10:00.000Z |
| `BLJ-2026-0009` | — | — | Hồ Chí Minh, VN | Singapore, SG | 2026-11-02T01:00:00.000Z | Alice Nguyen | customer-1 | Customs clearance at POD | 2026-11-08T03:00:00.000Z |
| `BLJ-2026-0010` | MSCU4432019 | — | Busan, KR | Hải Phòng, VN | 2026-11-03T05:00:00.000Z | Dũng Phạm | — | Left POL | 2026-11-05T08:00:00.000Z |
| `BLJ-2026-0011` | — | — | Hải Phòng, VN | Shanghai, CN | 2026-11-05T03:30:00.000Z | Bình Trần | — | ⚠️ Customs clearance at POL | 2026-11-06T02:00:00.000Z |
| `BLJ-2026-0012` | ZIMU3319028 | ZM112233 | Hồ Chí Minh, VN | Los Angeles, US | 2026-11-06T06:00:00.000Z | Alice Nguyen | customer-2 | Left POL | 2026-11-10T17:00:00.000Z |
| `BLJ-2026-0013` | — | — | Tokyo, JP | Đà Nẵng, VN | 2026-11-08T00:30:00.000Z | Chloé Martin | — | ❌ Shipment held: consignee unreachable | 2026-11-11T08:00:00.000Z |
| `BLJ-2026-0014` | — | — | Đà Nẵng, VN | Singapore, SG | 2026-11-10T09:00:00.000Z | Dũng Phạm | — | Arrived at POD | 2026-11-14T07:00:00.000Z |
| `BLJ-2026-0015` | TCLU6650021 | — | Rotterdam, NL | Hồ Chí Minh, VN | 2026-10-12T12:00:00.000Z | Alice Nguyen | — | Inland trucking to Place of Delivery | 2026-11-14T01:00:00.000Z |
| `BLJ-2026-0016` | — | — | Hải Phòng, VN | Busan, KR | 2026-11-12T02:00:00.000Z | Bình Trần | — | Tracking created | 2026-11-12T02:00:00.000Z |
| `BLJ-2026-0017` | SEGU9001234 | SE776655 | Singapore, SG | Hamburg, DE | 2026-11-13T04:00:00.000Z | Chloé Martin | — | Left POL | 2026-11-15T13:00:00.000Z |
| `BLJ-2026-0018` | — | — | Hồ Chí Minh, VN | Laem Chabang, TH | 2026-11-14T08:00:00.000Z | Dũng Phạm | customer-3 | ⚠️ Ex-work | 2026-11-15T02:00:00.000Z |
| `BLJ-2026-0019` | — | — | Shanghai, CN | Hồ Chí Minh, VN | 2026-11-15T03:00:00.000Z | Alice Nguyen | — | Arrived at POL | 2026-11-16T01:00:00.000Z |
| `BLJ-2026-0020` | — | — | Đà Nẵng, VN | Port Klang, MY | 2026-11-16T07:30:00.000Z | Bình Trần | — | Tracking created | 2026-11-16T07:30:00.000Z |
| `BLX-SAMPLE-0021` | — | — | Los Angeles, US | Hải Phòng, VN | 2026-09-20T18:00:00.000Z | Chloé Martin | — | ❌ Lost in transit: investigation opened | 2026-10-12T05:00:00.000Z |
| `BLX-SAMPLE-0022` | — | — | Busan, KR | Singapore, SG | 2026-10-18T01:00:00.000Z | Dũng Phạm | — | Finished | 2026-10-25T09:00:00.000Z |

## Admin client mock

It mocks every `/api/admin` endpoint in [spec/conventions.md](../spec/conventions.md#endpoints), including all
list filters, sorting, and 400 rules. It differs from the real server as follows:

| | MSW mock | Go server |
|---|---|---|
| State | in memory, reset on page reload | in memory, reset on restart; or PostgreSQL |
| Session | `localStorage` key `mock-session-account-id`; never expires | `HttpOnly` cookie and session row; 30 days |
| Passwords | plaintext, acceptable only because it is a mock | Argon2id |
| Changing a password | ends no session (there is one per browser) | ends the account's other sessions |
| Status ids | `status-N`, `status-new-N` | UUIDv7, random per seed run |
| Account ids | UUIDv7-like, not fully RFC 9562-compliant | UUIDv7 |
| Latency | 300 ms added, so loading states are visible | none added (login takes about 50 ms because of Argon2id) |
| `error500@…` on create | returns 500 | not implemented |
| Clock | the browser's | the server's |
| `errorMsg` text | may differ | |

- To force a logout, press *Log out* or clear the `localStorage` key.
- Accent-insensitive matching follows the server's `textnorm.Fold`: Unicode NFD, strip diacritics, then `đ/Đ → d`,
  `ø → o`, `ł → l`, `ß → ss`. Both sort by code point.

## Go server seed

- **In-memory store** (no `DB_ADDR`): seeded by default, and reset on every restart.
- **PostgreSQL** (`DB_ADDR` set): seeded only with `SEED_MOCK_DATA=true`. The data is inserted once; later starts see the
  seed admin account and skip it. Only do this on a disposable or dev database, because the passwords are published above.
- The customer endpoint serves this dataset too, so `BLJ-good-code` shows `Hải Phòng, VN → Singapore, SG`.

```sh
curl -s localhost:8080/api/tracking/BLJ-good-code                          # public
curl -s -c jar -H 'Content-Type: application/json' \
     -d '{"email":"admin@brainlog.test","password":"Admin123!"}' localhost:8080/api/admin/login
curl -s -b jar 'localhost:8080/api/admin/tracking?pol=da&pageSize=10'      # Đà Nẵng matches
```

## Customer client mock

| Tracking number | Response | What it shows |
|---|---|---|
| `BLJ-good-code` | 200 | Full happy path with container, seal and physical details; one warning; two statuses sharing an `occurringTime` |
| `BLJ-good-code-fail-shipment` | 200 | Only POL and POD; a warning, then a **bad** last status |
| anything else | 404 | Error alert |

- These two numbers also exist in the admin dataset, with the same status names and times but different ports and
  locations. Nothing syncs the two mocks.
- *Arrived at POL* and *Customs clearance at POL* come in a different order in each. Both are allowed, because status
  order is not enforced.
