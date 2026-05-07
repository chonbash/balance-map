import { Alert, Box } from '@mui/material'
import { PageHeader } from '../../components/ui/PageHeader'

export function UsersAdminPage() {
  return (
    <Box>
      <PageHeader
        title="Пользователи и доступ"
        description="Назначение ролей и областей ответственности. Раздел в разработке."
      />
      <Alert severity="info">
        Здесь появится управление учётными записями после подключения к корпоративному каталогу.
      </Alert>
    </Box>
  )
}
