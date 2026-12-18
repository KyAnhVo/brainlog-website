import { Alert, Box, Button, Divider, Stack, TextField } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';

import { MIN_PASSWORD_LENGTH, type AccountListItem, type AccountUpdate } from '@/lib/account';
import { api, type ApiError } from '@/lib/api';
import { meQueryKey } from '@/lib/auth';

type EditableAccount = Pick<AccountListItem, 'id' | 'name' | 'email'>

function errorMessage(e: ApiError): string {
  switch (e.errorCode) {
    case 401: return 'Your session has ended. Log in again.';
    case 403:
    case 404: return `${e.errorMsg}.`;
    case 409: return 'Another account already uses this email.';
    default: return `Error ${e.errorCode}: ${e.errorMsg}`;
  }
}

// Changes name, email and/or password (requirements/Account update.md). Key it on the account id.
export default function AccountEditForm({ account, isSelf }: { account: EditableAccount, isSelf: boolean }) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(account);  // what the server has, to send only real changes
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  const mutation = useMutation<AccountListItem, ApiError, AccountUpdate>({
    mutationFn: async (body) => (await api.post<AccountListItem>('/admin/updateAccount', body)).data,
    onSuccess: (updated) => {
      setSaved(updated);
      setName(updated.name);
      setEmail(updated.email);
      setNewPassword('');
      setConfirm('');
      setCurrentPassword('');
      queryClient.invalidateQueries({ queryKey: ['account', updated.id] });  // creator names
      queryClient.invalidateQueries({ queryKey: ['admin-accounts'] });
      if (isSelf) queryClient.invalidateQueries({ queryKey: meQueryKey });
    },
  });

  const changes = {
    ...(name.trim() !== saved.name ? { name: name.trim() } : {}),
    ...(email.trim() !== saved.email ? { email: email.trim() } : {}),
    ...(newPassword !== '' ? { newPassword } : {}),
  };
  const passwordTooShort = newPassword !== '' && newPassword.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm !== newPassword;
  const canSave = Object.keys(changes).length > 0 && name.trim() !== '' && !passwordTooShort && !mismatch;

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    if (canSave) mutation.mutate({ id: saved.id, currentPassword, ...changes });
  }

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Stack spacing={2}>
        <TextField
          required size="small" label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          required size="small" label="Email" type="email" autoComplete={isSelf ? 'username' : 'off'}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          size="small" label="New password" type="password" autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={passwordTooShort}
          helperText={`Leave empty to keep the current one. At least ${MIN_PASSWORD_LENGTH} characters.`}
        />
        <TextField
          size="small" label="Confirm new password" type="password" autoComplete="new-password"
          required={newPassword !== ''}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch && confirm !== ''}
          helperText={mismatch && confirm !== '' ? 'Passwords do not match' : ' '}
        />
        {newPassword !== '' && (
          <Alert severity="info" variant="outlined">
            {isSelf ? 'You will be logged out on your other devices.' : 'This user will be logged out everywhere.'}
          </Alert>
        )}
        <Divider />
        <TextField
          required size="small" type="password" autoComplete="current-password"
          label={isSelf ? 'Current password' : 'Your own password'}
          helperText="Needed to save any change"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        {mutation.isError && <Alert severity="error" variant="outlined">{errorMessage(mutation.error)}</Alert>}
        {mutation.isSuccess && (
          <Alert severity="success" variant="outlined" onClose={() => mutation.reset()}>Changes saved.</Alert>
        )}
        <Button variant="contained" type="submit" startIcon={<SaveIcon />} disabled={!canSave || mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </Stack>
    </Box>
  );
}
