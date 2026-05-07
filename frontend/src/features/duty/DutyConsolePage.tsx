import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { getDutyInbox } from '../../api/endpoints/duty'
import { applyVersion, isValidWorkTicket, rollbackMap } from '../../api/endpoints/maps'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { usePermissions } from '../../hooks/usePermissions'

type ApplyDialogState = {
  mapId: string
  versionId: string
  ticket: string
}

type RollbackDialogState = {
  mapId: string
  comment: string
}

function formatDate(iso: string): string {
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return iso
  return new Date(ts).toLocaleString()
}

function formatApiError(e: unknown): string {
  if (e instanceof ApiError) return e.message
  if (e instanceof Error) return e.message
  return String(e)
}

export function DutyConsolePage() {
  const qc = useQueryClient()
  const perms = usePermissions()
  const [applyDialog, setApplyDialog] = useState<ApplyDialogState | null>(null)
  const [rollbackDialog, setRollbackDialog] = useState<RollbackDialogState | null>(null)

  const dutyRowsQ = useQuery({
    queryKey: ['duty', 'approved-table'],
    queryFn: async () => getDutyInbox(),
    enabled: perms.canViewDutyConsole && !perms.isLoading,
  })

  const rows = useMemo(
    () =>
      (dutyRowsQ.data?.items ?? []).map((x) => ({
        mapId: x.map_id,
        versionId: x.version_id,
        risCode: x.ris_code,
        fqdn: x.fqdn,
        port: x.port,
        versionNumber: x.version_number,
        status: x.status,
        createdAt: x.submitted_at ?? '',
      })),
    [dutyRowsQ.data?.items],
  )

  const applyMut = useMutation({
    mutationFn: async (p: { mid: string; vid: string; ticket: string }) =>
      applyVersion(p.mid, p.vid, p.ticket),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['duty', 'approved-table'] })
      await qc.invalidateQueries({ queryKey: ['maps', 'list'] })
      setApplyDialog(null)
    },
  })

  const rollbackMut = useMutation({
    mutationFn: async (p: { mid: string; reason: string | null }) =>
      rollbackMap(p.mid, { reason: p.reason }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['duty', 'approved-table'] })
      await qc.invalidateQueries({ queryKey: ['maps', 'list'] })
      setRollbackDialog(null)
    },
  })

  const listErr = dutyRowsQ.error ? formatApiError(dutyRowsQ.error) : null
  const applyTicket = applyDialog?.ticket ?? ''
  const isApplyTicketValid = isValidWorkTicket(applyTicket.trim())

  if (!perms.isLoading && !perms.canViewDutyConsole) {
    return (
      <Box>
        <PageHeader title="Внедрение изменений" />
        <Alert severity="warning">
          Недостаточно прав для раздела внедрения. Нужна роль дежурного или администратора балансировки.
        </Alert>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader
        title="Внедрение изменений"
        description="Согласованные версии, готовые к внедрению. Действия выполняются прямо в строке таблицы."
      />

      {listErr && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {listErr}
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
              <TableCell>Создано</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {dutyRowsQ.isLoading && (
              <TableRow>
                <TableCell colSpan={6}>Загрузка…</TableCell>
              </TableRow>
            )}
            {!dutyRowsQ.isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ border: 0, p: 0 }}>
                  <EmptyState
                    title="Нет версий для внедрения"
                    description="Здесь появятся версии после согласования."
                  />
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => {
              return (
                <TableRow key={`${row.mapId}-${row.versionId}`}>
                  <TableCell>{row.risCode}</TableCell>
                  <TableCell>
                    {row.fqdn}:{row.port}
                  </TableCell>
                  <TableCell>№{row.versionNumber}</TableCell>
                  <TableCell>
                    <StatusBadge status={row.status} />
                  </TableCell>
                  <TableCell>{formatDate(row.createdAt)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="contained"
                      disabled={applyMut.isPending || rollbackMut.isPending}
                      onClick={() =>
                        setApplyDialog({
                          mapId: row.mapId,
                          versionId: row.versionId,
                          ticket: '',
                        })
                      }
                    >
                      Внедрить
                    </Button>
                    <Button
                      size="small"
                      sx={{ ml: 1 }}
                      color="warning"
                      disabled={applyMut.isPending || rollbackMut.isPending}
                      onClick={() =>
                        setRollbackDialog({
                          mapId: row.mapId,
                          comment: '',
                        })
                      }
                    >
                      Откатить
                    </Button>
                    <Button
                      size="small"
                      component={RouterLink}
                      sx={{ ml: 1 }}
                      to={`/maps/${row.mapId}`}
                    >
                      Открыть карту
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Paper>

      {(applyMut.isError || rollbackMut.isError) && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {applyMut.isError ? formatApiError(applyMut.error) : formatApiError(rollbackMut.error)}
        </Alert>
      )}

      <Dialog
        open={applyDialog != null}
        onClose={() => !applyMut.isPending && setApplyDialog(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Внедрить версию</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Номер заявки"
            placeholder="TICKET-0123456789"
            fullWidth
            value={applyTicket}
            onChange={(e) =>
              setApplyDialog((prev) =>
                prev ? { ...prev, ticket: e.target.value } : prev,
              )
            }
            error={Boolean(applyDialog) && applyTicket.trim() !== '' && !isApplyTicketValid}
            helperText="Формат: TICKET-0123456789"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApplyDialog(null)} disabled={applyMut.isPending}>
            Отмена
          </Button>
          <Button
            variant="contained"
            disabled={
              applyMut.isPending ||
              applyDialog == null ||
              !isApplyTicketValid
            }
            onClick={() => {
              if (!applyDialog) return
              applyMut.mutate({
                mid: applyDialog.mapId,
                vid: applyDialog.versionId,
                ticket: applyDialog.ticket.trim(),
              })
            }}
          >
            Внедрить
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={rollbackDialog != null}
        onClose={() => !rollbackMut.isPending && setRollbackDialog(null)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Откатить версию</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Комментарий"
            fullWidth
            value={rollbackDialog?.comment ?? ''}
            onChange={(e) =>
              setRollbackDialog((prev) =>
                prev ? { ...prev, comment: e.target.value } : prev,
              )
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRollbackDialog(null)} disabled={rollbackMut.isPending}>
            Отмена
          </Button>
          <Button
            color="warning"
            variant="contained"
            disabled={rollbackMut.isPending || rollbackDialog == null}
            onClick={() => {
              if (!rollbackDialog) return
              rollbackMut.mutate({
                mid: rollbackDialog.mapId,
                reason: rollbackDialog.comment.trim() || null,
              })
            }}
          >
            Откатить
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
