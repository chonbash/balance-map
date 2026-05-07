import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormGroup,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import type { RuleCreateBody, ValidationRuleDto } from '../../api/endpoints/validation'
import {
  createValidationRule,
  listValidationRules,
  patchValidationRule,
  testValidationRule,
} from '../../api/endpoints/validation'
import { PageHeader } from '../../components/ui/PageHeader'
import { usePermissions } from '../../hooks/usePermissions'
import {
  ruleSeverityLabels,
  ruleTypeLabels,
  workflowPhaseLabels,
} from '../../lib/uiStrings'

const PHASES = ['edit', 'submit', 'approve', 'apply'] as const
const RULE_TYPES = ['required', 'regex', 'range'] as const
const SEVERITIES = ['block', 'crit', 'warn'] as const

function appliesAtFromCheckboxes(
  m: Record<(typeof PHASES)[number], boolean>,
): string[] {
  return PHASES.filter((p) => m[p])
}

export function ValidationRulesPage() {
  const qc = useQueryClient()
  const perms = usePermissions()
  const [createOpen, setCreateOpen] = useState(false)
  const [editRule, setEditRule] = useState<ValidationRuleDto | null>(null)
  const [testRule, setTestRule] = useState<ValidationRuleDto | null>(null)

  const rulesQ = useQuery({
    queryKey: ['validation-rules'],
    queryFn: listValidationRules,
    staleTime: 60_000,
    enabled: perms.canViewAdmin && !perms.isLoading,
  })

  const patchMut = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string
      body: Parameters<typeof patchValidationRule>[1]
    }) => patchValidationRule(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['validation-rules'] }),
  })

  const createMut = useMutation({
    mutationFn: (body: RuleCreateBody) => createValidationRule(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['validation-rules'] })
      setCreateOpen(false)
    },
  })

  const testMut = useMutation({
    mutationFn: ({
      id,
      sample,
      phase,
    }: {
      id: string
      sample: Record<string, unknown>
      phase: string
    }) => testValidationRule(id, { sample, phase }),
  })

  const err =
    rulesQ.error instanceof ApiError
      ? rulesQ.error.message
      : rulesQ.error instanceof Error
        ? rulesQ.error.message
        : null

  if (!perms.isLoading && !perms.canViewAdmin) {
    return (
      <Box>
        <PageHeader title="Проверки при заполнении" />
        <Alert severity="warning">Раздел доступен только администраторам балансировки.</Alert>
      </Box>
    )
  }

  const items = rulesQ.data?.items ?? []

  return (
    <Box>
      <PageHeader
        title="Проверки при заполнении"
        description="Правила, которые подсказывают или блокируют отправку карты на согласование. Подробности форматов — в документации проекта."
      />

      {err && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {err}
        </Alert>
      )}

      <Button variant="contained" sx={{ mb: 2 }} onClick={() => setCreateOpen(true)}>
        Создать правило
      </Button>

      <Paper>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Код</TableCell>
              <TableCell>Название</TableCell>
              <TableCell>Тип</TableCell>
              <TableCell>Влияние</TableCell>
              <TableCell>Приоритет</TableCell>
              <TableCell>Включено</TableCell>
              <TableCell>Когда проверять</TableCell>
              <TableCell align="right">Действия</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rulesQ.isLoading && (
              <TableRow>
                <TableCell colSpan={8}>Загрузка…</TableCell>
              </TableRow>
            )}
            {items.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <code>{r.code}</code>
                </TableCell>
                <TableCell>{r.name}</TableCell>
                <TableCell>{ruleTypeLabels[r.type] ?? r.type}</TableCell>
                <TableCell>{ruleSeverityLabels[r.severity] ?? r.severity}</TableCell>
                <TableCell>{r.priority}</TableCell>
                <TableCell>
                  <Switch
                    size="small"
                    checked={r.is_active}
                    onChange={(_, c) =>
                      patchMut.mutate({ id: r.id, body: { is_active: c } })
                    }
                    disabled={patchMut.isPending}
                  />
                </TableCell>
                <TableCell sx={{ maxWidth: 220, fontSize: 12 }}>
                  {r.applies_at.map((p) => workflowPhaseLabels[p] ?? p).join(', ')}
                </TableCell>
                <TableCell align="right">
                  <Button size="small" onClick={() => setEditRule(r)}>
                    Изменить
                  </Button>
                  <Button size="small" sx={{ ml: 1 }} onClick={() => setTestRule(r)}>
                    Тест
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <CreateRuleDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={(b) => createMut.mutate(b)}
        error={createMut.error}
        pending={createMut.isPending}
      />

      {editRule && (
        <EditRuleDialog
          rule={editRule}
          onClose={() => setEditRule(null)}
          onSave={(body) =>
            patchMut.mutate(
              { id: editRule.id, body },
              { onSuccess: () => setEditRule(null) },
            )
          }
          error={patchMut.error}
          pending={patchMut.isPending}
        />
      )}

      {testRule && (
        <TestRuleDialog
          rule={testRule}
          onClose={() => {
            setTestRule(null)
            testMut.reset()
          }}
          onRun={async (sample, phase) => {
            await testMut.mutateAsync({ id: testRule.id, sample, phase })
          }}
          result={testMut.data?.matched_message}
          error={testMut.error}
          pending={testMut.isPending}
        />
      )}
    </Box>
  )
}

