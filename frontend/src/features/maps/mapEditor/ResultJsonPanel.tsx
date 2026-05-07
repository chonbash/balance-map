import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DownloadIcon from '@mui/icons-material/Download'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  TextField,
  Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { cleanEmptyDeep } from '../../../lib/tzSchema'

type Props = {
  /** Полный JSON контента версии (после сериализации формы). */
  payload: Record<string, unknown>
  /** JSON до правок (для сравнения). */
  baseline: Record<string, unknown> | null
}

function stableStringify(obj: unknown): string {
  return JSON.stringify(obj, null, 2)
}

/** Простой построчный diff двух текстов (как git-style +/-). */
function diffLines(a: string, b: string): string {
  const aa = a.split('\n')
  const bb = b.split('\n')
  const max = Math.max(aa.length, bb.length)
  const out: string[] = []
  for (let i = 0; i < max; i++) {
    const la = aa[i] ?? ''
    const lb = bb[i] ?? ''
    if (la === lb) out.push(` ${la}`)
    else {
      if (la) out.push(`-${la}`)
      if (lb) out.push(`+${lb}`)
    }
  }
  return out.join('\n')
}

export function ResultJsonPanel({ payload, baseline }: Props) {
  const [showClean, setShowClean] = useState(false)
  const [copied, setCopied] = useState(false)

  const fullText = useMemo(() => stableStringify(payload), [payload])
  const displayText = useMemo(() => {
    if (!showClean) return fullText
    const cleaned = cleanEmptyDeep(payload)
    return stableStringify(cleaned ?? {})
  }, [payload, showClean, fullText])

  const diffText = useMemo(() => {
    if (!baseline) return ''
    return diffLines(stableStringify(baseline), stableStringify(payload))
  }, [baseline, payload])


  const copy = async () => {
    await navigator.clipboard.writeText(displayText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const download = () => {
    const blob = new Blob([displayText], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'balancing-map-content.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Accordion defaultExpanded={false} disableGutters sx={{ mt: 2, border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box>
          <Typography variant="subtitle1">Технический просмотр данных</Typography>
          <Typography variant="caption" color="text.secondary">
            Для проверки и передачи в смежные системы. Обычно не нужен при заполнении карты.
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
          Тот же набор полей, что сохраняется при нажатии «Сохранить». Можно скопировать или скачать файл.
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Button size="small" startIcon={<ContentCopyIcon />} onClick={() => void copy()}>
            {copied ? 'Скопировано' : 'Копировать'}
          </Button>
          <Button size="small" startIcon={<DownloadIcon />} onClick={download}>
            Скачать JSON
          </Button>
          <Button
            size="small"
            variant={showClean ? 'contained' : 'outlined'}
            startIcon={<FilterAltOffIcon />}
            onClick={() => setShowClean((v) => !v)}
          >
            {showClean ? 'Показать полный' : 'Без пустых полей'}
          </Button>
        </Box>
        {showClean && (
          <Alert severity="info" sx={{ mb: 1 }}>
            Показан вариант без пустых значений (как в прототипе очистки).
          </Alert>
        )}
        <TextField
          fullWidth
          multiline
          minRows={12}
          value={displayText}
          InputProps={{ readOnly: true }}
          sx={{ fontFamily: 'monospace', fontSize: 12 }}
        />
        {baseline && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Изменения относительно загруженной версии
            </Typography>
            <TextField
              fullWidth
              multiline
              minRows={8}
              value={diffText}
              InputProps={{ readOnly: true }}
              sx={{ fontFamily: 'monospace', fontSize: 11 }}
            />
          </Box>
        )}
      </AccordionDetails>
    </Accordion>
  )
}
