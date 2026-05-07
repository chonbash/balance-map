import {
  Alert,
  Box,
  Button,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { ApiError } from '../../api/client'
import * as authApi from '../../api/endpoints/auth'
import { useAuth } from '../../app/providers/AuthProvider'

const DEV_EMAILS = [
  { value: 'app@example.com', label: 'app_admin (RIS 1000)' },
  { value: 'balancing@example.com', label: 'balancing_admin' },
  { value: 'mod@example.com', label: 'moderator' },
  { value: 'duty@example.com', label: 'duty_admin (RIS 1000)' },
]

export function LoginPage() {
  const qc = useQueryClient()
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [email, setEmail] = useState(DEV_EMAILS[0].value)
  const [formError, setFormError] = useState<string | null>(null)

  const loginMut = useMutation({
    mutationFn: (e: string) => authApi.devLogin(e),
    onSuccess: async () => {
      await qc.refetchQueries({ queryKey: ['auth', 'me'] })
    },
    onError: (err: unknown) => {
      if (err instanceof ApiError) {
        setFormError(`${err.message} (${err.code ?? err.status})`)
      } else {
        setFormError('Ошибка входа')
      }
    },
  })

  useEffect(() => {
    document.title = 'Вход — Карты балансировки'
  }, [])

  if (isLoading) {
    return null
  }
  if (user) {
    return <Navigate to={from} replace />
  }

  return (
    <Box
      component="form"
      onSubmit={(ev) => {
        ev.preventDefault()
        setFormError(null)
        loginMut.mutate(email.trim())
      }}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'center',
        maxWidth: 420,
        mx: 'auto',
        minHeight: '100vh',
        gap: 2,
        p: 2,
      }}
    >
      <Typography variant="h5" textAlign="center">
        Карты балансировки
      </Typography>
      <Typography color="text.secondary" textAlign="center" variant="body2">
        Тестовый вход: выберите пользователя из списка. В промышленной среде используется корпоративная
        авторизация.
      </Typography>
      {formError && <Alert severity="error">{formError}</Alert>}
      <TextField
        select
        label="Тестовый пользователь"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        fullWidth
      >
        {DEV_EMAILS.map((o) => (
          <MenuItem key={o.value} value={o.value}>
            {o.label} — {o.value}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="Или введите email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        fullWidth
        autoComplete="username"
      />
      <Button
        type="submit"
        variant="contained"
        size="large"
        disabled={loginMut.isPending}
      >
        {loginMut.isPending ? 'Вход…' : 'Войти'}
      </Button>
    </Box>
  )
}
