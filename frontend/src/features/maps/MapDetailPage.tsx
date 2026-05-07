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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { versionStatusLabel } from '../../lib/uiStrings'
import { ApiError } from '../../api/client'
import { createVersion, getMap, listVersions } from '../../api/endpoints/maps'
import { usePermissions } from '../../hooks/usePermissions'

export function MapDetailPage() {
  const { mapId = '' } = useParams<{ mapId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const perms = usePermissions()
  const [diffFrom, setDiffFrom] = useState('')
  const [diffTo, setDiffTo] = useState('')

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

  const forkMut = useMutation({
    mutationFn: (forkFrom: string) => createVersion(mapId, forkFrom),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['maps', mapId] })
      window.location.href = `/maps/${mapId}/edit/${res.id}`
    },
  })

  const newDraftMut = useMutation({
    mutationFn: () => createVersion(mapId),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['maps', mapId] })
      window.location.href = `/maps/${mapId}/edit/${res.id}`
    },
  })

  const err =
    mapQ.error instanceof ApiError
      ? mapQ.error.message
      : mapQ.error instanceof Error
        ? mapQ.error.message
        : null

  const m = mapQ.data
  const versions = verQ.data?.items ?? []
  const sortedVersions = [...versions].sort((a, b) => b.version_number - a.version_number)

  return (
    <Box>
      <PageHeader
        title={m ? `Карта · РИС ${m.ris_code}` : 'Карта'}
        description={
          m ? (
            <>
              {m.fqdn}:{m.port}
            </>
          ) : undefined
        }
      />
      {err && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err}
        </Alert>
      )}
      {perms.canCreateMap && (
        <Box sx={{ mb: 2 }}>
          <Button
            variant="contained"
            size="medium"
            disabled={newDraftMut.isPending}
            onClick={() => newDraftMut.mutate()}
          >
            Новая версия черновика
          </Button>
        </Box>
      )}
      <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
        Сравнить версии
      </Typography>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 2,
            alignItems: 'center',
          }}
        >
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <InputLabel id="map-diff-from">Базовая версия</InputLabel>
            <Select
              labelId="map-diff-from"
              label="Базовая версия"
              value={diffFrom}
              onChange={(e) => setDiffFrom(e.target.value)}
            >
              <MenuItem value="">
                <em>Выберите</em>
              </MenuItem>
              {sortedVersions.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  №{v.version_number} · {versionStatusLabel(v.status)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 220 }}>
            <InputLabel id="map-diff-to">Сравнить с</InputLabel>
            <Select
              labelId="map-diff-to"
              label="Сравнить с"
              value={diffTo}
              onChange={(e) => setDiffTo(e.target.value)}
            >
              <MenuItem value="">
                <em>Выберите</em>
              </MenuItem>
              {sortedVersions.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  №{v.version_number} · {versionStatusLabel(v.status)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button
            variant="outlined"
            disabled={!diffFrom || !diffTo || diffFrom === diffTo}
            onClick={() =>
              navigate(`/maps/${mapId}/diff?from=${diffFrom}&to=${diffTo}`)
            }
          >
            Показать отличия
          </Button>
        </Box>
      </Paper>

      <Typography variant="subtitle1" gutterBottom>
        Версии
      </Typography>
      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Номер</TableCell>
              <TableCell>Статус</TableCell>
              <TableCell>Создана</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {verQ.isLoading && (
              <TableRow>
                <TableCell colSpan={4}>Загрузка…</TableCell>
              </TableRow>
            )}
            {!verQ.isLoading && versions.length === 0 && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Typography color="text.secondary">Версий пока нет.</Typography>
                </TableCell>
              </TableRow>
            )}
            {versions.map((v) => (
              <TableRow key={v.id}>
                <TableCell>{v.version_number}</TableCell>
                <TableCell>
                  <StatusBadge status={v.status} />
                </TableCell>
                <TableCell>{v.created_at}</TableCell>
                <TableCell align="right">
                  <Button
                    component={RouterLink}
                    size="small"
                    to={`/maps/${mapId}/edit/${v.id}`}
                  >
                    Открыть
                  </Button>
                  {v.status === 'needs_rework' && perms.canCreateMap && (
                    <Button
                      size="small"
                      sx={{ ml: 1 }}
                      disabled={forkMut.isPending}
                      onClick={() => forkMut.mutate(v.id)}
                    >
                      Новый черновик
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  )
}
