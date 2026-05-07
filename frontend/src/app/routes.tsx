import { CircularProgress, Box } from '@mui/material'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './providers/AuthProvider'
import { AppLayout } from '../components/layout/AppLayout'
import { CallbackPage } from '../features/auth/CallbackPage'
import { LoginPage } from '../features/auth/LoginPage'
import { MapListPage } from '../features/maps/MapListPage'
import { MapDetailPage } from '../features/maps/MapDetailPage'
import { MapEditorPage } from '../features/maps/MapEditorPage'
import { VersionDiffPage } from '../features/maps/VersionDiffPage'
import { ModeratorInboxPage } from '../features/moderation/ModeratorInboxPage'
import { DutyConsolePage } from '../features/duty/DutyConsolePage'
import { UsersAdminPage } from '../features/admin/UsersAdminPage'
import { ValidationRulesPage } from '../features/admin/ValidationRulesPage'
import { DictionariesPage } from '../features/admin/DictionariesPage'
import { AuditLogPage } from '../features/audit/AuditLogPage'

function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}>
        <CircularProgress />
      </Box>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/callback" element={<CallbackPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<MapListPage />} />
          <Route path="/maps/:mapId" element={<MapDetailPage />} />
          <Route
            path="/maps/:mapId/edit/:versionId"
            element={<MapEditorPage />}
          />
          <Route path="/maps/:mapId/diff" element={<VersionDiffPage />} />
          <Route path="/moderation" element={<ModeratorInboxPage />} />
          <Route path="/audit" element={<AuditLogPage />} />
          <Route path="/duty" element={<DutyConsolePage />} />
          <Route path="/admin/users" element={<UsersAdminPage />} />
          <Route
            path="/admin/validation-rules"
            element={<ValidationRulesPage />}
          />
          <Route path="/admin/dictionaries" element={<DictionariesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
