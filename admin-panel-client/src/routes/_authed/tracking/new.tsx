import {
  Alert, Box, Button, Card, CardContent, CardHeader, Collapse, FormControlLabel, InputAdornment, MenuItem, Stack,
  Switch, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';

import logo from '@/assets/logo.png';
import { api, type ApiError } from '@/lib/api';
import {
  LENGTH_UNITS, PORT_LABELS, WEIGHT_UNITS, roundNoise,
  type AdminTrackingResponse, type LengthUnit, type TrackingCreate, type WeightUnit,
} from '@/lib/tracking';

export const Route = createFileRoute('/_authed/tracking/new')({
  component: RouteComponent,
})

async function postTracking(body: TrackingCreate): Promise<AdminTrackingResponse> {
  const { data } = await api.post<AdminTrackingResponse>('/admin/tracking', body);
  return data;
}

type FormState = {
  pol: string,
  pod: string,
  cont: string,
  seal: string,
  withPhysical: boolean,
  pcsCount: string,
  weight: string,
  weightUnit: WeightUnit,
  volumeCbm: string,
  length: string,
  width: string,
  height: string,
  lengthUnit: LengthUnit,
}

const EMPTY: FormState = {
  pol: '', pod: '', cont: '', seal: '',
  withPhysical: false, pcsCount: '', weight: '', weightUnit: 'kg', volumeCbm: '',
  length: '', width: '', height: '', lengthUnit: 'cm',
}

const DIMENSIONS = ['length', 'width', 'height'] as const
const MEASURES = ['weight', 'volumeCbm', ...DIMENSIONS] as const
type NumberField = 'pcsCount' | typeof MEASURES[number]
type Errors = Partial<Record<NumberField | 'pol' | 'pod' | 'physical', string>>

const filled = (s: string) => s.trim() !== ''

// Mirrors the server's rules so mistakes show next to the field before a round trip.
function validate(f: FormState): Errors {
  const errors: Errors = {}
  if (f.pol.trim() === '') errors.pol = 'Required'
  if (f.pod.trim() === '') errors.pod = 'Required'
  if (!f.withPhysical) return errors
  if (!filled(f.pcsCount) && !MEASURES.some((key) => filled(f[key]))) {
    errors.physical = 'Enter at least one of weight, volume, pieces or dimensions, or turn this section off.'
    return errors
  }
  const anyDimension = DIMENSIONS.some((key) => filled(f[key]))
  for (const key of MEASURES) {
    if (filled(f[key])) {
      const n = Number(f[key])
      if (!Number.isFinite(n) || n <= 0) errors[key] = 'Must be greater than 0'
    } else if (anyDimension && key !== 'weight' && key !== 'volumeCbm') {
      errors[key] = 'Enter all three or none'
    }
  }
  if (f.pcsCount.trim() !== '') {
    const n = Number(f.pcsCount)
    if (!Number.isInteger(n) || n < 1) errors.pcsCount = 'Must be a whole number, at least 1'
  }
  return errors
}

function toRequest(f: FormState): TrackingCreate {
  const body: TrackingCreate = { pol: f.pol.trim(), pod: f.pod.trim() }
  if (f.cont.trim()) body.cont = f.cont.trim()
  if (f.seal.trim()) body.seal = f.seal.trim()
  if (f.withPhysical) {
    const cm = (s: string) => roundNoise(Number(s) * LENGTH_UNITS[f.lengthUnit].factor)
    body.physicalDetails = {
      ...(filled(f.pcsCount) ? { pcsCount: Number(f.pcsCount) } : {}),
      ...(filled(f.weight)
        ? { weight: { kg: roundNoise(Number(f.weight) * WEIGHT_UNITS[f.weightUnit].factor), unit: f.weightUnit } }
        : {}),
      ...(filled(f.volumeCbm) ? { volumeCbm: Number(f.volumeCbm) } : {}),
      ...(filled(f.length)
        ? { dimensions: { lengthCm: cm(f.length), widthCm: cm(f.width), heightCm: cm(f.height), unit: f.lengthUnit } }
        : {}),
    }
  }
  return body
}

function RouteComponent() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});

  const mutation = useMutation<AdminTrackingResponse, ApiError, TrackingCreate>({
    mutationFn: postTracking,
    onSuccess: (created) => {
      const trackingNumber = created.details.trackingNumber;
      queryClient.setQueryData(['admin-tracking', trackingNumber], created);
      queryClient.invalidateQueries({ queryKey: ['admin-trackings'] });
      navigate({ to: '/tracking/$trackingNumber', params: { trackingNumber }, replace: true });
    },
  });

  const text = (key: 'pol' | 'pod' | 'cont' | 'seal') => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
    ...(key === 'pol' || key === 'pod' ? { error: errors[key] != null, helperText: errors[key] } : {}),
  })

  const number = (key: NumberField, label: string, unit?: string) => (
    <TextField
      label={label}
      size="small"
      type="number"
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      error={errors[key] != null}
      helperText={errors[key]}
      slotProps={{
        htmlInput: { min: 0, step: key === 'pcsCount' ? 1 : 'any' },
        input: unit ? { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> } : undefined,
      }}
      sx={{ flex: 1, minWidth: '16ch' }}
    />
  )

  const unitSelect = <U extends string>(
    label: string, value: U, units: Record<U, { label: string }>, onChange: (unit: U) => void,
  ) => (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as U)}
      sx={{ minWidth: '13ch' }}
    >
      {(Object.keys(units) as U[]).map((u) => <MenuItem key={u} value={u}>{units[u].label}</MenuItem>)}
    </TextField>
  )

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) mutation.mutate(toRequest(form));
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
        maxWidth: 800,
      }}>
        <CardHeader
          title={
            <Typography
              component="h1"
              sx={{
                fontSize: "40px",
              }}
            >
              New Tracking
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
          <Box component="form" onSubmit={handleSubmit}>
            <Stack spacing={3}>
              <Alert severity="info" variant="outlined">
                The tracking number is generated automatically. A “Tracking created” status is added at the
                {' '}{PORT_LABELS.POL}.
              </Alert>

              <Box>
                <Typography variant="overline" color="text.secondary">Route</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField {...text('pol')} required size="small" label={PORT_LABELS.POL} placeholder="e.g. Hải Phòng, VN" sx={{ flex: 1 }} />
                  <TextField {...text('pod')} required size="small" label={PORT_LABELS.POD} placeholder="e.g. Singapore, SG" sx={{ flex: 1 }} />
                </Stack>
              </Box>

              <Box>
                <Typography variant="overline" color="text.secondary">Container (optional)</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField {...text('cont')} size="small" label="Container Number" sx={{ flex: 1 }} />
                  <TextField {...text('seal')} size="small" label="Seal Number" sx={{ flex: 1 }} />
                </Stack>
              </Box>

              <Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.withPhysical}
                      onChange={(e) => { setForm({ ...form, withPhysical: e.target.checked }); setErrors({ pol: errors.pol, pod: errors.pod }); }}
                    />
                  }
                  label="Add physical details"
                />
                <Collapse in={form.withPhysical} unmountOnExit>
                  <Stack spacing={2} sx={{ mt: 1 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      {number('weight', 'Weight')}
                      {unitSelect('Weight unit', form.weightUnit, WEIGHT_UNITS, (weightUnit) => setForm({ ...form, weightUnit }))}
                      {number('volumeCbm', 'Volume', 'CBM')}
                      {number('pcsCount', 'Pieces', 'pcs')}
                    </Stack>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      {number('length', 'Length')}
                      {number('width', 'Width')}
                      {number('height', 'Height')}
                      {unitSelect('Size unit', form.lengthUnit, LENGTH_UNITS, (lengthUnit) => setForm({ ...form, lengthUnit }))}
                    </Stack>
                    <Typography variant="body2" color={errors.physical ? 'error' : 'text.secondary'}>
                      {errors.physical ?? 'Fill in at least one. Length, width and height go together: all three or none.'}
                    </Typography>
                  </Stack>
                </Collapse>
              </Box>

              {mutation.isError && (
                <Alert severity="error" variant="outlined">
                  Error {mutation.error.errorCode}: {mutation.error.errorMsg}
                </Alert>
              )}

              <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                <Button component={Link} to="/tracking">Cancel</Button>
                <Button variant="contained" type="submit" startIcon={<AddIcon />} disabled={mutation.isPending}>
                  {mutation.isPending ? 'Creating…' : 'Create tracking'}
                </Button>
              </Stack>
            </Stack>
          </Box>
        </CardContent>
      </Card>
    </Box>
  )
}
