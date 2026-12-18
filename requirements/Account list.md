**Note** - Admin site only. Read `Notes.md` (types, `Time`) and `Login, account.md` first.

# Account list (`/accounts`)

Admins must be able to see and search **every** account, their own included. Under the *Create Account* and
*Delete Account* cards, the `/accounts` page has a **Find Accounts** card: a name search and a paginated table.

## `GET /api/admin/accounts` (admin only)

### Query parameters

- `name`
	- Default: `""`
	- Behavior: all accounts with name X s.t. `X.contains(name)`, case-insensitive and accent-insensitive
	  (same comparison as the tracking list's text filters). `""` matches every account.
- `page`
	- Default: `1`
	- Possible values: integers
- `pageSize`
	- Default: `20`
	- Possible values: `10`, `20`, `50`, `100`

Unknown parameters are ignored.

### Ordering

Fixed, not selectable: name ascending (compared case- and accent-insensitively), ties broken by `id` ascending.

### Response, good (200)

```ts
type AccountListItem = {
	id: string,
	name: string,
	email: string,
	role: "admin" | "user",
}

type AccountListResponse = {
	accounts: AccountListItem[],
	page: number,      // integer, the queried page
	pageCount: number, // integer
	pageSize: number,  // integer, the queried page size
}
```

Let `A = {account | account matches the query}`. Then `(pageCount - 1) * pageSize < |A| <= pageCount * pageSize`.
If nothing matches, it is still a good query and `accounts == []`.

### Response, bad

- `400`: `page < 1`; `pageSize` not in the list; a value that is not an integer; a known parameter given more
  than once; `pageCount < page`, unless `pageCount == 0 && page == 1`.
- `401`: no valid session.
- `403`: logged in, but the role is not `admin`. (Not 401: the admin client treats a 401 from any query as an
  expired session and logs the user out.)

## `LoginSuccessResponse` gains `id`

`POST /api/admin/login` and `GET /api/admin/me` also return the account's `id`, so the client can recognise its
own row:

```ts
type LoginSuccessResponse = {
	id: string,
	name: string,
	account_created: Time,
	role: "admin" | "user",
};
```

## UI

- Only on `/accounts`, which is admin-only. The card sits below *Create Account* and *Delete Account*.
- On page load the table lists all accounts (empty search). Typing a name and pressing *Search* (or Enter)
  filters; *Clear* empties the search. It does not search while typing.
- `name`, `page` and `pageSize` live in the URL (`/admin/accounts?name=bi&page=2`), so a search survives a
  reload and can be shared. Changing the search or the page size goes back to page 1.
- Rows per page: `10`, `20`, `50`, `100`, default `20`.
- Columns: **Name** (the logged-in admin's own row is marked "(you)"), **Role**, **Email**, **Account ID**, and a
  **Delete** button.
- A row's *Delete* fills the *Delete Account* form with that account's ID ("By account ID") and scrolls to it.
  The form's two-step confirm still applies. Deleting your own account logs you out, as before.
- After an account is created or deleted, the table refreshes.
