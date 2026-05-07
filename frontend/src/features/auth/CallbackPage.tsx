import { Box, CircularProgress, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../../app/providers/AuthProvider'

/**
 * Маршрут после редиректа IdP; BFF выставляет cookie, затем загружаем сессию.
 */
export function CallbackPage() {
  const { refetch, user, isLoading } = useAuth()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        await refetch()
      } catch {
        setError('Не удалось установить сессию')
      }
    })()
  }, [refetch])

  if (error) {
    return (
      <Box sx={{ p: 4 }}>
        <Typography color="error">{error}</Typography>
      </Box>
    )
  }

  if (!isLoading && user) {
    return <Navigate to="/" replace />
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        gap: 2,
      }}
    >
      <CircularProgress />
      <Typography color="text.secondary">Загрузка сессии…</Typography>
    </Box>
  )
}
