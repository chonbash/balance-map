import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { ApiError } from '../../api/client'
import { listAuditLogs } from '../../api/endpoints/audit'
import { usePermissions } from '../../hooks/usePermissions'

function payloadPreview(p: unknown): string {
  if (p == null) return '—'
  try {
    const s = JSON.stringify(p)
    return s.length > 120 ? `${s.slice(0, 120)}…` : s
  } catch {
    return '…'
  }
}

export function AuditLogPage() {
  const perms = usePermissions()
  const [limit, setLimit] = useState(100)
  const [actionFilter, setActionFilter] = useState('')
  const [detailOpen, setDetailOpen] = useState<{ title: string; body: string } | null>(null)

  const auditQ = useQuery({
    queryKey: ['audit', 'list', limit, actionFilter.trim()],
    queryFn: () =>
      listAuditLogs({
        limit,
        action: actionFilter.trim() || undefined,
      }),
    enabled: perms.canViewAudit && !perms.isLoading,
  })

  const err =
    auditQ.error instanceof ApiError
      ? auditQ.error.message
      : auditQ.error instanceof Error
        ? auditQ.error.message
        : null

  if (!perms.isLoading && !perms.canViewAudit) {
    return (
      <Box>
        <PageHeader title="Журнал событий" />
        <Alert severity="warning">
          Недостаточно прав для просмотра журнала. Обратитесь к администратору.
        </Alert>
      </Box>
    )
  }

  const items = auditQ.data?.items ?? []

  return (
    <Box>
      <PageHeader
        title="Журнал событий"
        description="История важных действий: создание карт, отправка на согласование, внедрение и другие операции."
      />

      {err && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err}
        </Alert>
      )}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2, alignItems: 'center' }}>
        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel id="audit-limit">Записей</InputLabel>
          <Select
            labelId="audit-limit"
            label="Записей"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            <MenuItem value={50}>50</MenuItem>
            <MenuItem value={100}>100</MenuItem>
            <MenuItem value={200}>200</MenuItem>
            <MenuItem value={500}>500</MenuItem>
          </Select>
        </FormControl>
        <TextField
          size="small"
          label="Фильтр по типу действия"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="например version.submit"
          helperText="Техническое имя операции — по необходимости"
        />
        <Button variant="outlined" onClick={() => auditQ.refetch()} disabled={auditQ.isFetching}>
          Обновить
        </Button>
      </Box>

      <Paper sx={{ overflow: 'auto' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Время (UTC)</TableCell>
              <TableCell>Кто</TableCell>
              <TableCell>Действие</TableCell>
              <TableCell>Тип объекта</TableCell>
              <TableCell>Объект</TableCell>
              <TableCell>Дополнительно</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {auditQ.isLoading && (
              <TableRow>
                <TableCell colSpan={6}>Загрузка…</TableCell>
              </TableRow>
            )}
            {!auditQ.isLoading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ border: 0, p: 0 }}>
                  <EmptyState title="Записей нет" description="События появятся после операций в системе." />
                </TableCell>
              </TableRow>
            )}
            {items.map((row) => (
              <TableRow key={row.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{row.ts}</TableCell>
                <TableCell>
                  <code>{row.actor_id}</code>
                </TableCell>
                <TableCell>{row.action}</TableCell>
                <TableCell>{row.entity_type}</TableCell>
                <TableCell>
                  <code>{row.entity_id}</code>
                </TableCell>
                <TableCell
                  sx={{ maxWidth: 280, fontSize: 12, fontFamily: 'monospace', cursor: row.payload != null ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (row.payload == null) return
                    setDetailOpen({
                      title: 'Дополнительные данные',
                      body: JSON.stringify(row.payload, null, 2),
                    })
                  }}
                  title={row.payload != null ? 'Нажмите, чтобы открыть полностью' : undefined}
                >
                  {payloadPreview(row.payload)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Dialog open={detailOpen != null} onClose={() => setDetailOpen(null)} fullWidth maxWidth="md">
        <DialogTitle>{detailOpen?.title}</DialogTitle>
        <DialogContent>
          <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>{detailOpen?.body}</pre>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(null)}>Закрыть</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
