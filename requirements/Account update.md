# Account update

Every user can change the name, email and password of their **own** account. Admins can change them for **any** account.

## Rules

- Every change needs the **caller's own current password**. An admin editing someone else enters the admin's
  password, not the other person's.
- Name, email and password follow the same rules as account creation. Emails stay unique.
- The role cannot be changed here.
- Changing a password ends all sessions of that account, except the session making the change.
  Changing only the name or email ends no session.

## API: `POST /api/admin/updateAccount` (any logged-in role)

```ts
type AccountUpdate = {
	id: string,
	currentPassword: string,  // the caller's
	// At least one of these; omitted means unchanged.
	name?: string,
	email?: string,
	newPassword?: string,
};
```

| Code | When |
|---|---|
| `200` | Done. Body is the updated `AccountListItem` (see [Account list.md](Account%20list.md)) |
| `400` | Invalid or missing fields, or nothing to change |
| `401` | No valid session |
| `403` | Wrong current password, or a non-admin naming another account |
| `404` | Admin only: no account with this id |
| `409` | Another account already uses this email |

A wrong password is `403`, not `401`, because `401` means the session is gone.

`LoginSuccessResponse` (login and `/me`) also carries `email`, so a user can see their own.

## UI

- `/account` (*My Account*): opened from the user's name in the top bar, for every role.
- `/accounts` (admin): an *Edit* button on each row of *Find Accounts* opens the same form.
- The new password is typed twice; left empty, the password stays the same.
