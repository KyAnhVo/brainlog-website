# Open questions

Known gaps in what is built today. None is decided. When one is, move the result to `spec/` or `design/` and delete it here.

| Topic | Today | Recommendation |
|---|---|---|
| Login rate limiting | None. Argon2's cost slows brute force but does not stop it | Limit per IP and per account before production |
| Session ids in the database | Stored raw | Store SHA-256(id), so a database leak does not expose live sessions |
| Deleting the last admin | Allowed, which can lock everyone out of account management | Forbid it |
| Permission errors on `createAccount` and `deleteAccount` | 401 for non-admins; other endpoints use 403 | Change both to 403 |
| Password minimum | 8 characters. OWASP recommends 8 with MFA and 15 without; there is no MFA | Decide the final rule |
| Creator names | One request per account id | Add a batch endpoint if lists ever show creator names |
