import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
}

/** Короткая подсказка под заголовком или блоком формы */
export function InlineHelp({ children }: Props) {
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 0.5, mb: 1 }}>
      <InfoOutlinedIcon sx={{ fontSize: 18, color: 'text.secondary', mt: 0.15 }} />
      <Typography variant="body2" color="text.secondary" component="span">
        {children}
      </Typography>
    </Box>
  )
}
