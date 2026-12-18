import { Box, Card, CardContent, CardHeader, Typography } from '@mui/material';
import { createFileRoute, Outlet, useNavigate, useParams } from '@tanstack/react-router'
import React, { useState } from 'react';

import logo from '@/assets/logo.png';

import TrackingLookup from './tracking/-trackingLookup.tsx'
export const Route = createFileRoute('/tracking')({
  component: RouteComponent,
})

function RouteComponent() {
  // On a direct visit to /tracking/X, show X in the field.
  const params = useParams({ strict: false });
  const [trackingNumber, setTrackingNumber] = useState(params.trackingNumber ?? '');
  const navigate = useNavigate();

  const handleSubmit = (e: React.SubmitEvent) => {
    e.preventDefault();
    // Pasted numbers often carry spaces; lookups are exact.
    const number = trackingNumber.trim();
    if (number === '') return;
    navigate({
      to: '/tracking/$trackingNumber',
      params: { trackingNumber: number },
    })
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
        minWidth: '25%'
      }}>
        <CardHeader
          title={
            <Typography
              component="h1"
              sx={{
                fontSize: "40px",
              }}
            >
              Tracking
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
          <TrackingLookup
            trackingNumber={trackingNumber}
            setTrackingNumber={setTrackingNumber}
            handleSubmit={handleSubmit}
          />
          <Outlet />
        </CardContent>
      </Card>
    </Box>
  )
}