function CreateRuleDialog(props: {
  open: boolean
  onClose: () => void
  onSubmit: (b: RuleCreateBody) => void
  error: unknown
  pending: boolean
}) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<string>('required')
  const [severity, setSeverity] = useState<string>('block')
  const [priority, setPriority] = useState(10)
  const [configText, setConfigText] = useState('{"path": "/meta/risCode"}')
  const [phaseMap, setPhaseMap] = useState<Record<string, boolean>>({
    edit: false,
    submit: true,
    approve: true,
    apply: true,
  })

  const errMsg =
    props.error instanceof ApiError
      ? props.error.message
      : props.error instanceof Error
        ? props.error.message
        : null

  const submit = () => {
    let config: Record<string, unknown>
    try {
      config = JSON.parse(configText) as Record<string, unknown>
    } catch {
      return
    }
    props.onSubmit({
      code: code.trim(),
      name: name.trim(),
      type,
      severity,
      config,
      applies_at: appliesAtFromCheckboxes(phaseMap as Record<(typeof PHASES)[number], boolean>),
      is_active: true,
      priority,
    })
  }

  return (
    <Dialog open={props.open} onClose={props.onClose} fullWidth maxWidth="sm">
      <DialogTitle>Новое правило</DialogTitle>
      <DialogContent>
        {errMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errMsg}
          </Alert>
        )}
        <TextField
          margin="dense"
          label="Код"
          fullWidth
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <TextField
          margin="dense"
          label="Имя"
          fullWidth
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <FormControl fullWidth margin="dense" size="small">
          <InputLabel>Тип</InputLabel>
          <Select
            label="Тип"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {RULE_TYPES.map((t) => (
              <MenuItem key={t} value={t}>
                {ruleTypeLabels[t] ?? t}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl fullWidth margin="dense" size="small">
          <InputLabel>Влияние</InputLabel>
          <Select
            label="Влияние"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            {SEVERITIES.map((s) => (
              <MenuItem key={s} value={s}>
                {ruleSeverityLabels[s] ?? s}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          margin="dense"
          label="Приоритет"
          type="number"
          fullWidth
          value={priority}
          onChange={(e) => setPriority(Number(e.target.value))}
        />
        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          Когда проверять
        </Typography>
        <FormGroup>
          {PHASES.map((p) => (
            <FormControlLabel
              key={p}
              control={
                <Checkbox
                  checked={Boolean(phaseMap[p])}
                  onChange={(e) =>
                    setPhaseMap((m) => ({ ...m, [p]: e.target.checked }))
                  }
                />
              }
              label={workflowPhaseLabels[p] ?? p}
            />
          ))}
        </FormGroup>
        <TextField
          margin="dense"
          label="Настройки (JSON, для специалистов)"
          fullWidth
          multiline
          minRows={4}
          value={configText}
          onChange={(e) => setConfigText(e.target.value)}
          sx={{ fontFamily: 'monospace' }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose} disabled={props.pending}>
          Отмена
        </Button>
        <Button variant="contained" onClick={submit} disabled={props.pending}>
          Создать
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function EditRuleDialog(props: {
  rule: ValidationRuleDto
  onClose: () => void
  onSave: (body: Parameters<typeof patchValidationRule>[1]) => void
  error: unknown
  pending: boolean
}) {
  const { rule } = props
  const [name, setName] = useState(rule.name)
  const [priority, setPriority] = useState(rule.priority)
  const [configText, setConfigText] = useState(JSON.stringify(rule.config, null, 2))
  const [phaseMap, setPhaseMap] = useState<Record<string, boolean>>(() => {
    const m: Record<string, boolean> = {}
    for (const p of PHASES) {
      m[p] = rule.applies_at.includes(p)
    }
    return m
  })

  const errMsg =
    props.error instanceof ApiError
      ? props.error.message
      : props.error instanceof Error
        ? props.error.message
        : null

  const save = () => {
    let config: Record<string, unknown>
    try {
      config = JSON.parse(configText) as Record<string, unknown>
    } catch {
      return
    }
    props.onSave({
      name: name.trim(),
      priority,
      config,
      applies_at: appliesAtFromCheckboxes(phaseMap as Record<(typeof PHASES)[number], boolean>),
    })
  }

  return (
    <Dialog open onClose={props.onClose} fullWidth maxWidth="sm">
      <DialogTitle>Правило {rule.code}</DialogTitle>
      <DialogContent>
        {errMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errMsg}
          </Alert>
        )}
        <TextField
          margin="dense"
          label="Имя"
          fullWidth
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          margin="dense"
          label="Приоритет"
          type="number"
          fullWidth
          value={priority}
          onChange={(e) => setPriority(Number(e.target.value))}
        />
        <Typography variant="subtitle2" sx={{ mt: 1 }}>
          Когда проверять
        </Typography>
        <FormGroup>
          {PHASES.map((p) => (
            <FormControlLabel
              key={p}
              control={
                <Checkbox
                  checked={Boolean(phaseMap[p])}
                  onChange={(e) =>
                    setPhaseMap((m) => ({ ...m, [p]: e.target.checked }))
                  }
                />
              }
              label={workflowPhaseLabels[p] ?? p}
            />
          ))}
        </FormGroup>
        <TextField
          margin="dense"
          label="Настройки (JSON, для специалистов)"
          fullWidth
          multiline
          minRows={6}
          value={configText}
          onChange={(e) => setConfigText(e.target.value)}
          sx={{ fontFamily: 'monospace' }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose} disabled={props.pending}>
          Отмена
        </Button>
        <Button variant="contained" onClick={save} disabled={props.pending}>
          Сохранить
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function TestRuleDialog(props: {
  rule: ValidationRuleDto
  onClose: () => void
  onRun: (sample: Record<string, unknown>, phase: string) => Promise<void>
  result: string | null | undefined
  error: unknown
  pending: boolean
}) {
  const [sampleText, setSampleText] = useState(
    '{\n  "meta": { "risCode": "1000" }\n}',
  )
  const [phase, setPhase] = useState('submit')

  const errMsg =
    props.error instanceof ApiError
      ? props.error.message
      : props.error instanceof Error
        ? props.error.message
        : null

  const run = async () => {
    let sample: Record<string, unknown>
    try {
      sample = JSON.parse(sampleText) as Record<string, unknown>
    } catch {
      return
    }
    await props.onRun(sample, phase)
  }

  return (
    <Dialog open onClose={props.onClose} fullWidth maxWidth="sm">
      <DialogTitle>Тест: {props.rule.code}</DialogTitle>
      <DialogContent>
        {errMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errMsg}
          </Alert>
        )}
        <FormControl fullWidth margin="dense" size="small" sx={{ mb: 2 }}>
          <InputLabel>Этап проверки</InputLabel>
          <Select
            label="Этап проверки"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          >
            {PHASES.map((p) => (
              <MenuItem key={p} value={p}>
                {workflowPhaseLabels[p] ?? p}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          label="Пример данных карты (JSON)"
          fullWidth
          multiline
          minRows={8}
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          sx={{ fontFamily: 'monospace' }}
        />
        {props.result !== undefined && (
          <Alert severity={props.result ? 'warning' : 'success'} sx={{ mt: 2 }}>
            {props.result
              ? `Сработало: ${props.result}`
              : 'Правило не сработало для этого примера'}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose} disabled={props.pending}>
          Закрыть
        </Button>
        <Button variant="contained" onClick={() => void run()} disabled={props.pending}>
          Запустить
        </Button>
      </DialogActions>
    </Dialog>
  )
}
