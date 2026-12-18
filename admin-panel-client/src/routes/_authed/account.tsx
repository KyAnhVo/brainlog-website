import { Box, Card, CardContent, CardHeader, Typography } from '@mui/material';
import { createFileRoute } from '@tanstack/react-router'

import logo from '@/assets/logo.png';
import AccountEditForm from '@/components/AccountEditForm';

export const Route = createFileRoute('/_authed/account')({
  component: RouteComponent,
})

function RouteComponent() {
  const { me } = Route.useRouteContext();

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
        maxWidth: 600,
      }}>
        <CardHeader
          title={
            <Typography
              component="h1"
              sx={{
                fontSize: "40px",
              }}
            >
              My Account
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
          <AccountEditForm key={me.id} account={me} isSelf />
        </CardContent>
      </Card>
    </Box>
  )
}
