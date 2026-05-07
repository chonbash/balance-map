import AddIcon from '@mui/icons-material/Add'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Select,
  Stack,
  Step,
  StepButton,
  Stepper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { getDictionaryItems } from '../../../api/endpoints/dictionaries'
import {
  FUNDING_TYPES,
  MONITOR_TYPES,
  SECURITY_ZONES,
  validateTzForm,
  type TzFormState,
} from '../../../lib/tzSchema'
import {
  emptyMonitorRow,
  emptyPoolRow,
  emptyVsRow,
} from './mapContentModel'

const STEP_LABELS = [
  'Задание',
  'Справочная информация',
  'Параметры балансировки',
  'Параметры балансировки и SSL',
  'Проверки доступности',
  'Пулы серверов',
  'Правила маршрутизации трафика',
  'Правила модификации трафика',
  'Примечания',
] as const

const DATA_CENTER_OPTIONS = [
  { value: 'dc_1', label: 'ЦОД 1' },
  { value: 'dc_2', label: 'ЦОД 2' },
] as const

const CLIENT_PLACEMENT_ZONES = [
  { value: 'corporate_network', label: 'Корпоративная сеть' },
  { value: 'internet', label: 'Интернет' },
  { value: 'corporate_and_internet', label: 'Корпоративная сеть + Интернет' },
] as const

const GSLB_ACTIVITY_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
] as const

const LB_METHOD_FALLBACK_OPTIONS = ['ROUND-ROBIN', 'LEAST-CONNECTIONS', 'RATIO'] as const

type StepSeverity = 'none' | 'warning' | 'error'

const WARNING_FIELD_SX = {
  '& .MuiOutlinedInput-notchedOutline': {
    borderColor: 'warning.main',
  },
  '& .MuiInputLabel-root': {
    color: 'warning.dark',
  },
} as const

const COMPACT_TABLE_HEAD_CELL_SX = {
  py: 0.75,
  px: 1,
  whiteSpace: 'nowrap',
  fontSize: 12,
} as const

const COMPACT_TABLE_BODY_CELL_SX = {
  py: 0.5,
  px: 1,
  verticalAlign: 'top',
} as const

const COMPACT_FIELD_SX = {
  '& .MuiInputBase-input': {
    py: 0.75,
    fontSize: 13,
    lineHeight: 1.25,
  },
} as const

const UNIFIED_FORM_INPUTS_SX = {
  '& .MuiInputLabel-root': {
    fontSize: 13,
    lineHeight: 1.2,
  },
  '& .MuiFormControlLabel-label': {
    fontSize: 13,
    lineHeight: 1.25,
  },
  '& .MuiTypography-body2': {
    fontSize: 13,
    lineHeight: 1.3,
  },
  '& .MuiFormHelperText-root': {
    fontSize: 12,
  },
  '& .MuiInputBase-input': {
    fontSize: 13,
    lineHeight: 1.25,
  },
  '& .MuiInputBase-input.MuiOutlinedInput-input': {
    py: 0.75,
  },
  '& .MuiSelect-select': {
    py: 0.75,
    fontSize: 13,
    lineHeight: 1.25,
  },
} as const

function messageToStepIndex(message: string): number {
  if (
    message.includes('Дата ТЗ') ||
    message.includes('Составитель') ||
    message.includes('Назначение контура') ||
    message.includes('Название системы') ||
    message.includes('Код РИС') ||
    message.includes('FQDN сервиса') ||
    message.startsWith('Порт:') ||
    message.includes('квоты')
  ) return 0
  if (
    message.includes('Email ответственного') ||
    message.includes('Email заместителя')
  ) return 1
  if (
    message.includes('Пиковое число TCP') ||
    message.includes('Виртуальные серверы') ||
    message.startsWith('ВС #')
  ) return 2
  if (message.startsWith('SSL:') || message.includes('Имя cookie')) return 3
  if (message.startsWith('Мониторы:') || message.startsWith('Монитор #')) return 4
  if (message.startsWith('Участники пулов') || message.startsWith('Пул #')) return 5
  if (
    message.includes('маршрутизац') ||
    message.includes('routingRules')
  ) return 6
  if (
    message.includes('модификац') ||
    message.includes('trafficModificationRules')
  ) return 7
  return 8
}

function mergeStepSeverity(current: StepSeverity, next: StepSeverity): StepSeverity {
  if (current === 'error' || next === 'error') return 'error'
  if (current === 'warning' || next === 'warning') return 'warning'
  return 'none'
}

type Props = {
  value: TzFormState
  onChange: (next: TzFormState) => void
  disabled: boolean
  /** Расширенные поля для интеграции (схема API, JSON правил). */
  expertMode: boolean
  onExpertModeChange: (v: boolean) => void
  /** Вызывается при переходе между шагами (вкладками) до смены активного шага. */
  onStepChange?: (prevStep: number, nextStep: number) => void
}

