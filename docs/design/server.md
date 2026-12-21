# Server design

How to run, configure and test the server is in [server/README.md](../../server/README.md). What the API does is in
[spec/](../spec/conventions.md).

## Storage

- Handlers depend only on `store.Store`. There are two implementations, and both must pass the shared contract suite
  in `storetest`:
  - `pgstore` (PostgreSQL), used when `DB_ADDR` is set. Production uses Neon.
  - `memstore` (in memory), used otherwise, for local dev and tests.
- **The connection string is used exactly as given**; pgx handles `sslmode` and `channel_binding`. It is never
  logged, and parse errors are replaced with a generic message because pgx errors can echo the password.
- **Startup fails fast** if the database is unreachable (15-second ping) or a migration fails.
- **Seeding** is off by default for PostgreSQL. When enabled, it is skipped if the seed admin account already
  exists, so restarts don't fail.
- **Prepared statements behind Neon's pooler:** pgx caches named prepared statements by default, and Neon's PgBouncer
  supports them. If you ever see `prepared statement … does not exist` behind another pooler, use the direct
  (non-`-pooler`) endpoint, or switch pgx to `QueryExecModeCacheDescribe`.

## Schema

Migrations are in `server/internal/store/pgstore/migrations/`.

- Ids are `text` (UUIDv7 strings), so a malformed id in a URL is just "not found" and never a cast error.
- Times are `timestamptz` holding UTC values at millisecond precision.
- Email uniqueness is a unique index on `lower(email)`.
- `sessions.user_id` has `ON DELETE CASCADE`: deleting an account deletes its sessions.
- `creator_id` columns have **no foreign key**, because trackings and statuses must outlive the account that created them.
- `physicalDetails` is stored as nullable columns, with a CHECK that length, width and height are all set or all NULL.
  `weight_unit` and `length_unit` only record the display unit; values stay in kg and cm.
- `warnings` is `text[]`: never NULL for good statuses, always NULL for bad ones (enforced by a CHECK).
- **The last status is denormalised** onto `trackings` (`last_status_id`, occurring and creation time). It is recomputed
  in the same transaction as every status insert, with the tracking row locked (`SELECT … FOR UPDATE`). The list
  endpoint filters and sorts on these columns without a subquery per row.

## Matching and sorting

- **Case- and accent-insensitive matching:** the app stores folded copies (`*_fold` columns, computed with
  `textnorm.Fold`) and folds the query the same way. This avoids relying on database collations, which do not all
  treat `đ` as `d`. *If the fold rules ever change, a migration must recompute the `*_fold` columns.*
- Matching uses `strpos` (contains) and `starts_with` (prefix), so `%` and `_` in user input need no escaping.
- `accounts.name_fold` was added by a later migration. Older rows get `''` and are filled by `backfillNameFold` when the
  store opens. Names are never empty, so `''` always means "not filled yet".
- **Sorting** compares folded strings with `COLLATE "C"` (byte order). That equals memstore's code-point order, so both
  stores return identical pages. A differential test checks this.
- **A list page and its total count** are read in one `REPEATABLE READ` read-only transaction, so they agree. The
  `pageCount < page` rule is checked after counting, because it depends on the result size.

## Passwords

- Argon2id with a 16-byte random salt and a 32-byte key, stored as a PHC string
  (`$argon2id$v=19$m=19456,t=2,p=1$salt$hash`). Verification reads the parameters from the stored string, so they can be
  raised later without breaking existing hashes.
- **Login for an unknown email still runs one Argon2 verification** against a dummy hash, so response time does not
  reveal which emails exist.

## Sessions

- The session id is 128 random bits from `crypto/rand`, sent as 32 hex characters in the cookie `brainlog_session`.
- The cookie is `HttpOnly`, `SameSite=Lax`, `Path=/api/admin`, `Max-Age` 30 days, and `Secure` when `COOKIE_SECURE=true`
  (the default). The path keeps it away from the customer site, static files and the customer API.
- Login marks the browser's previous session invalid, which limits session fixation. Logout sets `is_valid = false`.
- Each successful login deletes that account's invalid or expired sessions, so they don't pile up.
- **CSRF:** `SameSite=Lax` stops cross-site POSTs from carrying the cookie, and requiring `Content-Type: application/json`
  blocks plain HTML form posts. There is no CSRF token.
- **No CORS headers:** the clients and the API share one origin (see [deployment.md](deployment.md)); in dev, Vite
  proxies `/api`.
