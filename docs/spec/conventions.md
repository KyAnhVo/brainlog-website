# Conventions

## Type syntax

Types and shapes are written in TypeScript syntax (`type X = {...}`). This does not mean they belong to the
front-end: each can be a Go struct, a TS type, and so on. The specs say when something is needed on only one side.

## Time

Times are sent, received and stored in UTC, as `RFC 3339` with a `Z` suffix and millisecond precision, in both
JSON bodies and query parameters. The shape must be exactly `yyyy-mm-ddThh:mm:ss.xxxZ`, even when `xxx` is `000`.

```ts
type Time = string;
function isValidTime(s: string): boolean
```

`isValidTime` rejects anything not exactly of that shape, including out-of-range fields that `Date.parse` would
roll over (e.g. `2026-02-30T00:00:00.000Z`).

"Current server time" is the server's clock, truncated to milliseconds. Where times must not be in the future,
`acceptedBuffer = 5 minutes` is allowed for clock skew.

## Endpoints

All API paths start with `/api`; admin endpoints start with `/api/admin`.

| Endpoint | Who | Spec |
|---|---|---|
| `GET /api/tracking/:trackingNumber` | public | [tracking](tracking.md#get-apitrackingtrackingnumber) |
| `GET /api/admin/tracking` | any role | [tracking](tracking.md#get-apiadmintracking) |
| `POST /api/admin/tracking` | any role | [tracking](tracking.md#post-apiadmintracking) |
| `GET /api/admin/tracking/:trackingNumber` | any role | [tracking](tracking.md#get-apiadmintrackingtrackingnumber) |
| `POST /api/admin/tracking/:trackingNumber/status` | any role | [tracking](tracking.md#post-apiadmintrackingtrackingnumberstatus) |
| `POST /api/admin/login` | public | [accounts](accounts.md#post-apiadminlogin) |
| `POST /api/admin/logout` | public | [accounts](accounts.md#post-apiadminlogout) |
| `GET /api/admin/me` | any role | [accounts](accounts.md#get-apiadminme) |
| `GET /api/admin/account/:id` | any role | [accounts](accounts.md#get-apiadminaccountid) |
| `GET /api/admin/accounts` | admin | [accounts](accounts.md#get-apiadminaccounts) |
| `POST /api/admin/createAccount` | admin | [accounts](accounts.md#post-apiadmincreateaccount) |
| `POST /api/admin/updateAccount` | any role, own account; admin, any account | [accounts](accounts.md#post-apiadminupdateaccount) |
| `POST /api/admin/deleteAccount` | admin | [accounts](accounts.md#post-apiadmindeleteaccount) |

"Any role" means a valid session is required. The same endpoints are described in [openapi.yaml](openapi.yaml).

## Responses

Every successful response is a JSON object, `{}` when there is nothing to say. The clients reject any 2xx
response that is not a JSON object, to catch an SPA page returned by mistake.

All errors have this shape:

```ts
type ApiError = {
	errorCode: number,  // same as the HTTP status
	errorMsg: string,
}
```

These apply to every endpoint and are not repeated in each spec:

| Code | When |
|---|---|
| `400` | Malformed request, wrong type, or invalid value |
| `401` | No valid session, where one is required |
| `404` | Unknown `/api/...` path |
| `413` | Request body over 64 KiB |
| `415` | `POST` without `Content-Type: application/json` |
| `500` | Server error |

A wrong method on a known path gets Go's default plain-text 405, the one error that is not an `ApiError`.

**401 vs 403.** The admin client treats a 401 from any query as an expired session and logs the user out. So a
logged-in user who lacks permission gets **403**. `createAccount` and `deleteAccount` are the exceptions: they
answer 401 to non-admins (see [open-questions.md](../open-questions.md)).

## Request bodies

A body must hold exactly one JSON object. Unknown fields, wrong types and malformed JSON return 400.

## Query parameters

- Unknown parameters are ignored.
- A known parameter given more than once returns 400.
- An empty value (`?page=`) is a type error and returns 400, except for text filters, where it is the default `""`.
- Text comparisons are case-insensitive and accent-insensitive (`da` matches `Đà Nẵng`).

## Pagination

Every paginated endpoint takes:

- `page`: integer, default `1`.
- `pageSize`: `10`, `20`, `50` or `100`, default `20`.

Every paginated response carries `page` and `pageSize` as queried, and `pageCount`. For the set `M` of all matches,
`(pageCount - 1) * pageSize < |M| <= pageCount * pageSize`. No matches is still a good query with an empty list.

These return 400: a value that is not an integer or does not fit in an int32; `page < 1`; a `pageSize` not in
the list; `pageCount < page`, unless `pageCount == 0 && page == 1`.
