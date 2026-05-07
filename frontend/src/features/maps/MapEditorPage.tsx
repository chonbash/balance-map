import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  ButtonBase,
  Button,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  type ChangeEventHandler,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { listValidationRules } from '../../api/endpoints/validation'
import {
  getMap,
  getVersion,
  importParsedVersion,
  patchVersion,
  submitVersion,
  type VersionDetail,
} from '../../api/endpoints/maps'
import { parseDocxToMapContent } from '../../lib/parseDocxImport'
import { validateTzForm } from '../../lib/tzSchema'
import { validateContentPreview } from '../../lib/validationPreview'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { useAuth } from '../../app/providers/AuthProvider'
import { versionStatusLabel } from '../../lib/uiStrings'
import { MapEditorForm } from './mapEditor/MapEditorForm'
import {
  contentToFormState,
  formStateToApiPayload,
} from './mapEditor/mapContentModel'
import { ResultJsonPanel } from './mapEditor/ResultJsonPanel'

type IssueCategoryKey = 'blocking' | 'critical' | 'warn' | 'info'

const initialExpandedIssues: Record<IssueCategoryKey, boolean> = {
  blocking: false,
  critical: false,
  warn: false,
  info: false,
}

export function MapEditorPage() {
  const { mapId = '', versionId = '' } = useParams<{
    mapId: string
    versionId: string
  }>()
  const qc = useQueryClient()
  const { user } = useAuth()
  const [form, setForm] = useState(() => contentToFormState(null))
  const [baselineJson, setBaselineJson] = useState<Record<string, unknown> | null>(null)
  const [expertMode, setExpertMode] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [importDialog, setImportDialog] = useState<{
    fileName: string
    full: Awaited<ReturnType<typeof parseDocxToMapContent>>
  } | null>(null)
  const [jsonImportDialog, setJsonImportDialog] = useState<{
    fileName: string
    payload: Record<string, unknown>
    snippet: string
  } | null>(null)
  const [stepAutosaveError, setStepAutosaveError] = useState<string | null>(null)
  const [expandedIssues, setExpandedIssues] =
    useState<Record<IssueCategoryKey, boolean>>(initialExpandedIssues)
  const saveSourceRef = useRef<'manual' | 'step'>('manual')
  const flushAfterSaveRef = useRef(false)

  const mapQ = useQuery({
    queryKey: ['maps', mapId],
    queryFn: () => getMap(mapId),
    enabled: Boolean(mapId),
  })

  const vq = useQuery({
    queryKey: ['maps', mapId, 'versions', versionId],
    queryFn: () => getVersion(mapId, versionId),
    enabled: Boolean(mapId && versionId),
  })

  const rulesQ = useQuery({
    queryKey: ['validation-rules'],
    queryFn: listValidationRules,
    staleTime: 60_000,
  })

  useEffect(() => {
    if (vq.data?.content != null) {
      const f = contentToFormState(vq.data.content)
      const today = new Date().toISOString().slice(0, 10)
      const userName = user?.display_name ?? user?.email ?? ''
      if (!f.meta.tzDate) f.meta.tzDate = today
      if (!f.meta.author && userName) f.meta.author = userName
      setForm(f)
      try {
        setBaselineJson(formStateToApiPayload(f))
      } catch {
        setBaselineJson(null)
      }
    }
  }, [vq.data, user?.display_name, user?.email])

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const userName = user?.display_name ?? user?.email ?? ''
    if (!form.meta.tzDate || (!form.meta.author && userName)) {
      setForm((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          tzDate: prev.meta.tzDate || today,
          author: prev.meta.author || userName,
        },
      }))
    }
  }, [form.meta.author, form.meta.tzDate, user?.display_name, user?.email])

  const status = vq.data?.status ?? ''
  const isDraft = status === 'draft'

  const parsedContent = useMemo((): Record<string, unknown> | null => {
    try {
      return formStateToApiPayload(form)
    } catch {
      return null
    }
  }, [form])

  const tzValidation = useMemo(() => validateTzForm(form), [form])

  const submitPreview = useMemo(() => {
    if (!parsedContent || !rulesQ.data?.items) {
      return null
    }
    return validateContentPreview(rulesQ.data.items, parsedContent, 'submit')
  }, [parsedContent, rulesQ.data?.items])

  const saveMut = useMutation({
    mutationFn: async () => {
      let payload: Record<string, unknown>
      try {
        payload = formStateToApiPayload(form)
      } catch (e) {
        throw new Error(
          e instanceof Error ? e.message : 'Ошибка разбора данных формы',
        )
      }
      const current = qc.getQueryData<VersionDetail>([
        'maps',
        mapId,
        'versions',
        versionId,
      ])
      const lv = current?.lock_version ?? 0
      return patchVersion(mapId, versionId, {
        content: payload,
        schema_version: current?.schema_version ?? '1',
        lock_version: lv,
      })
    },
    onSuccess: async () => {
      setParseError(null)
      setStepAutosaveError(null)
      await qc.invalidateQueries({ queryKey: ['maps', mapId, 'versions', versionId] })
      if (flushAfterSaveRef.current) {
        flushAfterSaveRef.current = false
        saveSourceRef.current = 'step'
        queueMicrotask(() => {
          saveMut.mutate()
        })
      }
    },
    onError: (e: unknown) => {
      if (saveSourceRef.current === 'step') {
        setStepAutosaveError(
          e instanceof Error ? e.message : 'Не удалось сохранить черновик на сервере',
        )
        return
      }
      if (e instanceof Error) {
        setParseError(e.message)
      }
    },
  })

  const saveDraftManual = useCallback(() => {
    setStepAutosaveError(null)
    saveSourceRef.current = 'manual'
    saveMut.mutate()
  }, [saveMut])

  const onStepChange = useCallback(
    (prevStep: number, nextStep: number) => {
      void prevStep
      void nextStep
      if (!isDraft) return
      if (saveMut.isPending) {
        flushAfterSaveRef.current = true
        return
      }
      saveSourceRef.current = 'step'
      saveMut.mutate()
    },
    [isDraft, saveMut],
  )

  const submitMut = useMutation({
    mutationFn: () => submitVersion(mapId, versionId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['maps', mapId] })
    },
  })

  const importMut = useMutation({
    mutationFn: (payload: Awaited<ReturnType<typeof parseDocxToMapContent>>) =>
      importParsedVersion(mapId, versionId, {
        data: formStateToApiPayload(payload.form),
        import_report: payload.import_report,
      }),
    onSuccess: async () => {
      setImportDialog(null)
      await qc.invalidateQueries({ queryKey: ['maps', mapId, 'versions', versionId] })
    },
  })

  const importJsonMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      importParsedVersion(mapId, versionId, {
        data: payload,
        import_report: { source: 'json_file' },
      }),
    onSuccess: async () => {
      if (jsonImportDialog) {
        const nextForm = contentToFormState(jsonImportDialog.payload)
        const today = new Date().toISOString().slice(0, 10)
        const userName = user?.display_name ?? user?.email ?? ''
        if (!nextForm.meta.tzDate) nextForm.meta.tzDate = today
        if (!nextForm.meta.author && userName) nextForm.meta.author = userName
        setForm(nextForm)
      }
      setJsonImportDialog(null)
      await qc.invalidateQueries({ queryKey: ['maps', mapId, 'versions', versionId] })
    },
  })

  const onPickWord: ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !mapQ.data) return
    try {
      const full = await parseDocxToMapContent(file, {
        risCode: mapQ.data.ris_code,
        fqdn: mapQ.data.fqdn,
        port: mapQ.data.port,
      })
      setImportDialog({
        fileName: file.name,
        full,
      })
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Не удалось прочитать .docx',
      )
    }
  }

  const onPickJson: ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const raw = await file.text()
      const parsed = JSON.parse(raw) as unknown
      if (typeof parsed !== 'object' || parsed == null || Array.isArray(parsed)) {
        throw new Error('Ожидается JSON-объект с контентом карты')
      }
      const nextForm = contentToFormState(parsed as Record<string, unknown>)
      const payload = formStateToApiPayload(nextForm)
      const snippet = JSON.stringify(payload, null, 2).slice(0, 3000)
      setJsonImportDialog({
        fileName: file.name,
        payload,
        snippet,
      })
      setParseError(null)
      setStepAutosaveError(null)
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Не удалось импортировать JSON',
      )
    }
  }

  const err =
    vq.error instanceof ApiError
      ? vq.error.message
      : vq.error instanceof Error
        ? vq.error.message
        : null
  const mapErr =
    mapQ.error instanceof ApiError
      ? mapQ.error.message
      : mapQ.error instanceof Error
        ? mapQ.error.message
        : null
  const pageErr = mapErr ?? err
  const isInitialLoading =
    (mapQ.isLoading && !mapQ.data) || (vq.isLoading && !vq.data)
  const showEditorContent = !isInitialLoading && !pageErr

  const mapMeta = mapQ.data
  const remarks = vq.data?.remarks ?? []

  const downloadDraftJson = useCallback(() => {
    let payload: Record<string, unknown>
    try {
      payload = formStateToApiPayload(form)
    } catch {
      if (parsedContent) {
        payload = parsedContent
      } else {
        return
      }
    }
    const ris = mapMeta?.ris_code ?? 'map'
    const pad = (n: number) => String(n).padStart(2, '0')
    const d = new Date()
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
    const name = `draft-${ris}-${versionId || 'version'}-${stamp}.json`
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.rel = 'noopener'
    a.click()
    URL.revokeObjectURL(url)
  }, [form, mapMeta?.ris_code, parsedContent, versionId])

  const importReport = importDialog?.full.import_report as
    | {
        warnings?: string[]
        unmapped_sample?: string[]
        tablesFound?: number
      }
    | undefined

  const issueCounts = useMemo(
    () => ({
      blocking: tzValidation.errors.length + (submitPreview?.block.length ?? 0),
      critical:
        (submitPreview?.crit.length ?? 0) +
        (err ? 1 : 0) +
        (saveMut.isError && saveMut.error instanceof ApiError && !stepAutosaveError ? 1 : 0) +
        (submitMut.isError && submitMut.error instanceof ApiError ? 1 : 0) +
        (importMut.isError && importMut.error instanceof ApiError ? 1 : 0) +
        (importJsonMut.isError && importJsonMut.error instanceof ApiError ? 1 : 0),
      warn:
        remarks.length +
        (stepAutosaveError ? 1 : 0) +
        (parseError ? 1 : 0) +
        (tzValidation.warnings.length > 0 && tzValidation.errors.length === 0
          ? tzValidation.warnings.length
          : 0) +
        (submitPreview?.warn.length ?? 0) +
        (importReport?.warnings?.length ?? 0),
      info: (!isDraft && status ? 1 : 0) + (importReport?.unmapped_sample?.length ?? 0),
    }),
    [
      tzValidation.errors.length,
      submitPreview?.block.length,
      submitPreview?.crit.length,
      submitPreview?.warn.length,
      err,
      saveMut.isError,
      saveMut.error,
      stepAutosaveError,
      submitMut.isError,
      submitMut.error,
      importMut.isError,
      importMut.error,
      importJsonMut.isError,
      importJsonMut.error,
      remarks.length,
      parseError,
      tzValidation.warnings.length,
      importReport?.warnings?.length,
      isDraft,
      status,
      importReport?.unmapped_sample?.length,
    ],
  )

  const hasAnyIssues =
    issueCounts.blocking + issueCounts.critical + issueCounts.warn + issueCounts.info > 0

  const toggleIssueCategory = useCallback((key: IssueCategoryKey) => {
    setExpandedIssues((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const issueLegend = [
    {
      key: 'blocking',
      icon: <LockOutlinedIcon fontSize="small" color="error" />,
      count: issueCounts.blocking,
    },
    {
      key: 'critical',
      icon: <ErrorOutlineIcon fontSize="small" color="error" />,
      count: issueCounts.critical,
    },
    {
      key: 'warn',
      icon: <WarningAmberIcon fontSize="small" color="warning" />,
      count: issueCounts.warn,
    },
    {
      key: 'info',
      icon: <InfoOutlinedIcon fontSize="small" color="info" />,
      count: issueCounts.info,
    },
  ] as const

  return (
    <Box>
      <PageHeader
        title={`Заполнение карты · версия ${vq.data?.version_number ?? '…'}`}
        description={
          mapMeta ? (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
              <span>
                РИС {mapMeta.ris_code} · {mapMeta.fqdn}:{mapMeta.port}
              </span>
              {status ? (
                <>
                  <span>·</span>
                  <span>Статус:</span>
                  <StatusBadge status={status} />
                </>
              ) : null}
            </Box>
          ) : (
            'Загрузка…'
          )
        }
      />
      {isInitialLoading && (
        <Paper variant="outlined" sx={{ mb: 2, p: 3 }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">
              Загружаем данные карты и версии. Форма откроется автоматически.
            </Typography>
          </Stack>
        </Paper>
      )}
      {pageErr && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {pageErr}
        </Alert>
      )}
      {showEditorContent && (
        <>
      {hasAnyIssues && (
        <Paper
          variant="outlined"
          sx={{
            mb: 2,
            px: 2,
            py: 1.5,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            alignItems: 'center',
          }}
        >
          {issueLegend.map((item) => (
            <Box
              key={item.key}
              component={ButtonBase}
              onClick={() => toggleIssueCategory(item.key)}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                minWidth: 44,
                borderRadius: 1,
                px: 0.5,
                py: 0.25,
                opacity: expandedIssues[item.key] ? 1 : 0.85,
              }}
            >
              {item.icon}
              <Typography
                variant="subtitle2"
                color={item.count > 0 ? 'text.primary' : 'text.disabled'}
              >
                {item.count}
              </Typography>
            </Box>
          ))}
        </Paper>
      )}
      <Collapse in={expandedIssues.blocking} unmountOnExit>
        {tzValidation.errors.length > 0 && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Нужно исправить перед отправкой</Typography>
            {tzValidation.errors.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </Alert>
        )}
        {submitPreview && submitPreview.block.length > 0 && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Блокирующие проверки — отправка будет отклонена</Typography>
            {submitPreview.block.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </Alert>
        )}
      </Collapse>
      <Collapse in={expandedIssues.critical} unmountOnExit>
        {submitPreview && submitPreview.crit.length > 0 && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Критические проверки — отправка будет отклонена</Typography>
            {submitPreview.crit.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </Alert>
        )}
        {saveMut.isError &&
          saveMut.error instanceof ApiError &&
          !stepAutosaveError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {saveMut.error.message}
            </Alert>
          )}
        {submitMut.isError && submitMut.error instanceof ApiError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {submitMut.error.message}
            {submitMut.error.details && (
              <Accordion sx={{ mt: 1, bgcolor: 'background.paper' }} disableGutters>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="body2">Подробности для поддержки</Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap' }}>
                    {JSON.stringify(submitMut.error.details, null, 2)}
                  </pre>
                </AccordionDetails>
              </Accordion>
            )}
          </Alert>
        )}
        {importMut.isError && importMut.error instanceof ApiError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {importMut.error.message}
          </Alert>
        )}
        {importJsonMut.isError && importJsonMut.error instanceof ApiError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {importJsonMut.error.message}
          </Alert>
        )}
      </Collapse>
      <Collapse in={expandedIssues.warn} unmountOnExit>
        {remarks.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Замечания по доработке</Typography>
            <List dense disablePadding>
              {remarks.map((r, i) => (
                <ListItem key={i} disableGutters sx={{ display: 'block' }}>
                  <ListItemText
                    primary={r.text}
                    secondary={r.field_path ? `Раздел или поле: ${r.field_path}` : undefined}
                  />
                </ListItem>
              ))}
            </List>
          </Alert>
        )}
        {stepAutosaveError && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={downloadDraftJson}>
                Скачать JSON
              </Button>
            }
          >
            <Typography variant="subtitle2" gutterBottom>
              Автосохранение при смене шага не удалось
            </Typography>
            <Typography variant="body2" sx={{ mb: 0.5 }}>
              Переход выполнен; данные на сервере могут быть неактуальны. Сохраните вручную или
              скачайте JSON.
            </Typography>
            <Typography variant="body2" component="span">
              {stepAutosaveError}
            </Typography>
          </Alert>
        )}
        {parseError && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {parseError}
          </Alert>
        )}
        {tzValidation.warnings.length > 0 && tzValidation.errors.length === 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Рекомендации по заполнению</Typography>
            {tzValidation.warnings.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </Alert>
        )}
        {submitPreview && submitPreview.warn.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">Обратите внимание перед отправкой</Typography>
            {submitPreview.warn.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </Alert>
        )}
      </Collapse>
      <Collapse in={expandedIssues.info} unmountOnExit>
        {!isDraft && status && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Редактирование доступно только в черновике. Сейчас:{' '}
            <strong>{versionStatusLabel(status)}</strong>. Откройте новую версию или дождитесь
            возврата в доработку.
          </Alert>
        )}
        {importReport?.unmapped_sample && importReport.unmapped_sample.length > 0 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            <Typography variant="subtitle2">
              Примеры строк, не сопоставленных автоматически (первые{' '}
              {importReport.unmapped_sample.length})
            </Typography>
            <List dense disablePadding>
              {importReport.unmapped_sample.map((u) => (
                <ListItem key={u} disableGutters sx={{ display: 'block', fontSize: 12 }}>
                  {u}
                </ListItem>
              ))}
            </List>
          </Alert>
        )}
      </Collapse>

      <MapEditorForm
        value={form}
        onChange={setForm}
        disabled={!isDraft}
        expertMode={expertMode}
        onExpertModeChange={setExpertMode}
        onStepChange={onStepChange}
      />

      <Stack direction="row" spacing={2} sx={{ mt: 3 }} flexWrap="wrap" useFlexGap>
        <Button
          variant="contained"
          disabled={!isDraft || saveMut.isPending}
          onClick={saveDraftManual}
        >
          Сохранить
        </Button>
        <Button
          color="secondary"
          disabled={!isDraft || submitMut.isPending}
          onClick={() => submitMut.mutate()}
        >
          Отправить на согласование
        </Button>
        <Button
          component="label"
          variant="outlined"
          disabled={!isDraft || !mapMeta || importMut.isPending}
        >
          Импорт из Word (.docx)
          <input
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            onChange={onPickWord}
          />
        </Button>
        <Button
          component="label"
          variant="outlined"
          disabled={!isDraft || importJsonMut.isPending}
        >
          Импорт из JSON (.json)
          <input type="file" accept=".json,application/json" hidden onChange={onPickJson} />
        </Button>
      </Stack>

      {parsedContent && (
        <ResultJsonPanel payload={parsedContent} baseline={baselineJson} />
      )}

      {submitMut.isSuccess && (
        <Alert severity="success" sx={{ mt: 2 }}>
          Версия отправлена на согласование.
        </Alert>
      )}
        </>
      )}

      <Dialog
        open={importDialog != null}
        onClose={() => !importMut.isPending && setImportDialog(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Импорт из Word: {importDialog?.fileName}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Данные сопоставлены с полями формы (эвристики по таблицам и тексту). После
            подтверждения проверьте вкладки редактора и при необходимости дозаполните поля
            вручную.
          </Typography>
          {importReport?.tablesFound != null && (
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              Найдено таблиц: {importReport.tablesFound}
            </Typography>
          )}
          {importReport?.warnings && importReport.warnings.length > 0 && (
            <Alert severity="warning" sx={{ mb: 1 }}>
              <Typography variant="subtitle2">Предупреждения импорта</Typography>
              <List dense disablePadding>
                {importReport.warnings.map((w) => (
                  <ListItem key={w} disableGutters sx={{ display: 'block' }}>
                    {w}
                  </ListItem>
                ))}
              </List>
            </Alert>
          )}
          {importReport?.unmapped_sample && importReport.unmapped_sample.length > 0 && (
            <Alert severity="info" sx={{ mb: 1 }}>
              <Typography variant="subtitle2">
                Примеры строк, не сопоставленных автоматически (первые{' '}
                {importReport.unmapped_sample.length})
              </Typography>
              <List dense disablePadding>
                {importReport.unmapped_sample.map((u) => (
                  <ListItem key={u} disableGutters sx={{ display: 'block', fontSize: 12 }}>
                    {u}
                  </ListItem>
                ))}
              </List>
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportDialog(null)} disabled={importMut.isPending}>
            Отмена
          </Button>
          <Button
            variant="contained"
            disabled={importMut.isPending}
            onClick={() => importDialog && importMut.mutate(importDialog.full)}
          >
            Записать в черновик
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={jsonImportDialog != null}
        onClose={() => !importJsonMut.isPending && setJsonImportDialog(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Импорт из JSON: {jsonImportDialog?.fileName}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Проверьте содержимое и подтвердите запись в серверный черновик.
          </Typography>
          <Typography variant="subtitle2" sx={{ mt: 1, mb: 0.5 }}>
            Превью JSON (фрагмент)
          </Typography>
          <TextField
            fullWidth
            multiline
            minRows={10}
            value={jsonImportDialog?.snippet ?? ''}
            InputProps={{ readOnly: true }}
            sx={{ fontFamily: 'monospace', fontSize: 12 }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setJsonImportDialog(null)}
            disabled={importJsonMut.isPending}
          >
            Отмена
          </Button>
          <Button
            variant="contained"
            disabled={importJsonMut.isPending || !jsonImportDialog}
            onClick={() =>
              jsonImportDialog && importJsonMut.mutate(jsonImportDialog.payload)
            }
          >
            Записать в черновик
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
