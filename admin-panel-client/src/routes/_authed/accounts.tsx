import {
  Alert, Box, Button, Card, CardContent, CardHeader, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useRef, useState } from 'react';

import logo from '@/assets/logo.png';
import { api, type ApiError } from '@/lib/api';
import {
  MIN_PASSWORD_LENGTH, type AccountCreate, type AccountDelete, type AccountListItem, type AccountListQuery,
  type AccountListResponse, type AccountPublic, type Role,
} from '@/lib/account';
import { meQueryKey } from '@/lib/auth';
import { PAGE_SIZES, type PageSize } from '@/lib/tracking';
import AccountList, { accountListQueryKey } from './-accountList.tsx'

// The account search lives in the URL (requirements/Account list.md), like the tracking list.
function validateSearch(search: Record<string, unknown>): AccountListQuery {
  // The router JSON-parses search values, so a hand-typed ?name=2026 arrives as a number.
  const name = typeof search.name === 'number' ? String(search.name)
    : typeof search.name === 'string' && search.name !== '' ? search.name : undefined
  const page = typeof search.page === 'number' && Number.isInteger(search.page) ? search.page : undefined
  return { name, page, pageSize: PAGE_SIZES.find((s) => s === search.pageSize) }
}

export const Route = createFileRoute('/_authed/accounts')({
  validateSearch,
  // Only admins may manage accounts; everyone else is sent back to the tracking list.
  beforeLoad: ({ context }) => {
    if (context.me.role !== 'admin') throw redirect({ to: '/tracking', replace: true })
  },
  component: RouteComponent,
})

// State of the Delete Account form, kept in the page so a row of the account table can fill it.
type DeleteForm = {
  by: 'email' | 'id',
  value: string,
  // Shown in the confirmation instead of the raw value when the form was filled from a table row.
  label: string | null,
  confirming: boolean,
}

const EMPTY_DELETE: DeleteForm = { by: 'email', value: '', label: null, confirming: false }

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const [deleteForm, setDeleteForm] = useState<DeleteForm>(EMPTY_DELETE);
  const deleteCardRef = useRef<HTMLDivElement>(null);
  const deleteInputRef = useRef<HTMLInputElement>(null);

  // A row's Delete button: fill the form by ID and bring it into view. Confirming is still two steps.
  const prefillDelete = (row: AccountListItem) => {
    setDeleteForm({ by: 'id', value: row.id, label: `${row.name} (${row.email})`, confirming: false });
    deleteCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    deleteInputRef.current?.focus({ preventScroll: true });
  }

  const handleDeleted = () => {
    // If this was the only row on the last page, that page no longer exists: step back first, so the
    // refetch doesn't ask for a page past the end (400).
    const shown = queryClient.getQueryData<AccountListResponse>(accountListQueryKey(search));
    if (shown && shown.page > 1 && shown.page === shown.pageCount && shown.accounts.length === 1) {
      navigate({ search: (prev) => ({ ...prev, page: shown.page - 1 }) });
    }
    queryClient.invalidateQueries({ queryKey: ['admin-accounts'] });
  }

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'flex-start'
    }}>
      <Card variant='outlined' sx={{
        padding: '1vh',
        margin: '5vh',
        width: '100%',
        maxWidth: 1100,
      }}>
        <CardHeader
          title={
            <Typography
              component="h1"
              sx={{
                fontSize: "40px",
              }}
            >
              Accounts
            </Typography>
          }
          avatar={
            <Box component="img" src={logo} sx={{
              width: 72,
              height: 72,
            }} />
          }
        />
        <CardContent>
          <Stack spacing={3}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: 'flex-start' }}>
              <CreateAccount onCreated={() => queryClient.invalidateQueries({ queryKey: ['admin-accounts'] })} />
              <DeleteAccount
                form={deleteForm}
                setForm={setDeleteForm}
                cardRef={deleteCardRef}
                inputRef={deleteInputRef}
                onDeleted={handleDeleted}
              />
            </Stack>
            <AccountList
              search={search}
              onSearch={(name) => navigate({ search: (prev) => ({ ...prev, name, page: undefined }) })}
              onPage={(page) => navigate({ search: (prev) => ({ ...prev, page }) })}
              onPageSize={(pageSize: PageSize) => navigate({ search: (prev) => ({ ...prev, pageSize, page: undefined }) })}
              onDelete={prefillDelete}
            />
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}

function createErrorMessage(e: ApiError): string {
  switch (e.errorCode) {
    case 409: return 'An account with this email already exists.';
    case 401: return 'You are not allowed to create accounts.';
    case 500: return 'Server error: the account was not created. Please try again.';
    default: return `Error ${e.errorCode}: ${e.errorMsg}`;
  }
}

