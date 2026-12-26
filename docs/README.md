# BrainLogistics tracking docs

## Project description

Tracking website for [Brainlogistics company](https://brainlogistics.com/), a logistics company based in Vietnam.

## Guide

Start with [spec/conventions.md](spec/conventions.md): the other specs rely on its types and API rules.

| File | What it covers |
|---|---|
| [spec/conventions.md](spec/conventions.md) | Type syntax, `Time`, errors, rules shared by every endpoint, list of all endpoints |
| [spec/tracking.md](spec/tracking.md) | Trackings and statuses: shapes, endpoints, validation, port labels |
| [spec/accounts.md](spec/accounts.md) | Accounts, login, sessions: shapes, endpoints, validation |
| [spec/openapi.yaml](spec/openapi.yaml) | OpenAPI 3.1 description of every endpoint, for tools and code generators |
| [spec/admin-panel.md](spec/admin-panel.md) | Admin panel pages and how they behave |
| [design/server.md](design/server.md) | Go server: storage, matching and sorting, passwords, sessions |
| [design/frontend.md](design/frontend.md) | Client stack, structure, session handling, code style |
| [design/deployment.md](design/deployment.md) | One host for everything, security headers, Render |
| [dev/mock-data.md](dev/mock-data.md) | Mock accounts and trackings, and how to trigger each case |
| [open-questions.md](open-questions.md) | Known gaps and recommendations nobody has decided on yet |

Running, configuring and testing the server is in [server/README.md](../server/README.md).

## Where to write things

- **What the system must do** goes in `spec/`. Write agreed feature decisions there *before* implementing them.
- `spec/openapi.yaml` restates the API specs. Change it in the same commit as `conventions.md`, `tracking.md` or `accounts.md`.
- **How and why it is built that way** goes in `design/`.
- **Undecided points** go in `open-questions.md`. Once decided, move them to `spec/` or `design/` and delete the entry.
- State each fact in one file and link to it from the others. Describe the current behavior, not its history.
- File names are lowercase with hyphens.
