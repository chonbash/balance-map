import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ApiError } from '../../api/client'
import type { DictionaryItemDto } from '../../api/endpoints/dictionaries'
import {
  createDictionary,
  getDictionaryItems,
  listDictionaries,
  putDictionaryItems,
} from '../../api/endpoints/dictionaries'
import { PageHeader } from '../../components/ui/PageHeader'
import { usePermissions } from '../../hooks/usePermissions'

function createDictionaryItemKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function ensureItemKey(item: DictionaryItemDto): DictionaryItemDto {
  const key = item.key.trim()
  if (key) return item
  return { ...item, key: createDictionaryItemKey() }
}

export function DictionariesPage() {
  const qc = useQueryClient()
  const perms = usePermissions()
  const [selected, setSelected] = useState<string | null>(null)
  const [rows, setRows] = useState<DictionaryItemDto[]>([])
  const [createOpen, setCreateOpen] = useState(false)

  const dictsQ = useQuery({
    queryKey: ['dictionaries'],
    queryFn: listDictionaries,
    staleTime: 60_000,
    enabled: perms.canViewAdmin && !perms.isLoading,
  })

  const itemsQ = useQuery({
    queryKey: ['dictionaries', selected, 'items'],
    queryFn: () => getDictionaryItems(selected!),
    enabled: Boolean(selected),
  })

  useEffect(() => {
    if (itemsQ.data?.items) {
      setRows(itemsQ.data.items.map((r) => ({ ...r })))
    }
  }, [itemsQ.data])

  const saveMut = useMutation({
    mutationFn: async () => {
      const normalizedRows = rows.map(ensureItemKey)
      setRows(normalizedRows)
      await putDictionaryItems(selected!, normalizedRows)
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['dictionaries'] })
      await qc.invalidateQueries({ queryKey: ['dictionaries', selected, 'items'] })
    },
  })

  const createMut = useMutation({
    mutationFn: (body: { code: string; name: string }) => createDictionary(body),
    onSuccess: async (_, variables) => {
      await qc.invalidateQueries({ queryKey: ['dictionaries'] })
      setCreateOpen(false)
      setSelected(variables.code)
    },
  })

  const err =
    dictsQ.error instanceof ApiError
      ? dictsQ.error.message
      : dictsQ.error instanceof Error
        ? dictsQ.error.message
        : null

  const dirty =
    selected &&
    itemsQ.data &&
    JSON.stringify(rows) !== JSON.stringify(itemsQ.data.items)

  if (!perms.isLoading && !perms.canViewAdmin) {
    return (
      <Box>
        <PageHeader title="Справочники" />
        <Alert severity="warning">Раздел доступен только администраторам балансировки.</Alert>
      </Box>
    )
  }

  const list = dictsQ.data?.items ?? []

  return (
    <Box>
      <PageHeader
        title="Справочники"
        description="Наборы значений для полей формы. После правок сохраните изменения — список целиком заменяется новым."
      />

      {err && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err}
        </Alert>
      )}

      <Button variant="contained" sx={{ mb: 2 }} onClick={() => setCreateOpen(true)}>
        Новый справочник
      </Button>

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <Paper sx={{ width: 280, flexShrink: 0 }}>
          <List dense>
            {dictsQ.isLoading && (
              <Typography sx={{ p: 2 }}>Загрузка…</Typography>
            )}
            {list.map((d) => (
              <ListItemButton
                key={d.code}
                selected={selected === d.code}
                onClick={() => setSelected(d.code)}
              >
                <ListItemText
                  primary={d.name}
                  secondary={`${d.code} · v${d.version}`}
                />
              </ListItemButton>
            ))}
          </List>
        </Paper>

        <Box sx={{ flex: 1, minWidth: 320 }}>
          {!selected && (
            <Typography color="text.secondary">Выберите справочник слева.</Typography>
          )}
          {selected && (
            <>
              <Typography variant="subtitle1" gutterBottom>
                {selected}{' '}
                {itemsQ.data && (
                  <Typography component="span" variant="body2" color="text.secondary">
                    (версия {itemsQ.data.dictionary.version})
                  </Typography>
                )}
              </Typography>
              {itemsQ.isLoading && <Typography>Загрузка элементов…</Typography>}
              {itemsQ.data && (
                <>
                  <Box sx={{ mb: 1 }}>
                    <Button
                      size="small"
                      onClick={() =>
                        setRows((r) => [
                          ...r,
                          {
                            key: createDictionaryItemKey(),
                            value: '',
                            sort_order: r.length,
                            is_active: true,
                          },
                        ])
                      }
                    >
                      Добавить строку
                    </Button>
                  </Box>
                  <Paper>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Отображаемое значение</TableCell>
                          <TableCell width={100}>Порядок</TableCell>
                          <TableCell width={100}>Активна</TableCell>
                          <TableCell width={80} />
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((row, idx) => (
                          <TableRow key={idx}>
                            <TableCell>
                              <TextField
                                size="small"
                                fullWidth
                                value={row.value}
                                onChange={(e) =>
                                  setRows((rs) =>
                                    rs.map((x, i) =>
                                      i === idx ? { ...x, value: e.target.value } : x,
                                    ),
                                  )
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                type="number"
                                value={row.sort_order}
                                onChange={(e) =>
                                  setRows((rs) =>
                                    rs.map((x, i) =>
                                      i === idx
                                        ? { ...x, sort_order: Number(e.target.value) }
                                        : x,
                                    ),
                                  )
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                select
                                value={row.is_active ? '1' : '0'}
                                onChange={(e) =>
                                  setRows((rs) =>
                                    rs.map((x, i) =>
                                      i === idx
                                        ? { ...x, is_active: e.target.value === '1' }
                                        : x,
                                    ),
                                  )
                                }
                                SelectProps={{ native: true }}
                              >
                                <option value="1">да</option>
                                <option value="0">нет</option>
                              </TextField>
                            </TableCell>
                            <TableCell>
                              <Button
                                size="small"
                                color="error"
                                onClick={() =>
                                  setRows((rs) => rs.filter((_, i) => i !== idx))
                                }
                              >
                                ×
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Paper>
                  <Box sx={{ mt: 2 }}>
                    <Button
                      variant="contained"
                      disabled={!dirty || saveMut.isPending}
                      onClick={() => saveMut.mutate()}
                    >
                      Сохранить
                    </Button>
                    {saveMut.isError && (
                      <Alert severity="error" sx={{ mt: 1 }}>
                        {saveMut.error instanceof ApiError
                          ? saveMut.error.message
                          : String(saveMut.error)}
                      </Alert>
                    )}
                  </Box>
                </>
              )}
            </>
          )}
        </Box>
      </Box>

      <CreateDictDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={(b) => createMut.mutate(b)}
        error={createMut.error}
        pending={createMut.isPending}
      />
    </Box>
  )
}

function CreateDictDialog(props: {
  open: boolean
  onClose: () => void
  onSubmit: (b: { code: string; name: string }) => void
  error: unknown
  pending: boolean
}) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const errMsg =
    props.error instanceof ApiError
      ? props.error.message
      : props.error instanceof Error
        ? props.error.message
        : null

  return (
    <Dialog open={props.open} onClose={props.onClose} fullWidth maxWidth="xs">
      <DialogTitle>Новый справочник</DialogTitle>
      <DialogContent>
        {errMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errMsg}
          </Alert>
        )}
        <TextField
          autoFocus
          margin="dense"
          label="Код справочника"
          fullWidth
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <TextField
          margin="dense"
          label="Название"
          fullWidth
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose} disabled={props.pending}>
          Отмена
        </Button>
        <Button
          variant="contained"
          disabled={props.pending || !code.trim() || !name.trim()}
          onClick={() => props.onSubmit({ code: code.trim(), name: name.trim() })}
        >
          Создать
        </Button>
      </DialogActions>
    </Dialog>
  )
}