function CreateAccount({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState<AccountCreate>({ email: '', password: '', name: '', role: 'user' });
  const [confirm, setConfirm] = useState('');

  const mutation = useMutation<AccountPublic, ApiError, AccountCreate>({
    mutationFn: async (body) => (await api.post<AccountPublic>('/admin/createAccount', body)).data,
    onSuccess: () => {
      setForm({ email: '', password: '', name: '', role: 'user' });
      setConfirm('');
      onCreated();
    },
  });

  const passwordTooShort = form.password.length > 0 && form.password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== form.password;

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    if (form.password.length < MIN_PASSWORD_LENGTH || confirm !== form.password) return;
    mutation.mutate({ ...form, name: form.name.trim(), email: form.email.trim() });
  }

  return (
    <Card variant="outlined" sx={{ flex: 1, width: '100%' }}>
      <CardContent>
        <Typography component="h2" variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
          Create Account
        </Typography>
        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2}>
            <TextField
              required size="small" label="Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <TextField
              required size="small" label="Email" type="email" autoComplete="off"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <TextField
              required size="small" label="Password" type="password" autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              error={passwordTooShort}
              helperText={`At least ${MIN_PASSWORD_LENGTH} characters`}
            />
            <TextField
              required size="small" label="Confirm password" type="password" autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={mismatch}
              helperText={mismatch ? 'Passwords do not match' : ' '}
            />
            <Box>
              <Typography variant="overline" color="text.secondary">Role</Typography>
              <ToggleButtonGroup
                exclusive fullWidth size="small"
                value={form.role}
                onChange={(_, v: Role | null) => v && setForm({ ...form, role: v })}
              >
                <ToggleButton value="user">User</ToggleButton>
                <ToggleButton value="admin">Admin</ToggleButton>
              </ToggleButtonGroup>
            </Box>
            {mutation.isError && <Alert severity="error" variant="outlined">{createErrorMessage(mutation.error)}</Alert>}
            {mutation.isSuccess && (
              <Alert severity="success" variant="outlined" onClose={() => mutation.reset()}>
                Account “{mutation.data.name}” created. ID: <code>{mutation.data.id}</code>
              </Alert>
            )}
            <Button variant="contained" type="submit" startIcon={<PersonAddIcon />} disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating…' : 'Create account'}
            </Button>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  )
}

function deleteErrorMessage(e: ApiError): string {
  switch (e.errorCode) {
    case 404: return 'No account found.';
    case 401: return 'You are not allowed to delete accounts.';
    default: return `Error ${e.errorCode}: ${e.errorMsg}`;
  }
}

function DeleteAccount({
  form,
  setForm,
  cardRef,
  inputRef,
  onDeleted,
}: {
  form: DeleteForm,
  setForm: React.Dispatch<React.SetStateAction<DeleteForm>>,
  cardRef: React.RefObject<HTMLDivElement | null>,
  inputRef: React.RefObject<HTMLInputElement | null>,
  onDeleted: () => void,
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const setConfirming = (confirming: boolean) => setForm((f) => ({ ...f, confirming }));

  const mutation = useMutation<unknown, ApiError, AccountDelete>({
    mutationFn: (body) => api.post('/admin/deleteAccount', body),
    onSuccess: async () => {
      setForm((f) => ({ ...f, value: '', label: null }));
      onDeleted();
      queryClient.invalidateQueries({ queryKey: ['account'] });  // name lookups may now 404
      // Deleting your own account ends your session: re-check it and leave if it is gone.
      await queryClient.invalidateQueries({ queryKey: meQueryKey });
      if (!queryClient.getQueryData(meQueryKey)) navigate({ to: '/login', replace: true });
    },
    onSettled: () => setConfirming(false),
  });

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    if (!form.confirming) return setConfirming(true);
    const v = form.value.trim();
    mutation.mutate(form.by === 'email' ? { email: v } : { id: v });
  }

  return (
    <Card ref={cardRef} variant="outlined" sx={{ flex: 1, width: '100%' }}>
      <CardContent>
        <Typography component="h2" variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
          Delete Account
        </Typography>
        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={2}>
            <ToggleButtonGroup
              exclusive fullWidth size="small"
              value={form.by}
              onChange={(_, v: 'email' | 'id' | null) => { if (v) setForm((f) => ({ ...f, by: v, label: null, confirming: false })); }}
            >
              <ToggleButton value="email">By email</ToggleButton>
              <ToggleButton value="id">By account ID</ToggleButton>
            </ToggleButtonGroup>
            <TextField
              required size="small"
              label={form.by === 'email' ? 'Email' : 'Account ID'}
              type={form.by === 'email' ? 'email' : 'text'}
              autoComplete="off"
              inputRef={inputRef}
              value={form.value}
              onChange={(e) => setForm((f) => ({ ...f, value: e.target.value, label: null, confirming: false }))}
              helperText={form.label ?? ' '}
            />
            {form.confirming && (
              <Alert severity="warning" variant="outlined">
                This permanently deletes <b>{form.label ?? form.value.trim()}</b> and signs it out everywhere. Press again to confirm.
              </Alert>
            )}
            {mutation.isError && <Alert severity="error" variant="outlined">{deleteErrorMessage(mutation.error)}</Alert>}
            {mutation.isSuccess && (
              <Alert severity="success" variant="outlined" onClose={() => mutation.reset()}>
                Account deleted.
              </Alert>
            )}
            <Stack direction="row" spacing={1}>
              {form.confirming && <Button onClick={() => setConfirming(false)}>Cancel</Button>}
              <Button
                variant={form.confirming ? 'contained' : 'outlined'}
                color="error"
                type="submit"
                startIcon={<PersonRemoveIcon />}
                disabled={mutation.isPending}
                sx={{ flex: 1 }}
              >
                {mutation.isPending ? 'Deleting…' : form.confirming ? 'Confirm delete' : 'Delete account'}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  )
}
