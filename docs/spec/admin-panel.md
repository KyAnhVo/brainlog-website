# Admin panel pages

The API behind these pages is in [tracking.md](tracking.md) and [accounts.md](accounts.md).

| Route | Page | Who |
|---|---|---|
| `/login` | Login | everyone |
| `/tracking` | Table of all trackings, with filters and sorting | any role |
| `/tracking/new` | Create a tracking | any role |
| `/tracking/$trackingNumber` | Details, statuses, and adding a status | any role |
| `/account` | *My Account*: change your own name, email, password | any role |
| `/accounts` | Create, delete, find and edit accounts | admin |

These are in-app paths. In the browser they are under `/admin`, e.g. `/admin/tracking`
(see [deployment](../design/deployment.md)).

## Login and access

- The top bar shows the page links, the user's name, a role chip and *Log out*, but only when logged in.
- Without a valid session, every page except `/login` redirects to `/login?redirect=<original url>`. After login the
  user goes back there, or to `/tracking` if there is no `redirect`. Visiting `/login` while logged in does the same.
- `redirect` must be an in-app path starting with `/` and not `//` (no open redirect).
- If the session expires mid-use, the user is sent to `/login` and returns to the same page afterwards.
- *Log out* goes to `/login` even if the server call fails.
- For non-admins the *Accounts* link is hidden and `/accounts` redirects to `/tracking`. The server also enforces this.

## `/tracking`

- **Runs the default search on load**: no parameters are sent, so the server's defaults apply. *Clear* returns to it.
- **Filters, sort and page live in the URL**, so a search can be bookmarked and shared, and survives a reload or
  the Back button. Parameters left at their default are omitted.
- **Time filters** are entered in the viewer's local time, to the minute. *From* is sent as `hh:mm:00.000` and *To*
  as `hh:mm:59.999`, so "To 10:30" includes 10:30:45.
- **Client-side checks** copy the server's rules (min > max, more than 5 minutes in the future). If the server still
  returns 400, for example for a hand-edited URL, the error is shown.
- **Sorting:** clicking a column header sorts in that field's default direction; clicking it again flips it. Only the
  `sortBy` fields are sortable, so *Container* and *Last Status* are not.
- Changing the sort, page size or filters goes back to page 1.
- **Row click** opens the detail page. The tracking number is also a real link, so it can open in a new tab.
- **Last status** is a chip: red is bad, orange is good with warnings (listed in a tooltip), blue outline is good.
- Creator and customer IDs are only on the detail page, to keep the table narrow.

## `/tracking/new`

- Opened by *New tracking* on `/tracking`.
- Fields: POL and POD (required), container and seal (optional), and an *Add physical details* switch for pieces,
  weight, volume and L × W × H. With the switch on, at least one is required.
- Changing a unit does not convert the number already typed.
- A note says that the number is generated and that "Tracking created" is added at the POL.
- On success it opens the new tracking's detail page. Back then returns to the list, not to the form.

## `/tracking/$trackingNumber`

- Shows the customer page's details and timeline (oldest first), plus the last status, customer ID, who created the
  tracking and when, and who entered each status and when.
- A creator whose account no longer exists is shown as "Unknown account". The raw id is in the tooltip.
- The back button returns to the list with its filters, or to `/tracking` on a direct visit.

**Adding a status**

- A toggle chooses *Normal* (good: pick a status, optionally add warnings) or *Problem* (bad: required free text).
  Blank warnings are dropped.
- Defaults: the step after the latest good status, the latest status's location, and the current time.
- Location is required, and the time must not be in the future.

## `/account`

Opened from the user's name in the top bar. It holds the edit form, which `/accounts` also uses:

- The new password is typed twice. Left empty, the password stays the same.
- The user's own current password is needed to save any change.

## `/accounts`

*Create Account* and *Delete Account* are side by side, with *Find Accounts* below them. The table refreshes after an
account is created, edited or deleted.

**Create Account**

- Name, email, password (typed twice), and a role toggle (default *User*).
- On success the form clears and shows the new account's ID.

**Delete Account**

- By email or by account ID, with a **two-step confirm**, because it cannot be undone.
- Deleting your own account logs you out.

**Find Accounts**

- Lists all accounts on load. *Search* or Enter filters by name; it does not search while typing. *Clear* empties it.
- `name`, `page` and `pageSize` live in the URL (`/admin/accounts?name=bi&page=2`). Changing the search or the page
  size goes back to page 1.
- Columns: **Name** (your own row is marked "(you)"), **Role**, **Email**, **Account ID**, and the buttons.
- *Edit* opens the edit form for that account.
- *Delete* fills the *Delete Account* form with that account's ID and scrolls to it. The two-step confirm still applies.
