import type { Time } from '@/lib/time'
import type { PageSize } from '@/lib/tracking'

type Role = 'admin' | 'user'

// POST /api/admin/login
type Login = {
  email: string,
  password: string,
}

type LoginSuccessResponse = {
  id: string,  // requirements/Account list.md
  name: string,
  email: string,  // requirements/Account update.md
  account_created: Time,
  role: Role,
}

// POST /api/admin/createAccount
type AccountCreate = {
  email: string,
  password: string,
  name: string,
  role: Role,
}

// POST /api/admin/updateAccount -> AccountListItem, requirements/Account update.md
type AccountUpdate = {
  id: string,
  currentPassword: string,  // the caller's, also when an admin edits someone else
  // At least one of these; omitted means unchanged.
  name?: string,
  email?: string,
  newPassword?: string,
}

const MIN_PASSWORD_LENGTH = 8

// ASSUMED path: POST /api/admin/deleteAccount
type AccountDelete = { email: string } | { id: string }

// ASSUMED (unspecified): GET /api/admin/account/:id, resolves a creatorId to a display name.
type AccountPublic = {
  id: string,
  name: string,
}

// GET /api/admin/accounts (admin only), requirements/Account list.md
type AccountListItem = {
  id: string,
  name: string,
  email: string,
  role: Role,
}

type AccountListResponse = {
  accounts: AccountListItem[],
  page: number,
  pageCount: number,
  pageSize: number,
}

// Every field is optional: omitted fields take the server-side default.
type AccountListQuery = {
  name?: string,
  page?: number,
  pageSize?: PageSize,
}

export { MIN_PASSWORD_LENGTH }
export type {
  AccountCreate, AccountDelete, AccountListItem, AccountListQuery, AccountListResponse, AccountPublic,
  AccountUpdate, Login, LoginSuccessResponse, Role,
}
