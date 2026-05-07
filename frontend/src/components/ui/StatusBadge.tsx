import { Chip } from '@mui/material'
import { versionStatusLabel } from '../../lib/uiStrings'

type Props = {
  status: string | null | undefined
  size?: 'small' | 'medium'
}

function chipColor(
  status: string,
): 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning' {
  switch (status) {
    case 'draft':
      return 'default'
    case 'pending_review':
      return 'warning'
    case 'needs_rework':
      return 'warning'
    case 'approved':
      return 'info'
    case 'rejected':
      return 'error'
    case 'applied':
      return 'success'
    default:
      return 'default'
  }
}

export function StatusBadge({ status, size = 'small' }: Props) {
  const s = status ?? ''
  const label = versionStatusLabel(s)
  return (
    <Chip
      size={size}
      label={label}
      color={chipColor(s)}
      variant={s === 'draft' ? 'outlined' : 'filled'}
    />
  )
}