export function MapEditorForm({
  value: s,
  onChange,
  disabled,
  expertMode,
  onExpertModeChange,
  onStepChange,
}: Props) {
  const set = (patch: Partial<TzFormState>) => onChange({ ...s, ...patch })
  const [tab, setTab] = useState(0)
  const maxTab = STEP_LABELS.length - 1

  const goToTab = (next: number) => {
    const clamped = Math.max(0, Math.min(maxTab, next))
    if (clamped === tab) return
    onStepChange?.(tab, clamped)
    setTab(clamped)
  }
  const persistenceMode = useMemo<'none' | 'ip' | 'cookie'>(() => {
    if (s.balancingOptions.persistence.cookie.enabled) return 'cookie'
    if (s.balancingOptions.persistence.ipAddress.enabled) return 'ip'
    return 'none'
  }, [s.balancingOptions.persistence.cookie.enabled, s.balancingOptions.persistence.ipAddress.enabled])
  const observedDataCenterOptions = useMemo(() => {
    const base = DATA_CENTER_OPTIONS.map((o) => o.label)
    const imported = [
      ...s.virtualServers.map((x) => x.dataCenter),
      ...s.pools.members.map((x) => x.dataCenter),
    ]
      .map((x) => x.trim())
      .filter((x) => x.length > 0)
    return Array.from(new Set([...base, ...imported]))
  }, [s.virtualServers, s.pools.members])
  const securityZonesDictQ = useQuery({
    queryKey: ['dictionaries', 'security_zones', 'items'],
    queryFn: () => getDictionaryItems('security_zones'),
    staleTime: 60_000,
  })
  const dataCentersDictQ = useQuery({
    queryKey: ['dictionaries', 'data_centers', 'items'],
    queryFn: () => getDictionaryItems('data_centers'),
    staleTime: 60_000,
  })
  const lbMethodsDictQ = useQuery({
    queryKey: ['dictionaries', 'lb_methods', 'items'],
    queryFn: () => getDictionaryItems('lb_methods'),
    staleTime: 60_000,
  })
  const securityZoneOptions = useMemo(() => {
    const dictItems = securityZonesDictQ.data?.items ?? []
    const activeItems = dictItems
      .filter((item) => item.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => ({ key: item.key, label: item.value }))
    if (activeItems.length > 0) return activeItems
    return Object.entries(SECURITY_ZONES).map(([key, label]) => ({ key, label }))
  }, [securityZonesDictQ.data?.items])
  const dataCenterOptions = useMemo(() => {
    const dictItems = dataCentersDictQ.data?.items ?? []
    const activeItems = dictItems
      .filter((item) => item.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => item.value)
    // Keep imported/manual values visible even if they are absent in active dictionary items.
    const merged = Array.from(new Set([...activeItems, ...observedDataCenterOptions]))
    return merged
  }, [dataCentersDictQ.data?.items, observedDataCenterOptions])
  const lbMethodOptions = useMemo(() => {
    const dictItems = lbMethodsDictQ.data?.items ?? []
    const activeItems = dictItems
      .filter((item) => item.is_active)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((item) => item.value)
    if (activeItems.length > 0) return activeItems
    return [...LB_METHOD_FALLBACK_OPTIONS]
  }, [lbMethodsDictQ.data?.items])
  const monitorNumberOptions = useMemo(() => {
    return Array.from(
      new Set(
        s.monitors.items
          .map((item) => item.monitorNumber)
          .filter((value): value is number => value !== ''),
      ),
    ).sort((a, b) => a - b)
  }, [s.monitors.items])
  const validation = useMemo(() => validateTzForm(s), [s])
  const stepSeverities = useMemo<StepSeverity[]>(() => {
    const out: StepSeverity[] = STEP_LABELS.map(() => 'none')
    validation.errors.forEach((msg) => {
      const idx = messageToStepIndex(msg)
      out[idx] = mergeStepSeverity(out[idx], 'error')
    })
    validation.warnings.forEach((msg) => {
      const idx = messageToStepIndex(msg)
      out[idx] = mergeStepSeverity(out[idx], 'warning')
    })
    return out
  }, [validation.errors, validation.warnings])

  useEffect(() => {
    if (!s.virtualServers.length) return
    let changed = false
    const next = s.virtualServers.map((row) => {
      let rowChanged = false
      let updated = row
      if (row.balancerFqdn !== s.meta.fqdn) {
        updated = { ...updated, balancerFqdn: s.meta.fqdn }
        rowChanged = true
      }
      if (row.balancerPort !== s.meta.port) {
        updated = { ...updated, balancerPort: s.meta.port }
        rowChanged = true
      }
      if (rowChanged) changed = true
      return updated
    })
    if (changed) set({ virtualServers: next })
  },
  // set замыкает актуальный s; не включаем set в deps (новая функция на каждом рендере).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [s.meta.fqdn, s.meta.port, s.virtualServers])

  const requiredMeta = {
    risCode: !s.meta.risCode.trim(),
    fqdn: !s.meta.fqdn.trim(),
    port: s.meta.port === '' || s.meta.port === null,
    tzDate: !s.meta.tzDate.trim(),
    author: !s.meta.author.trim(),
    contourPurpose: !s.meta.contourPurpose.trim(),
    systemName: !s.meta.systemName.trim(),
  }
  const fundingProjectMissing =
    s.meta.funding.type === 'project_quota' && !s.meta.funding.projectQuotaNumber.trim()
  const fundingIsMissing =
    s.meta.funding.type === 'is_quota' && !s.meta.funding.isQuotaNumber.trim()
  const maxTcpWarning =
    s.environment.maxTcpConnectionsPerSecond === '' ||
    s.environment.maxTcpConnectionsPerSecond === null


  return (
    <Box sx={UNIFIED_FORM_INPUTS_SX}>
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Typography variant="subtitle1" gutterBottom>
          Техническое задание на балансировку
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Заполнение по шагам соответствует структуре шаблона Word: реквизиты ТЗ, среда, виртуальные
          серверы, балансировка, мониторы, пулы и правила трафика. Техническая версия схемы API
          остаётся в блоке «Служебный режим» внизу формы (по умолчанию закрыт).
        </Typography>
        <Typography variant="subtitle2" gutterBottom>
          Шаги заполнения
        </Typography>
        <Box sx={{ overflowX: 'auto', mb: 1 }}>
          <Stepper nonLinear activeStep={tab} alternativeLabel sx={{ minWidth: 640 }}>
            {STEP_LABELS.map((label, index) => (
              <Step key={label} completed={false}>
                <StepButton
                  color="inherit"
                  onClick={() => goToTab(index)}
                  disabled={disabled}
                  sx={
                    stepSeverities[index] === 'error'
                      ? {
                          '& .MuiStepLabel-label': { color: 'error.main !important', fontWeight: 600 },
                          '& .MuiSvgIcon-root': { color: 'error.main !important' },
                        }
                      : stepSeverities[index] === 'warning'
                        ? {
                            '& .MuiStepLabel-label': { color: 'warning.main !important', fontWeight: 600 },
                            '& .MuiSvgIcon-root': { color: 'warning.main !important' },
                          }
                        : undefined
                  }
                >
                  {label}
                </StepButton>
              </Step>
            ))}
          </Stepper>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            disabled={disabled || tab <= 0}
            onClick={() => goToTab(tab - 1)}
          >
            Назад
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={disabled || tab >= maxTab}
            onClick={() => goToTab(tab + 1)}
          >
            Далее
          </Button>
        </Stack>
      </Paper>
      <Tabs
        value={tab}
        onChange={(_, v) => goToTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}
      >
        <Tab label="Задание" sx={{ color: stepSeverities[0] === 'error' ? 'error.main' : stepSeverities[0] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Справочная информация" sx={{ color: stepSeverities[1] === 'error' ? 'error.main' : stepSeverities[1] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Параметры балансировки" sx={{ color: stepSeverities[2] === 'error' ? 'error.main' : stepSeverities[2] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Параметры балансировки и SSL" sx={{ color: stepSeverities[3] === 'error' ? 'error.main' : stepSeverities[3] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Мониторы" sx={{ color: stepSeverities[4] === 'error' ? 'error.main' : stepSeverities[4] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Пулы" sx={{ color: stepSeverities[5] === 'error' ? 'error.main' : stepSeverities[5] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Правила маршрутизации трафика" sx={{ color: stepSeverities[6] === 'error' ? 'error.main' : stepSeverities[6] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Правила модификации трафика" sx={{ color: stepSeverities[7] === 'error' ? 'error.main' : stepSeverities[7] === 'warning' ? 'warning.main' : undefined }} />
        <Tab label="Примечания" sx={{ color: stepSeverities[8] === 'error' ? 'error.main' : stepSeverities[8] === 'warning' ? 'warning.main' : undefined }} />
      </Tabs>

      {tab === 0 && (
        <Stack spacing={2}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Задание
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} flexWrap="wrap" useFlexGap>
              <TextField
                size="small"
                required
                label="Код РИС"
                value={s.meta.risCode}
                onChange={(e) =>
                  set({ meta: { ...s.meta, risCode: e.target.value } })
                }
                disabled={disabled}
                error={requiredMeta.risCode}
                helperText={requiredMeta.risCode ? 'Обязательное поле' : undefined}
              />
              <TextField
                size="small"
                required
                label="FQDN сервиса"
                value={s.meta.fqdn}
                onChange={(e) =>
                  set({ meta: { ...s.meta, fqdn: e.target.value } })
                }
                disabled={disabled}
                error={requiredMeta.fqdn}
                helperText={requiredMeta.fqdn ? 'Обязательное поле' : undefined}
                sx={{ minWidth: 260 }}
              />
              <TextField
                size="small"
                required
                label="Порт"
                type="number"
                value={s.meta.port === '' ? '' : s.meta.port}
                onChange={(e) => {
                  const v = e.target.value
                  set({
                    meta: {
                      ...s.meta,
                      port: v === '' ? '' : Number(v),
                    },
                  })
                }}
                disabled={disabled}
                error={requiredMeta.port}
                helperText={requiredMeta.port ? 'Обязательное поле' : undefined}
                sx={{ width: 120 }}
              />
            </Stack>
          </Paper>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Реквизиты технического задания
            </Typography>
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} flexWrap="wrap" useFlexGap>
                <TextField
                  size="small"
                  label="Версия шаблона"
                  value={s.templateVersion}
                  onChange={(e) => set({ templateVersion: e.target.value })}
                  disabled={disabled}
                />
                <TextField
                  size="small"
                  label="Версия ТЗ (версия карты балансировки)"
                  value={s.meta.tzVersion}
                  onChange={(e) =>
                    set({ meta: { ...s.meta, tzVersion: e.target.value } })
                  }
                  disabled={disabled}
                />
                <TextField
                  size="small"
                  required
                  type="date"
                  label="Дата"
                  InputLabelProps={{ shrink: true }}
                  value={s.meta.tzDate}
                  onChange={(e) =>
                    set({ meta: { ...s.meta, tzDate: e.target.value } })
                  }
                  disabled={disabled}
                  error={requiredMeta.tzDate}
                  helperText={
                    requiredMeta.tzDate
                      ? 'Обязательное поле'
                      : 'По умолчанию подставляется сегодняшняя дата'
                  }
                />
              </Stack>
              <TextField
                size="small"
                required
                label="Составитель"
                fullWidth
                value={s.meta.author}
                onChange={(e) =>
                  set({ meta: { ...s.meta, author: e.target.value } })
                }
                disabled={disabled}
                error={requiredMeta.author}
                helperText={
                  requiredMeta.author
                    ? 'Обязательное поле'
                    : 'По умолчанию подставляется текущий пользователь'
                }
              />
              <TextField
                size="small"
                required
                label="Назначение контура"
                fullWidth
                multiline
                minRows={2}
                value={s.meta.contourPurpose}
                onChange={(e) =>
                  set({ meta: { ...s.meta, contourPurpose: e.target.value } })
                }
                disabled={disabled}
                error={requiredMeta.contourPurpose}
                helperText={requiredMeta.contourPurpose ? 'Обязательное поле' : undefined}
              />
              <TextField
                size="small"
                required
                label="Название системы"
                fullWidth
                value={s.meta.systemName}
                onChange={(e) =>
                  set({ meta: { ...s.meta, systemName: e.target.value } })
                }
                disabled={disabled}
                error={requiredMeta.systemName}
                helperText={requiredMeta.systemName ? 'Обязательное поле' : undefined}
              />
              <FormControl size="small" sx={{ minWidth: 280 }}>
                <InputLabel>Источник финансирования</InputLabel>
                <Select
                  label="Источник финансирования"
                  value={s.meta.funding.type}
                  onChange={(e) =>
                    set({
                      meta: {
                        ...s.meta,
                        funding: {
                          ...s.meta.funding,
                          type: e.target.value as TzFormState['meta']['funding']['type'],
                        },
                      },
                    })
                  }
                  disabled={disabled}
                >
                  {Object.entries(FUNDING_TYPES).map(([k, label]) => (
                    <MenuItem key={k} value={k}>
                      {label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {s.meta.funding.type === 'project_quota' && (
                <TextField
                  size="small"
                  required
                  label="Номер квоты проекта"
                  value={s.meta.funding.projectQuotaNumber}
                  onChange={(e) =>
                    set({
                      meta: {
                        ...s.meta,
                        funding: {
                          ...s.meta.funding,
                          projectQuotaNumber: e.target.value,
                        },
                      },
                    })
                  }
                  disabled={disabled}
                  error={fundingProjectMissing}
                  helperText={fundingProjectMissing ? 'Обязательное поле' : undefined}
                />
              )}
              {s.meta.funding.type === 'is_quota' && (
                <TextField
                  size="small"
                  required
                  label="Номер квоты ИС"
                  value={s.meta.funding.isQuotaNumber}
                  onChange={(e) =>
                    set({
                      meta: {
                        ...s.meta,
                        funding: {
                          ...s.meta.funding,
                          isQuotaNumber: e.target.value,
                        },
                      },
                    })
                  }
                  disabled={disabled}
                  error={fundingIsMissing}
                  helperText={fundingIsMissing ? 'Обязательное поле' : undefined}
                />
              )}
            </Stack>
          </Paper>
        </Stack>
      )}

      {tab === 1 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" gutterBottom>
            Справочная информация
          </Typography>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Размещение клиентов</InputLabel>
                <Select
                  label="Размещение клиентов"
                  value={s.environment.clientPlacementZone || ''}
                  onChange={(e) =>
                    set({
                      environment: {
                        ...s.environment,
                        clientPlacementZone: e.target.value,
                      },
                    })
                  }
                  disabled={disabled}
                >
                  {CLIENT_PLACEMENT_ZONES.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Зона безопасности</InputLabel>
                <Select
                  label="Зона безопасности"
                  value={s.environment.balancerSecurityZone || ''}
                  onChange={(e) =>
                    set({
                      environment: {
                        ...s.environment,
                        balancerSecurityZone: e.target.value as TzFormState['environment']['balancerSecurityZone'],
                      },
                    })
                  }
                  disabled={disabled}
                >
                  {securityZoneOptions.map((option) => (
                    <MenuItem key={option.key} value={option.key}>
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Справочник зон:{' '}
              <a
                href={s.environment.securityZonesReferenceUrl}
                target="_blank"
                rel="noreferrer"
              >
                открыть внешний ресурс
              </a>
            </Typography>
            <Typography variant="body2">Ответственный</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                size="small"
                fullWidth
                label="ФИО"
                value={s.environment.owners.primary.fullName}
                onChange={(e) =>
                  set({
                    environment: {
                      ...s.environment,
                      owners: {
                        ...s.environment.owners,
                        primary: {
                          ...s.environment.owners.primary,
                          fullName: e.target.value,
                        },
                      },
                    },
                  })
                }
                disabled={disabled}
              />
              <TextField
                size="small"
                fullWidth
                label="Email"
                type="email"
                value={s.environment.owners.primary.email}
                onChange={(e) =>
                  set({
                    environment: {
                      ...s.environment,
                      owners: {
                        ...s.environment.owners,
                        primary: {
                          ...s.environment.owners.primary,
                          email: e.target.value,
                        },
                      },
                    },
                  })
                }
                disabled={disabled}
              />
            </Stack>
            <Typography variant="body2">Заместитель</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                size="small"
                fullWidth
                label="ФИО"
                value={s.environment.owners.deputy.fullName}
                onChange={(e) =>
                  set({
                    environment: {
                      ...s.environment,
                      owners: {
                        ...s.environment.owners,
                        deputy: {
                          ...s.environment.owners.deputy,
                          fullName: e.target.value,
                        },
                      },
                    },
                  })
                }
                disabled={disabled}
              />
              <TextField
                size="small"
                fullWidth
                label="Email"
                type="email"
                value={s.environment.owners.deputy.email}
                onChange={(e) =>
                  set({
                    environment: {
                      ...s.environment,
                      owners: {
                        ...s.environment.owners,
                        deputy: {
                          ...s.environment.owners.deputy,
                          email: e.target.value,
                        },
                      },
                    },
                  })
                }
                disabled={disabled}
              />
            </Stack>
            <TextField
              size="small"
              fullWidth
              label="Подразделение-заказчик"
              value={s.environment.department}
              onChange={(e) =>
                set({
                  environment: { ...s.environment, department: e.target.value },
                })
              }
              disabled={disabled}
            />
          </Stack>
        </Paper>
      )}

      {tab === 2 && (
        <Stack spacing={2}>
          <Paper sx={{ p: 2 }}>
            <TextField
              size="small"
              fullWidth
              type="number"
              label="Пиковое число TCP-соединений в секунду"
              value={s.environment.maxTcpConnectionsPerSecond === '' ? '' : s.environment.maxTcpConnectionsPerSecond}
              onChange={(e) => {
                const v = e.target.value
                set({
                  environment: {
                    ...s.environment,
                    maxTcpConnectionsPerSecond: v === '' ? '' : Number(v),
                  },
                })
              }}
              disabled={disabled}
              helperText={maxTcpWarning ? 'Рекомендуется заполнить' : undefined}
              sx={maxTcpWarning ? WARNING_FIELD_SX : undefined}
            />
          </Paper>
          <Paper sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Схема заполнения: Клиенты → VIP (в ЦОД) → SNAT → backend серверы.
            </Typography>
          </Paper>
          <Paper sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', mb: 2 }}>
            <Button
              startIcon={<AddIcon />}
              disabled={disabled}
              onClick={() =>
                set({
                  virtualServers: [
                    ...s.virtualServers,
                    {
                      ...emptyVsRow(),
                      balancerFqdn: s.meta.fqdn,
                      balancerPort: s.meta.port,
                      gslbWire: 'inactive',
                    },
                  ],
                })
              }
            >
              Добавить виртуальный сервер
            </Button>
          </Box>
          {s.virtualServers.length === 0 && (
            <Typography color="text.secondary">
              Нет строк — добавьте параметры балансировки по ЦОД.
            </Typography>
          )}
          {s.virtualServers.map((row, i) => (
            <Paper key={i} variant="outlined" sx={{ p: 1.5, mb: 1.5 }}>
              {(() => {
                const rowErrors = {
                  dataCenter: !row.dataCenter.trim(),
                  vip: !row.vip.trim(),
                  snat: !row.snatToServers.trim(),
                  protocol: !row.protocol.trim(),
                }
                return (
              <Stack spacing={1.25} direction="row" flexWrap="wrap" useFlexGap alignItems="flex-start">
                <TextField
                  size="small"
                  label="FQDN сервиса (шаг 1)"
                  value={s.meta.fqdn}
                  disabled
                  sx={{ ...COMPACT_FIELD_SX, minWidth: 230 }}
                />
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel>ЦОД</InputLabel>
                  <Select
                    label="ЦОД"
                    value={row.dataCenter}
                    onChange={(e) => {
                      const next = [...s.virtualServers]
                      next[i] = { ...row, dataCenter: e.target.value }
                      set({ virtualServers: next })
                    }}
                    disabled={disabled}
                    error={rowErrors.dataCenter}
                  >
                    {dataCenterOptions.map((option) => (
                      <MenuItem key={option} value={option}>
                        {option}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  size="small"
                  label="VIP"
                  value={row.vip}
                  onChange={(e) => {
                    const next = [...s.virtualServers]
                    next[i] = { ...row, vip: e.target.value }
                    set({ virtualServers: next })
                  }}
                  disabled={disabled}
                  error={rowErrors.vip}
                  helperText={rowErrors.vip ? 'Обязательное поле' : undefined}
                />
                <TextField
                  size="small"
                  label="SNAT"
                  value={row.snatToServers}
                  onChange={(e) => {
                    const next = [...s.virtualServers]
                    next[i] = { ...row, snatToServers: e.target.value }
                    set({ virtualServers: next })
                  }}
                  disabled={disabled}
                  error={rowErrors.snat}
                  helperText={rowErrors.snat ? 'Обязательное поле' : undefined}
                  sx={{ ...COMPACT_FIELD_SX, minWidth: 170 }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Порт (шаг 1)"
                  value={s.meta.port === '' ? '' : s.meta.port}
                  disabled
                  sx={{ ...COMPACT_FIELD_SX, width: 110 }}
                />
                <FormControl size="small" sx={{ minWidth: 140 }}>
                  <InputLabel>GSLB</InputLabel>
                  <Select
                    label="GSLB"
                    value={row.gslbWire || 'inactive'}
                    onChange={(e) => {
                      const next = [...s.virtualServers]
                      next[i] = { ...row, gslbWire: e.target.value }
                      set({ virtualServers: next })
                    }}
                    disabled={disabled}
                  >
                    {GSLB_ACTIVITY_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  size="small"
                  type="number"
                  label="№ пула"
                  value={row.poolNumber === '' ? '' : row.poolNumber}
                  onChange={(e) => {
                    const v = e.target.value
                    const next = [...s.virtualServers]
                    next[i] = {
                      ...row,
                      poolNumber: v === '' ? '' : Number(v),
                    }
                    set({ virtualServers: next })
                  }}
                  disabled={disabled}
                  sx={{ ...COMPACT_FIELD_SX, width: 100 }}
                />
                <TextField
                  size="small"
                  label="Протокол"
                  value={row.protocol}
                  onChange={(e) => {
                    const next = [...s.virtualServers]
                    next[i] = { ...row, protocol: e.target.value }
                    set({ virtualServers: next })
                  }}
                  disabled={disabled}
                  error={rowErrors.protocol}
                  helperText={rowErrors.protocol ? 'Обязательное поле' : undefined}
                  sx={{ ...COMPACT_FIELD_SX, width: 100 }}
                />
                <IconButton
                  size="small"
                  disabled={disabled}
                  onClick={() =>
                    set({
                      virtualServers: s.virtualServers.filter((_, j) => j !== i),
                    })
                  }
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Stack>
                )
              })()}
            </Paper>
          ))}
          </Paper>
        </Stack>
      )}

      {tab === 3 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" gutterBottom>
            GSLB
          </Typography>
          <FormControl sx={{ mt: 2 }}>
            <Typography variant="body2">Применение GSLB</Typography>
            <RadioGroup
              row
              value={s.balancingOptions.gslb.applyTo === 'servers' ? 'servers' : 'vip'}
              onChange={(e) =>
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    gslb: {
                      ...s.balancingOptions.gslb,
                      enabled: true,
                      applyTo: e.target.value as TzFormState['balancingOptions']['gslb']['applyTo'],
                    },
                  },
                })
              }
            >
              <FormControlLabel value="vip" control={<Radio />} label="GSLB для VIP" disabled={disabled} />
              <FormControlLabel
                value="servers"
                control={<Radio />}
                label="GSLB для серверов"
                disabled={disabled}
              />
            </RadioGroup>
          </FormControl>
          <Typography variant="subtitle2" sx={{ mt: 2 }} gutterBottom>
            DNS
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2 }}>
            <TextField
              size="small"
              label="Тип делегирования DNS"
              value={s.balancingOptions.gslb.dnsDelegationType}
              onChange={(e) =>
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    gslb: {
                      ...s.balancingOptions.gslb,
                      dnsDelegationType: e.target.value,
                    },
                  },
                })
              }
              disabled={disabled}
              sx={{ ...COMPACT_FIELD_SX, minWidth: 240, maxWidth: 280 }}
            />
            <TextField
              size="small"
              type="number"
              label="TTL DNS (сек)"
              value={
                s.balancingOptions.gslb.dnsTtlSeconds === ''
                  ? ''
                  : s.balancingOptions.gslb.dnsTtlSeconds
              }
              onChange={(e) => {
                const v = e.target.value
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    gslb: {
                      ...s.balancingOptions.gslb,
                      dnsTtlSeconds: v === '' ? '' : Number(v),
                    },
                  },
                })
              }}
              disabled={disabled}
              sx={{ ...COMPACT_FIELD_SX, width: 180 }}
            />
          </Stack>

          <Typography variant="subtitle2" sx={{ mt: 3 }} gutterBottom>
            Persistence
          </Typography>
          <FormControl sx={{ mt: 1 }}>
            <RadioGroup
              value={persistenceMode}
              onChange={(e) => {
                const mode = e.target.value as 'none' | 'ip' | 'cookie'
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    persistence: {
                      ipAddress: {
                        ...s.balancingOptions.persistence.ipAddress,
                        enabled: mode === 'ip',
                      },
                      cookie: {
                        ...s.balancingOptions.persistence.cookie,
                        enabled: mode === 'cookie',
                      },
                    },
                  },
                })
              }}
            >
              <FormControlLabel value="none" control={<Radio />} label="Не использовать" disabled={disabled} />
              <FormControlLabel value="ip" control={<Radio />} label="IP" disabled={disabled} />
              <FormControlLabel value="cookie" control={<Radio />} label="Cookie" disabled={disabled} />
            </RadioGroup>
          </FormControl>
          {persistenceMode === 'ip' && (
            <TextField
              sx={{ maxWidth: 260, mt: 1 }}
              type="number"
              size="small"
              required
              label="Время жизни записи (сек)"
              value={
                s.balancingOptions.persistence.ipAddress.timeoutSeconds === ''
                  ? ''
                  : s.balancingOptions.persistence.ipAddress.timeoutSeconds
              }
              onChange={(e) => {
                const v = e.target.value
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    persistence: {
                      ...s.balancingOptions.persistence,
                      ipAddress: {
                        ...s.balancingOptions.persistence.ipAddress,
                        timeoutSeconds: v === '' ? '' : Number(v),
                      },
                    },
                  },
                })
              }}
              disabled={disabled}
            />
          )}
          {persistenceMode === 'cookie' && (
            <Stack spacing={1} sx={{ mt: 1 }}>
              <TextField
                size="small"
                required
                label="Имя cookie"
                value={s.balancingOptions.persistence.cookie.cookieName}
                onChange={(e) =>
                  set({
                    balancingOptions: {
                      ...s.balancingOptions,
                      persistence: {
                        ...s.balancingOptions.persistence,
                        cookie: {
                          ...s.balancingOptions.persistence.cookie,
                          cookieName: e.target.value,
                        },
                      },
                    },
                  })
                }
                disabled={disabled}
                sx={{ maxWidth: 280 }}
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={s.balancingOptions.persistence.cookie.encryptCookie}
                    onChange={(e) =>
                      set({
                        balancingOptions: {
                          ...s.balancingOptions,
                          persistence: {
                            ...s.balancingOptions.persistence,
                            cookie: {
                              ...s.balancingOptions.persistence.cookie,
                              encryptCookie: e.target.checked,
                            },
                          },
                        },
                      })
                    }
                    disabled={disabled}
                  />
                }
                label="Шифровать cookie"
              />
            </Stack>
          )}

          <Typography variant="subtitle2" sx={{ mt: 2 }} gutterBottom>
            HTTP / TCP
          </Typography>
          <FormGroup>
            <FormControlLabel
              control={
                <Checkbox
                  checked={s.balancingOptions.http.insertXForwardedFor}
                  onChange={(e) =>
                    set({
                      balancingOptions: {
                        ...s.balancingOptions,
                        http: {
                          ...s.balancingOptions.http,
                          insertXForwardedFor: e.target.checked,
                        },
                      },
                    })
                  }
                  disabled={disabled}
                />
              }
              label="Вставлять X-Forwarded-For"
            />
            <TextField
              size="small"
              fullWidth
              label="URL failback"
              value={s.balancingOptions.http.failbackUrl}
              onChange={(e) =>
                set({
                  balancingOptions: {
                    ...s.balancingOptions,
                    http: {
                      ...s.balancingOptions.http,
                      failbackUrl: e.target.value,
                    },
                  },
                })
              }
              disabled={disabled}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={s.balancingOptions.tcp.multiplexConnections}
                  onChange={(e) =>
                    set({
                      balancingOptions: {
                        ...s.balancingOptions,
                        tcp: {
                          ...s.balancingOptions.tcp,
                          multiplexConnections: e.target.checked,
                        },
                      },
                    })
                  }
                  disabled={disabled}
                />
              }
              label="Мультиплексирование TCP"
            />
          </FormGroup>

          <Typography variant="subtitle2" sx={{ mt: 2 }} gutterBottom>
            SSL опции
          </Typography>
          <FormGroup>
            {(
              [
                ['sslOffload', 'SSL offload на балансировщике'],
                ['decryptSsl', 'Раскрывать SSL'],
                ['certificateFromCa', 'Сертификат от корпоративного УЦ'],
                ['selfSignedCertificate', 'Самоподписанный сертификат'],
                ['encryptToServerPool', 'Шифрование к пулу серверов'],
                ['verifyClientCertificate', 'Проверка клиентского сертификата'],
                ['verifyClientCertificateWithCa', 'Проверка клиентского сертификата с УЦ'],
              ] as const
            ).map(([key, label]) => (
              <FormControlLabel
                key={key}
                control={
                  <Checkbox
                    checked={s.balancingOptions.ssl[key]}
                    onChange={(e) =>
                      set({
                        balancingOptions: {
                          ...s.balancingOptions,
                          ssl: {
                            ...s.balancingOptions.ssl,
                            [key]: e.target.checked,
                          },
                        },
                      })
                    }
                    disabled={disabled}
                  />
                }
                label={label}
              />
            ))}
          </FormGroup>
          {s.balancingOptions.ssl.certificateFromCa && (
            <Stack spacing={1} sx={{ mt: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Загрузите 3 файла в формате x509: Trust, Cert, Key.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
                {(['trust', 'cert', 'key'] as const).map((kind) => (
                  <Button key={kind} component="label" variant="outlined" size="small" disabled={disabled}>
                    {`Загрузить ${kind}`}
                    <input
                      hidden
                      type="file"
                      accept=".crt,.cer,.pem,.key,.txt"
                      onChange={(e) => {
                        const fileName = e.target.files?.[0]?.name ?? ''
                        set({
                          balancingOptions: {
                            ...s.balancingOptions,
                            ssl: {
                              ...s.balancingOptions.ssl,
                              certificateFiles: {
                                ...s.balancingOptions.ssl.certificateFiles,
                                [kind]: fileName,
                              },
                            },
                          },
                        })
                      }}
                    />
                  </Button>
                ))}
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Trust: {s.balancingOptions.ssl.certificateFiles.trust || 'не загружен'} · Cert:{' '}
                {s.balancingOptions.ssl.certificateFiles.cert || 'не загружен'} · Key:{' '}
                {s.balancingOptions.ssl.certificateFiles.key || 'не загружен'}
              </Typography>
            </Stack>
          )}
          <TextField
            size="small"
            fullWidth
            multiline
            minRows={2}
            sx={{ mt: 2 }}
            label="Примечания по SSL к серверам"
            value={s.balancingOptions.balancerToServerSslNotes}
            onChange={(e) =>
              set({
                balancingOptions: {
                  ...s.balancingOptions,
                  balancerToServerSslNotes: e.target.value,
                },
              })
            }
            disabled={disabled}
          />
        </Paper>
      )}

      {tab === 4 && (
        <Paper sx={{ p: 2 }}>
          <Button
            startIcon={<AddIcon />}
            disabled={disabled}
            onClick={() => {
              const currentNumbers = s.monitors.items
                .map((item) => item.monitorNumber)
                .filter((value): value is number => value !== '')
              const nextMonitorNumber =
                currentNumbers.length > 0 ? Math.max(...currentNumbers) + 1 : 1
              set({
                monitors: {
                  items: [
                    ...s.monitors.items,
                    { ...emptyMonitorRow(), monitorNumber: nextMonitorNumber },
                  ],
                },
              })
            }}
            sx={{ mb: 2 }}
          >
            Добавить монитор
          </Button>
          {s.monitors.items.map((row, i) => (
            <Paper key={i} variant="outlined" sx={{ p: 1.5, mb: 1.5 }}>
              <Stack spacing={1.25}>
                <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap>
                  <TextField
                    size="small"
                    type="number"
                    label="№"
                    value={row.monitorNumber === '' ? '' : row.monitorNumber}
                    onChange={(e) => {
                      const v = e.target.value
                      const next = [...s.monitors.items]
                      next[i] = {
                        ...row,
                        monitorNumber: v === '' ? '' : Number(v),
                      }
                      set({ monitors: { items: next } })
                    }}
                    disabled={disabled}
                    sx={COMPACT_FIELD_SX}
                  />
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Тип</InputLabel>
                    <Select
                      label="Тип"
                      value={row.type}
                      onChange={(e) => {
                        const next = [...s.monitors.items]
                        next[i] = { ...row, type: e.target.value }
                        set({ monitors: { items: next } })
                      }}
                      disabled={disabled}
                    >
                      {MONITOR_TYPES.map((t) => (
                        <MenuItem key={t} value={t}>
                          {t}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <TextField
                    size="small"
                    type="number"
                    label="Интервал опроса (сек)"
                    value={row.pollIntervalSeconds === '' ? '' : row.pollIntervalSeconds}
                    onChange={(e) => {
                      const v = e.target.value
                      const next = [...s.monitors.items]
                      next[i] = {
                        ...row,
                        pollIntervalSeconds: v === '' ? '' : Number(v),
                      }
                      set({ monitors: { items: next } })
                    }}
                    disabled={disabled}
                    sx={COMPACT_FIELD_SX}
                  />
                  <TextField
                    size="small"
                    type="number"
                    label="Порт монитора"
                    value={row.monitorPort === '' ? '' : row.monitorPort}
                    onChange={(e) => {
                      const v = e.target.value
                      const next = [...s.monitors.items]
                      next[i] = {
                        ...row,
                        monitorPort: v === '' ? '' : Number(v),
                      }
                      set({ monitors: { items: next } })
                    }}
                    disabled={disabled}
                    sx={COMPACT_FIELD_SX}
                  />
                  <IconButton
                    size="small"
                    disabled={disabled}
                    onClick={() =>
                      set({
                        monitors: {
                          items: s.monitors.items.filter((_, j) => j !== i),
                        },
                      })
                    }
                  >
                    <DeleteOutlineIcon />
                  </IconButton>
                </Stack>
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  minRows={4}
                  label="HTTP-запрос"
                  value={row.request}
                  onChange={(e) => {
                    const next = [...s.monitors.items]
                    next[i] = { ...row, request: e.target.value }
                    set({ monitors: { items: next } })
                  }}
                  disabled={disabled}
                />
                <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap>
                  <TextField
                    size="small"
                    label="Ожидаемый ответ (примечание)"
                    value={row.positiveResponseNote}
                    onChange={(e) => {
                      const next = [...s.monitors.items]
                      next[i] = { ...row, positiveResponseNote: e.target.value }
                      set({ monitors: { items: next } })
                    }}
                    disabled={disabled}
                    sx={COMPACT_FIELD_SX}
                  />
                  <TextField
                    size="small"
                    label="Немедленное отключение при коде"
                    value={row.immediateDisableResponse}
                    onChange={(e) => {
                      const next = [...s.monitors.items]
                      next[i] = {
                        ...row,
                        immediateDisableResponse: e.target.value,
                      }
                      set({ monitors: { items: next } })
                    }}
                    disabled={disabled}
                    sx={COMPACT_FIELD_SX}
                  />
                </Stack>
              </Stack>
            </Paper>
          ))}
        </Paper>
      )}

      {tab === 5 && (
        <Paper sx={{ p: 2 }}>
          <Button
            startIcon={<AddIcon />}
            disabled={disabled}
            onClick={() =>
              set({
                pools: {
                  members: [...s.pools.members, emptyPoolRow()],
                },
              })
            }
            sx={{ mb: 2 }}
          >
            Добавить участника пула
          </Button>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ minWidth: 1180 }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>№ пула</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>FQDN сервера</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>IP</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>Порт</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>№ монитора</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>ЦОД</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>Приоритет</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>Метод</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX}>Доп. мониторы</TableCell>
                  <TableCell sx={COMPACT_TABLE_HEAD_CELL_SX} />
                </TableRow>
              </TableHead>
              <TableBody>
                {s.pools.members.map((row, i) => {
                  const rowDataCenterOptions =
                    row.dataCenter && !dataCenterOptions.includes(row.dataCenter)
                      ? [row.dataCenter, ...dataCenterOptions]
                      : dataCenterOptions
                  const rowLbMethodOptions =
                    row.loadBalancingMethod && !lbMethodOptions.includes(row.loadBalancingMethod)
                      ? [row.loadBalancingMethod, ...lbMethodOptions]
                      : lbMethodOptions
                  const rowMonitorNumberOptions =
                    row.monitorNumber !== '' && !monitorNumberOptions.includes(row.monitorNumber)
                      ? [row.monitorNumber, ...monitorNumberOptions]
                      : monitorNumberOptions
                  return (
                  <TableRow key={i}>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        type="number"
                        value={row.poolNumber === '' ? '' : row.poolNumber}
                        onChange={(e) => {
                          const v = e.target.value
                          const next = [...s.pools.members]
                          next[i] = {
                            ...row,
                            poolNumber: v === '' ? '' : Number(v),
                          }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 52 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        value={row.serverFqdn}
                        onChange={(e) => {
                          const next = [...s.pools.members]
                          next[i] = { ...row, serverFqdn: e.target.value }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 360 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        value={row.serverIp}
                        onChange={(e) => {
                          const next = [...s.pools.members]
                          next[i] = { ...row, serverIp: e.target.value }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        inputProps={{ maxLength: 15 }}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 130 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        type="number"
                        value={row.serverPort === '' ? '' : row.serverPort}
                        onChange={(e) => {
                          const v = e.target.value
                          const next = [...s.pools.members]
                          next[i] = {
                            ...row,
                            serverPort: v === '' ? '' : Number(v),
                          }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        inputProps={{ min: 1, max: 65536 }}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 86 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <FormControl size="small" sx={{ minWidth: 120 }}>
                        <InputLabel>№ монитора</InputLabel>
                        <Select
                          label="№ монитора"
                          value={row.monitorNumber === '' ? '' : String(row.monitorNumber)}
                          onChange={(e) => {
                            const v = e.target.value
                            const parsed = v === '' ? '' : Number(v)
                            if (parsed !== '' && Number.isNaN(parsed)) return
                            const next = [...s.pools.members]
                            next[i] = {
                              ...row,
                              monitorNumber: parsed,
                            }
                            set({ pools: { members: next } })
                          }}
                          disabled={disabled}
                        >
                          <MenuItem value="">
                            <em>Не выбрано</em>
                          </MenuItem>
                          {rowMonitorNumberOptions.map((num) => (
                            <MenuItem key={num} value={String(num)}>
                              {num}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <FormControl size="small" sx={{ minWidth: 128 }}>
                        <InputLabel>ЦОД</InputLabel>
                        <Select
                          label="ЦОД"
                          value={row.dataCenter}
                          onChange={(e) => {
                            const next = [...s.pools.members]
                            next[i] = { ...row, dataCenter: e.target.value }
                            set({ pools: { members: next } })
                          }}
                          disabled={disabled}
                        >
                          {rowDataCenterOptions.map((option) => (
                            <MenuItem key={option} value={option}>
                              {option}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        type="number"
                        value={row.serverPriority === '' ? '' : row.serverPriority}
                        onChange={(e) => {
                          const v = e.target.value
                          const next = [...s.pools.members]
                          next[i] = {
                            ...row,
                            serverPriority: v === '' ? '' : Number(v),
                          }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 80 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <FormControl size="small" sx={{ minWidth: 190 }}>
                        <InputLabel>Метод</InputLabel>
                        <Select
                          label="Метод"
                          value={row.loadBalancingMethod}
                          onChange={(e) => {
                            const next = [...s.pools.members]
                            next[i] = {
                              ...row,
                              loadBalancingMethod: e.target.value,
                            }
                            set({ pools: { members: next } })
                          }}
                          disabled={disabled}
                        >
                          {rowLbMethodOptions.map((option) => (
                            <MenuItem key={option} value={option}>
                              {option}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <TextField
                        size="small"
                        value={row.additionalMonitorNumbers}
                        onChange={(e) => {
                          const next = [...s.pools.members]
                          next[i] = {
                            ...row,
                            additionalMonitorNumbers: e.target.value,
                          }
                          set({ pools: { members: next } })
                        }}
                        disabled={disabled}
                        sx={{ ...COMPACT_FIELD_SX, minWidth: 154 }}
                      />
                    </TableCell>
                    <TableCell sx={COMPACT_TABLE_BODY_CELL_SX}>
                      <IconButton
                        size="small"
                        disabled={disabled}
                        onClick={() =>
                          set({
                            pools: {
                              members: s.pools.members.filter((_, j) => j !== i),
                            },
                          })
                        }
                      >
                        <DeleteOutlineIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      {tab === 6 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" gutterBottom>
            Правила маршрутизации трафика
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
            Формат — JSON-массив. Оставьте <code>[]</code>, если в ТЗ раздел не используется.
          </Typography>
          <TextField
            size="small"
            fullWidth
            multiline
            minRows={10}
            label="routingRules (JSON)"
            value={s.routingRulesJson}
            onChange={(e) => set({ routingRulesJson: e.target.value })}
            disabled={disabled}
            sx={{ fontFamily: 'monospace', fontSize: 12 }}
          />
        </Paper>
      )}

      {tab === 7 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" gutterBottom>
            Правила модификации трафика
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
            Формат — JSON-массив. Оставьте <code>[]</code>, если в ТЗ раздел не используется.
          </Typography>
          <TextField
            size="small"
            fullWidth
            multiline
            minRows={10}
            label="trafficModificationRules (JSON)"
            value={s.trafficModificationRulesJson}
            onChange={(e) =>
              set({ trafficModificationRulesJson: e.target.value })
            }
            disabled={disabled}
            sx={{ fontFamily: 'monospace', fontSize: 12 }}
          />
        </Paper>
      )}

      {tab === 8 && (
        <Stack spacing={2}>
          <Paper sx={{ p: 2 }}>
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={6}
              label="Дополнительные примечания"
              value={s.additionalNotes}
              onChange={(e) => set({ additionalNotes: e.target.value })}
              disabled={disabled}
            />
          </Paper>
        </Stack>
      )}

      <Accordion
        expanded={expertMode}
        onChange={(_, expanded) => onExpertModeChange(expanded)}
        sx={{ mt: 3, border: 1, borderColor: 'divider', '&:before': { display: 'none' } }}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Stack spacing={0}>
            <Typography variant="subtitle2">Служебный режим</Typography>
            <Typography variant="caption" color="text.secondary">
              Версия схемы API и JSON-массивы правил — только для интеграции; обычному заполнению ТЗ не
              нужны
            </Typography>
          </Stack>
        </AccordionSummary>
        <AccordionDetails>
          <Stack spacing={2}>
            <TextField
              size="small"
              label="Версия схемы контента (API)"
              value={s.schemaVersion}
              onChange={(e) => set({ schemaVersion: e.target.value })}
              disabled={disabled}
              helperText="Технический идентификатор для backend"
              sx={{ maxWidth: 360 }}
            />
          </Stack>
        </AccordionDetails>
      </Accordion>
    </Box>
  )
}
