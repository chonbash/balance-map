import MenuIcon from '@mui/icons-material/Menu'
import MenuOpenIcon from '@mui/icons-material/MenuOpen'
import {
  AppBar,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  ListSubheader,
  Toolbar,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { Link as RouterLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/providers/AuthProvider'
import { usePermissions } from '../../hooks/usePermissions'
import { appName, nav, navSections } from '../../lib/uiStrings'

const drawerWidth = 280

type NavItem = { to: string; label: string; show: boolean }

function NavSection({
  title,
  items,
  onNavigate,
}: {
  title: string
  items: NavItem[]
  onNavigate: () => void
}) {
  const visible = items.filter((i) => i.show)
  if (visible.length === 0) return null
  return (
    <>
      <ListSubheader component="div" disableSticky sx={{ lineHeight: '32px', px: 2 }}>
        {title}
      </ListSubheader>
      {visible.map((item) => (
        <ListItemButton
          key={item.to}
          component={RouterLink}
          to={item.to}
          onClick={onNavigate}
        >
          <ListItemText primary={item.label} />
        </ListItemButton>
      ))}
    </>
  )
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [desktopOpen, setDesktopOpen] = useState(true)
  const navigate = useNavigate()
  const { logout, user } = useAuth()
  const perms = usePermissions()

  const mainItems: NavItem[] = [
    { to: '/', label: nav.maps, show: perms.canViewMaps },
    { to: '/moderation', label: nav.moderation, show: perms.canViewInbox },
  ]

  const opsItems: NavItem[] = [
    { to: '/duty', label: nav.duty, show: perms.canViewDutyConsole },
    { to: '/audit', label: nav.audit, show: perms.canViewAudit },
  ]

  const adminItems: NavItem[] = [
    { to: '/admin/users', label: nav.adminUsers, show: perms.canViewAdmin },
    {
      to: '/admin/validation-rules',
      label: nav.validationRules,
      show: perms.canViewAdmin,
    },
    { to: '/admin/dictionaries', label: nav.dictionaries, show: perms.canViewAdmin },
  ]

  const drawer = (
    <Box sx={{ overflow: 'auto' }}>
      <Toolbar />
      <Divider />
      <List>
        <NavSection
          title={navSections.main}
          items={mainItems}
          onNavigate={() => setMobileOpen(false)}
        />
        <NavSection
          title={navSections.operations}
          items={opsItems}
          onNavigate={() => setMobileOpen(false)}
        />
        <NavSection
          title={navSections.admin}
          items={adminItems}
          onNavigate={() => setMobileOpen(false)}
        />
      </List>
    </Box>
  )

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        sx={{
          zIndex: (theme) => theme.zIndex.drawer + 1,
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            edge="start"
            onClick={() => setMobileOpen(!mobileOpen)}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <IconButton
            color="inherit"
            edge="start"
            onClick={() => setDesktopOpen((prev) => !prev)}
            sx={{ mr: 2, display: { xs: 'none', sm: 'inline-flex' } }}
            aria-label={desktopOpen ? 'Свернуть меню' : 'Раскрыть меню'}
          >
            {desktopOpen ? <MenuOpenIcon /> : <MenuIcon />}
          </IconButton>
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            {appName}
          </Typography>
          <Typography variant="body2" sx={{ mr: 2, display: { xs: 'none', sm: 'block' } }}>
            {user?.display_name ?? user?.email ?? user?.id}
          </Typography>
          <Button
            color="inherit"
            onClick={() => {
              void logout().then(() => navigate('/login'))
            }}
          >
            Выйти
          </Button>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{ width: { sm: desktopOpen ? drawerWidth : 0 }, flexShrink: { sm: 0 } }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: desktopOpen ? drawerWidth : 0,
              overflowX: 'hidden',
              transition: (theme) =>
                theme.transitions.create('width', {
                  duration: theme.transitions.duration.standard,
                }),
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { sm: `calc(100% - ${desktopOpen ? drawerWidth : 0}px)` },
          mt: 8,
        }}
      >
        <Outlet />
      </Box>
    </Box>
  )
}
