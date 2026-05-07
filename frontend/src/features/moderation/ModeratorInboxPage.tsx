import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link as RouterLink } from 'react-router-dom'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import {
  approveVersion,
  rejectVersion,
  reworkVersion,
} from '../../api/endpoints/maps'
import { getModerationInbox } from '../../api/endpoints/moderation'
import { usePermissions } from '../../hooks/usePermissions'

function formatSubmitted(iso: string | null): string {
  if (!iso) return '—'
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return iso
  return new Date(t).toLocaleString()
}

function queueAge(iso: string | null): string {
  if (!iso) return '—'
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return '—'
  const diffMs = Date.now() - t
  const m = Math.floor(diffMs / 60000)
  if (m < 1) return '< 1 мин'
  if (m < 60) return `${m} мин`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h} ч`
  const d = Math.floor(h / 24)
  return `${d} д`
}

type DialogTarget = {
  mode: 'reject' | 'rework'
  mapId: string
  versionId: string
}

export function ModeratorInboxPage() {
  const qc = useQueryClient()
  const perms = usePermissions()
  const [dialog, setDialog] = useState<DialogTarget | null>(null)
  const [rejectComment, setRejectComment] = useState('')
  const [reworkText, setReworkText] = useState('')
  const [reworkFieldPath, setReworkFieldPath] = useState('')

  const inboxQ = useQuery({
    queryKey: ['moderation', 'inbox'],
    queryFn: getModerationInbox,
    enabled: perms.canViewInbox && !perms.isLoading,
  })

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ['moderation', 'inbox'] })

  const approveMut = useMutation({
    mutationFn: ({ mapId, versionId }: { mapId: string; versionId: string }) =>
      approveVersion(mapId, versionId),
    onSuccess: () => invalidate(),
  })

  const rejectMut = useMutation({
    mutationFn: ({
      mapId,
      versionId,
      comment,
    }: {
      mapId: string
      versionId: string
      comment?: string | null
    }) => rejectVersion(mapId, versionId, comment),
    onSuccess: () => {
      invalidate()
      setDialog(null)
      setRejectComment('')
    },
  })

  const reworkMut = useMutation({
    mutationFn: ({
      mapId,
      versionId,
      remarks,
    }: {
      mapId: string
      versionId: string
      remarks: { field_path?: string | null; text: string }[]
    }) => reworkVersion(mapId, versionId, remarks),
    onSuccess: () => {
      invalidate()
      setDialog(null)
      setReworkText('')
      setReworkFieldPath('')
    },
  })

  const err =
    inboxQ.error instanceof ApiError
      ? inboxQ.error.message
      : inboxQ.error instanceof Error
        ? inboxQ.error.message
        : null

  const actionErr =
    approveMut.error instanceof ApiError
      ? approveMut.error.message
      : approveMut.error instanceof Error
        ? approveMut.error.message
        : null
  const rejectErr =
    rejectMut.error instanceof ApiError
      ? rejectMut.error.message
      : rejectMut.error instanceof Error
        ? rejectMut.error.message
        : null
  const reworkErr =
    reworkMut.error instanceof ApiError
      ? reworkMut.error.message
      : reworkMut.error instanceof Error
        ? reworkMut.error.message
        : null

  const items = inboxQ.data?.items ?? []
  const busy =
    approveMut.isPending || rejectMut.isPending || reworkMut.isPending

  const openReject = (mapId: string, versionId: string) => {
    setRejectComment('')
    setDialog({ mode: 'reject', mapId, versionId })
  }

  const openRework = (mapId: string, versionId: string) => {
    setReworkText('')
    setReworkFieldPath('')
    setDialog({ mode: 'rework', mapId, versionId })
  }

  const submitReject = () => {
    if (!dialog || dialog.mode !== 'reject') return
    rejectMut.mutate({
      mapId: dialog.mapId,
      versionId: dialog.versionId,
      comment: rejectComment.trim() || null,
    })
  }

  const submitRework = () => {
    if (!dialog || dialog.mode !== 'rework') return
    const text = reworkText.trim()
    if (!text) return
    const fp = reworkFieldPath.trim()
    reworkMut.mutate({
      mapId: dialog.mapId,
      versionId: dialog.versionId,
      remarks: [{ text, field_path: fp || null }],
    })
  }

  if (!perms.isLoading && !perms.canViewInbox) {
    return (
      <Box>
        <PageHeader title="Очередь согласования" />
        <Alert severity="warning">
          Недостаточно прав для просмотра очереди. Обратитесь к администратору.
        </Alert>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader
        title="Очередь согласования"
        description="Версии, отправленные на проверку. Здесь можно согласовать, отклонить или вернуть на доработку."
      />

      {(err || actionErr) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err ?? actionErr}
        </Alert>
      )}

      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>RIS</TableCell>
              <TableCell>Карта</TableCell>
              <TableCell>Версия</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell>Отправлено</TableCell>
              <TableCell>В очереди</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {inboxQ.isLoading && (
              <TableRow>
                <TableCell colSpan={7}>Загрузка…</TableCell>
              </TableRow>
            )}
            {!inboxQ.isLoading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} sx={{ border: 0, p: 0 }}>
                  <EmptyState
                    title="Очередь пуста"
                    description="Новые версии появятся здесь после отправки на согласование."
                  />
                </TableCell>
              </TableRow>
            )}
            {items.map((row) => (
              <TableRow key={`${row.map_id}-${row.version_id}`}>
                <TableCell>{row.ris_code}</TableCell>
                <TableCell>
                  {row.fqdn}:{row.port}
                </TableCell>
                <TableCell>{row.version_number}</TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
                <TableCell>{formatSubmitted(row.submitted_at)}</TableCell>
                <TableCell>{queueAge(row.submitted_at)}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    disabled={busy}
                    onClick={() =>
                      approveMut.mutate({
                        mapId: row.map_id,
                        versionId: row.version_id,
                      })
                    }
                  >
                    Согласовать
                  </Button>
                  <Button
                    size="small"
                    sx={{ ml: 1 }}
                    color="error"
                    disabled={busy}
                    onClick={() => openReject(row.map_id, row.version_id)}
                  >
                    Отклонить
                  </Button>
                  <Button
                    size="small"
                    sx={{ ml: 1 }}
                    disabled={busy}
                    onClick={() => openRework(row.map_id, row.version_id)}
                  >
                    На доработку
                  </Button>
                  <Button
                    size="small"
                    component={RouterLink}
                    sx={{ ml: 1 }}
                    to={`/maps/${row.map_id}`}
                  >
                    Открыть карту
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Dialog
        open={dialog?.mode === 'reject'}
        onClose={() => !rejectMut.isPending && setDialog(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Отклонить версию</DialogTitle>
        <DialogContent>
          {rejectErr && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {rejectErr}
            </Alert>
          )}
          <TextField
            autoFocus
            margin="dense"
            label="Комментарий (необязательно)"
            fullWidth
            multiline
            minRows={3}
            value={rejectComment}
            onChange={(e) => setRejectComment(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={rejectMut.isPending}>
            Отмена
          </Button>
          <Button
            onClick={submitReject}
            color="error"
            variant="contained"
            disabled={rejectMut.isPending}
          >
            Отклонить
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={dialog?.mode === 'rework'}
        onClose={() => !reworkMut.isPending && setDialog(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>На доработку</DialogTitle>
        <DialogContent>
          {reworkErr && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {reworkErr}
            </Alert>
          )}
          <TextField
            margin="dense"
            label="Раздел или поле (если известно)"
            fullWidth
            value={reworkFieldPath}
            onChange={(e) => setReworkFieldPath(e.target.value)}
            helperText="Например, название вкладки или уточнение из формы"
            sx={{ mb: 2 }}
          />
          <TextField
            autoFocus
            required
            margin="dense"
            label="Замечание"
            fullWidth
            multiline
            minRows={4}
            value={reworkText}
            onChange={(e) => setReworkText(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={reworkMut.isPending}>
            Отмена
          </Button>
          <Button
            onClick={submitRework}
            variant="contained"
            disabled={reworkMut.isPending || !reworkText.trim()}
          >
            Отправить
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
