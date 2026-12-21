# Accounts, login and sessions

Admin site only; the customer site has no login. Read [conventions.md](conventions.md) first (types, `Time`,
errors, pagination).

## Account

Stored by the server, never in the front-end:

```ts
type Account = {
	id: string,  // UUIDv7
	email: string,
	password_hashed: string,
	name: string,
	account_create_time: Time,
	role: "admin" | "user",
}
```

| Field | Rule |
|---|---|
| Email | Trimmed, at most 254 characters, a bare address with no display name. **Unique, ignoring case**; stored as typed |
| Password | At least 8 characters, at most 256 bytes (which bounds the cost of hashing) |
| Name | Trimmed, 1–100 characters |
| Role | `admin` or `user`. It cannot be changed after creation |

Passwords are hashed following OWASP:
[Argon2id](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id) with 19 MiB of
memory, an iteration count of 2, and 1 degree of parallelism.

Both roles can view and create trackings and add statuses. Only admins can list, create and delete accounts, or
change someone else's.

## Session

```ts
type Session = {
	session_id: byte[16],  // 128 random bits
	user_id: string,
	start_time: Time,
	ends_time: Time,  // start_time + 30 days
	is_valid: bool,
}
```

- The session id is kept in an `HttpOnly` cookie that also lasts 30 days. See
  [design/server.md](../design/server.md#sessions) for its attributes.
- A request is authenticated when its cookie names an existing session that is valid and has not ended, and the
  account still exists.
- Deleting an account deletes all of its sessions.

## `POST /api/admin/login`

```ts
type Login = {
	email: string,  // matched ignoring case
	password: string,
}

type LoginSuccessResponse = {
	id: string,
	name: string,
	email: string,
	account_created: Time,
	role: "admin" | "user",
}
```

- `200`: sets the session cookie and returns `LoginSuccessResponse`. It replaces any session the browser already had.
- `401`: wrong email or password, with the same message for both.

## `POST /api/admin/logout`

Invalidates the session and clears the cookie. Returns 200 `{}` even without a session.

## `GET /api/admin/me`

Returns `LoginSuccessResponse` for the logged-in user, or 401. The cookie is `HttpOnly`, so this is how the client
finds out after a reload whether it is logged in, and as whom.

## `GET /api/admin/account/:id`

Any logged-in role. Resolves a `creatorId` to a display name: 200 `{ id: string, name: string }`, or 404 if the
account does not exist (for example, it was deleted).

## `GET /api/admin/accounts`

Admin only (403 otherwise). Lists every account, the caller's included. [Pagination](conventions.md#pagination) applies.

- `name`: default `""`. Matches accounts whose name **contains** the value.
- The order is fixed: name ascending (compared ignoring case and accents), ties broken by `id` ascending.

```ts
type AccountListItem = {
	id: string,
	name: string,
	email: string,
	role: "admin" | "user",
}

type AccountListResponse = {
	accounts: AccountListItem[],
	page: number,
	pageCount: number,
	pageSize: number,
}
```

## `POST /api/admin/createAccount`

Admin only.

```ts
type AccountCreate = {
	email: string,
	password: string,
	name: string,
	role: "admin" | "user",
}
```

| Code | When |
|---|---|
| `200` | Created. Body is `{ id, name }` |
| `401` | No valid session, or not an admin |
| `409` | An account already uses this email |

## `POST /api/admin/updateAccount`

Everyone can change the name, email and password of their **own** account. Admins can change them for **any** account.

```ts
type AccountUpdate = {
	id: string,
	currentPassword: string,  // the caller's
	// At least one of these; omitted means unchanged.
	name?: string,
	email?: string,
	newPassword?: string,
}
```

- Every change needs the **caller's own current password**. An admin editing someone else enters the admin's
  password, not the other person's.
- Changing a password ends all sessions of that account, except the session making the change. Changing only the
  name or email ends no session.

| Code | When |
|---|---|
| `200` | Done. Body is the updated `AccountListItem` |
| `400` | Invalid or missing fields, or nothing to change |
| `401` | No valid session |
| `403` | Wrong current password, or a non-admin naming another account |
| `404` | Admin only: no account with this id |
| `409` | Another account already uses this email |

## `POST /api/admin/deleteAccount`

Admin only. Cannot be undone.

```ts
type AccountDelete = { email: string } | { id: string }
```

| Code | When |
|---|---|
| `200` | Deleted, with all of its sessions. Body is `{}` |
| `400` | Both `email` and `id`, or neither |
| `401` | No valid session, or not an admin |
| `404` | The account does not exist |

Admins may delete themselves, even the last admin; the response then also clears their cookie. Trackings and
statuses created by a deleted account remain.
