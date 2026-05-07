import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link as MuiLink,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material'
import { useMutation, useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { ApiError } from '../../api/client'
import { createMap, listMaps } from '../../api/endpoints/maps'
import { usePermissions } from '../../hooks/usePermissions'

export function MapListPage() {
  const qc = useQueryClient()
  const perms = usePermissions()
  const [createOpen, setCreateOpen] = useState(false)
  const [ris, setRis] = useState('1000')
  const [fqdn, setFqdn] = useState('app.example.com')
  const [port, setPort] = useState('443')

  const {
    data,
    isLoading,
    error,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteQuery({
    queryKey: ['maps', 'list'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listMaps({ limit: 50, cursor: pageParam }),
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })

  const rows = data?.pages.flatMap((p) => p.items ?? []) ?? []

  const errMsg =
    error == null
      ? null
      : error instanceof ApiError
        ? `${error.message} (${error.status})`
        : error instanceof Error
          ? error.message
          : String(error)

  const createMut = useMutation({
    mutationFn: () =>
      createMap({
        ris_code: ris,
        fqdn: fqdn.trim(),
        port: Number(port),
      }),
    onSuccess: async (res) => {
      setCreateOpen(false)
      await qc.invalidateQueries({ queryKey: ['maps'] })
      window.location.href = `/maps/${res.id}`
    },
  })

  return (
    <Box>
      <PageHeader
        title="Карты балансировки"
        description="Выберите карту для просмотра версий или создайте новую, если у вас есть права."
        actions={
          perms.canCreateMap ? (
            <Button variant="contained" onClick={() => setCreateOpen(true)}>
              Новая карта
            </Button>
          ) : undefined
        }
      />
      {errMsg && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errMsg}
        </Alert>
      )}
      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Код РИС</TableCell>
              <TableCell>Адрес сервиса (FQDN)</TableCell>
              <TableCell>Порт</TableCell>
              <TableCell>Текущее состояние</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={4}>Загрузка…</TableCell>
              </TableRow>
            )}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} sx={{ border: 0, p: 0 }}>
                  <EmptyState
                    title="Пока нет ни одной карты"
                    description="Когда карты появятся, они отобразятся в этой таблице."
                    action={
                      perms.canCreateMap ? (
                        <Button variant="contained" onClick={() => setCreateOpen(true)}>
                          Создать карту
                        </Button>
                      ) : undefined
                    }
                  />
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.ris_code}</TableCell>
                <TableCell>
                  {row.id != null && row.id !== '' ? (
                    <MuiLink component={Link} to={`/maps/${row.id}`}>
                      {row.fqdn}
                    </MuiLink>
                  ) : (
                    row.fqdn
                  )}
                </TableCell>
                <TableCell>{row.port}</TableCell>
                <TableCell>
                  <StatusBadge status={row.current_status ?? ''} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      {hasNextPage && (
        <Box sx={{ mt: 2 }}>
          <Button
            variant="outlined"
            disabled={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'}
          </Button>
        </Box>
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth>
        <DialogTitle>Новая карта</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {createMut.isError && (
            <Alert severity="error">
              {createMut.error instanceof ApiError
                ? createMut.error.message
                : 'Ошибка'}
            </Alert>
          )}
          <TextField
            label="Код РИС"
            value={ris}
            onChange={(e) => setRis(e.target.value)}
            required
            helperText="Идентификатор системы в учёте"
          />
          <TextField
            label="FQDN сервиса"
            value={fqdn}
            onChange={(e) => setFqdn(e.target.value)}
            required
          />
          <TextField
            label="Порт"
            type="number"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Отмена</Button>
          <Button
            variant="contained"
            disabled={createMut.isPending}
            onClick={() => createMut.mutate()}
          >
            Создать
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
