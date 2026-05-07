import {
  Alert,
  Box,
  Button,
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
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link as RouterLink, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { ApiError } from '../../api/client'
import { getMap, getVersionDiff, listVersions } from '../../api/endpoints/maps'
import { diffChangeKindLabel, versionStatusLabel } from '../../lib/uiStrings'

function preview(v: unknown, pretty = false): string {
  if (v === undefined) return ''
  try {
    return JSON.stringify(v, null, pretty ? 2 : 0)
  } catch {
    return String(v)
  }
}

export function VersionDiffPage() {
  const { mapId = '' } = useParams<{ mapId: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const fromQ = searchParams.get('from') ?? ''
  const toQ = searchParams.get('to') ?? ''
  const [draftFrom, setDraftFrom] = useState(fromQ)
  const [draftTo, setDraftTo] = useState(toQ)

  useEffect(() => {
    setDraftFrom(fromQ)
    setDraftTo(toQ)
  }, [fromQ, toQ])

  const mapQ = useQuery({
    queryKey: ['maps', mapId],
    queryFn: () => getMap(mapId),
    enabled: Boolean(mapId),
  })

  const verQ = useQuery({
    queryKey: ['maps', mapId, 'versions'],
    queryFn: () => listVersions(mapId),
    enabled: Boolean(mapId),
  })

  const diffQ = useQuery({
    queryKey: ['maps', mapId, 'diff', fromQ, toQ],
    queryFn: () => getVersionDiff(mapId, fromQ, toQ),
    enabled: Boolean(mapId && fromQ && toQ && fromQ !== toQ),
  })

  const versionOptions = useMemo(
    () =>
      [...(verQ.data?.items ?? [])].sort((a, b) => b.version_number - a.version_number),
    [verQ.data],
  )

  const err =
    diffQ.error instanceof ApiError
      ? diffQ.error.message
      : diffQ.error instanceof Error
        ? diffQ.error.message
        : null

  const applySelectionToUrl = () => {
    if (!draftFrom || !draftTo || draftFrom === draftTo) {
      return
    }
    if (draftFrom === fromQ && draftTo === toQ) {
      void diffQ.refetch()
      return
    }
    setSearchParams({ from: draftFrom, to: draftTo })
  }

  const currentApplied = mapQ.data?.current_applied_version_id

  return (
    <Box>
      <PageHeader
        title="Отличия между версиями"
        description="Выберите две версии одной карты, чтобы увидеть список изменений полей."
      />
      {mapId && (
        <Typography sx={{ mb: 2 }}>
          <Button component={RouterLink} size="small" to={`/maps/${mapId}`}>
            ← К карте
          </Button>
        </Typography>
      )}

      <Paper sx={{ p: 2, mb: 2 }}>
        <Typography variant="subtitle2" gutterBottom>
          Выбор версий
        </Typography>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 2,
            alignItems: 'center',
          }}
        >
          <FormControl size="small" sx={{ minWidth: 240 }}>
            <InputLabel id="diff-from-label">Старая версия</InputLabel>
            <Select
              labelId="diff-from-label"
              label="Старая версия"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
            >
              <MenuItem value="">
                <em>Не выбрано</em>
              </MenuItem>
              {versionOptions.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  №{v.version_number} · {versionStatusLabel(v.status)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 240 }}>
            <InputLabel id="diff-to-label">Новая версия</InputLabel>
            <Select
              labelId="diff-to-label"
              label="Новая версия"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
            >
              <MenuItem value="">
                <em>Не выбрано</em>
              </MenuItem>
              {versionOptions.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  №{v.version_number} · {versionStatusLabel(v.status)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button variant="contained" onClick={applySelectionToUrl}>
            {draftFrom && draftTo && draftFrom === fromQ && draftTo === toQ ? 'Обновить' : 'Показать'}
          </Button>
        </Box>
        {currentApplied && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            Сейчас внедрена версия с идентификатором {currentApplied.slice(0, 8)}… — её можно
            выбрать как «старую» для сравнения.
          </Typography>
        )}
      </Paper>

      {!fromQ || !toQ ? (
        <Typography color="text.secondary">
          Выберите обе версии и нажмите «Показать».
        </Typography>
      ) : fromQ === toQ ? (
        <Alert severity="warning">Нужны две разные версии.</Alert>
      ) : (
        <>
          {err && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {err}
            </Alert>
          )}
          {diffQ.isLoading && <Typography>Загрузка…</Typography>}
          {diffQ.data && (
            <>
              <Typography variant="body2" sx={{ mb: 1 }}>
                Изменений: {diffQ.data.changes.length}
                {diffQ.data.changes.length >= 500 ? ' (показан лимит ответа)' : ''}
              </Typography>
              <Paper>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Тип</TableCell>
                      <TableCell>Поле</TableCell>
                      <TableCell>Было</TableCell>
                      <TableCell>Стало</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {diffQ.data.changes.map((ch, i) => (
                      <TableRow key={`${ch.path}-${i}`}>
                        <TableCell>{diffChangeKindLabel(ch.kind)}</TableCell>
                        <TableCell>
                          <code style={{ wordBreak: 'break-all' }}>{ch.path}</code>
                        </TableCell>
                        <TableCell
                          sx={{
                            maxWidth: 360,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={preview(ch.valueA)}
                        >
                          {ch.kind === 'added' ? '—' : preview(ch.valueA)}
                        </TableCell>
                        <TableCell
                          sx={{
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                          }}
                          title={preview(ch.valueB, true)}
                        >
                          {ch.kind === 'removed' ? '—' : preview(ch.valueB, true)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Paper>
            </>
          )}
        </>
      )}
    </Box>
  )
}
