import {
  Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, Table,
  TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import SearchIcon from '@mui/icons-material/Search';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';

import AccountEditForm from '@/components/AccountEditForm';
import ErrorAlert from '@/components/ErrorAlert';
import PaginationBar from '@/components/PaginationBar';
import { api } from '@/lib/api';
import type { AccountListItem, AccountListQuery, AccountListResponse } from '@/lib/account';
import { meQueryOptions } from '@/lib/auth';
import type { PageSize } from '@/lib/tracking';

// GET /api/admin/accounts, requirements/Account list.md
async function fetchAccounts(query: AccountListQuery, signal: AbortSignal): Promise<AccountListResponse> {
  const { data } = await api.get<AccountListResponse>('/admin/accounts', { params: query, signal });
  return data;
}

function accountListQueryKey(query: AccountListQuery) {
  return ['admin-accounts', query] as const;
}

// Search box. Keyed on the URL value by the caller, so Back/Clear reset what is typed.
function NameSearch({ initial, onSearch }: { initial: string, onSearch: (name: string | undefined) => void }) {
  const [name, setName] = useState(initial);

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    onSearch(name.trim() === '' ? undefined : name.trim());
  }

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
        <TextField
          size="small"
          label="Name contains"
          value={name}
          onChange={(e) => setName(e.target.value)}
          sx={{ flex: 1 }}
        />
        <Button variant="text" onClick={() => { setName(''); onSearch(undefined); }}>Clear</Button>
        <Button variant="contained" type="submit" startIcon={<SearchIcon />}>Search</Button>
      </Stack>
    </Box>
  );
}

export default function AccountList({
  search,
  onSearch,
  onPage,
  onPageSize,
  onDelete,
}: {
  search: AccountListQuery,
  onSearch: (name: string | undefined) => void,
  onPage: (page: number) => void,
  onPageSize: (pageSize: PageSize) => void,
  onDelete: (row: AccountListItem) => void,
}) {
  const { data: me } = useQuery(meQueryOptions);
  const [editing, setEditing] = useState<AccountListItem | null>(null);
  // Runs on load with no name: lists every account.
  const { data, error, isFetching } = useQuery({
    queryKey: accountListQueryKey(search),
    queryFn: ({ signal }) => fetchAccounts(search, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });

  return (
    <Card variant="outlined">
      <CardContent>
        <Typography component="h2" variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
          Find Accounts
        </Typography>
        <NameSearch key={search.name ?? ''} initial={search.name ?? ''} onSearch={onSearch} />
        <Box sx={{ minHeight: 4, my: 1 }}>{isFetching && <LinearProgress />}</Box>
        {error != null ? (
          <ErrorAlert error={error} />
        ) : data ? (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {['Name', 'Role', 'Email', 'Account ID', ''].map((label, i) => (
                      <TableCell key={i} sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{label}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.accounts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>
                          No accounts match.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : data.accounts.map((a) => (
                    <TableRow key={a.id} hover>
                      <TableCell>
                        {a.name}
                        {a.id === me?.id && <Typography component="span" color="text.secondary"> (you)</Typography>}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={a.role}
                          color={a.role === 'admin' ? 'primary' : 'default'}
                          variant={a.role === 'admin' ? 'filled' : 'outlined'}
                        />
                      </TableCell>
                      <TableCell>{a.email}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{a.id}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button size="small" startIcon={<EditIcon />} onClick={() => setEditing(a)}>
                          Edit
                        </Button>
                        <Button size="small" color="error" startIcon={<PersonRemoveIcon />} onClick={() => onDelete(a)}>
                          Delete
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <PaginationBar
              id="accounts"
              page={data.page}
              pageCount={data.pageCount}
              pageSize={data.pageSize}
              onPage={onPage}
              onPageSize={onPageSize}
            />
          </>
        ) : null}
        {editing && (
          <Dialog open onClose={() => setEditing(null)} fullWidth maxWidth="sm">
            <DialogTitle>Edit {editing.name}</DialogTitle>
            {/* The divider's padding keeps the first field's floating label from being clipped. */}
            <DialogContent dividers>
              <AccountEditForm key={editing.id} account={editing} isSelf={editing.id === me?.id} />
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEditing(null)}>Close</Button>
            </DialogActions>
          </Dialog>
        )}
      </CardContent>
    </Card>
  );
}

export { accountListQueryKey };
