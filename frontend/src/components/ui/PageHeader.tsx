import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'

type Props = {
  title: string
  description?: ReactNode
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: Props) {
  return (
    <Box sx={{ mb: 3 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ xs: 'stretch', sm: 'flex-start' }}
        justifyContent="space-between"
        gap={2}
      >
        <Box>
          <Typography variant="h5" component="h1" gutterBottom>
            {title}
          </Typography>
          {description != null && description !== '' && (
            <Box
              component="div"
              sx={{ maxWidth: 720, typography: 'body2', color: 'text.secondary' }}
            >
              {description}
            </Box>
          )}
        </Box>
        {actions != null && (
          <Stack direction="row" flexWrap="wrap" gap={1} useFlexGap justifyContent={{ xs: 'flex-start', sm: 'flex-end' }}>
            {actions}
          </Stack>
        )}
      </Stack>
    </Box>
  )
}
