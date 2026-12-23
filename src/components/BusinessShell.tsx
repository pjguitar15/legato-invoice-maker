import { useEffect, useState } from 'react'
import { Box, Drawer, IconButton, Switch, Tooltip, Typography, useMediaQuery } from '@mui/material'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { FiBarChart2, FiBox, FiCalendar, FiCheckCircle, FiFileText, FiLogOut, FiMapPin, FiMenu, FiMoon, FiSun, FiUsers, FiX, FiList } from 'react-icons/fi'
import { dashboardUrl, getDashboardView, type ColorMode, type DashboardView } from './businessNavigation'

import { useAuth } from '../auth/context'

const appearanceKey = 'legato-color-mode'
const palettes = {
  dark: { page: '#0b111b', panel: '#121c2a', soft: '#192536', text: '#f8fafc', muted: '#b4c2d3', border: '#2b3a4b', accent: '#2dd4bf', selected: '#123a3c', selectedText: '#75e9d9', field: '#0e1723', danger: '#fb7185' },
  light: { page: '#f5f7fa', panel: '#ffffff', soft: '#edf2f6', text: '#172131', muted: '#566478', border: '#dbe3ed', accent: '#0f766e', selected: '#e2f4f1', selectedText: '#0f6e65', field: '#ffffff', danger: '#be123c' },
}

const views: Array<{ id: DashboardView, label: string, icon: typeof FiList }> = [
  { id: 'events', label: 'Events', icon: FiList },
  { id: 'calendar', label: 'Calendar', icon: FiCalendar },
  { id: 'analytics', label: 'Analytics', icon: FiBarChart2 },
  { id: 'clients', label: 'Clients', icon: FiUsers },
  { id: 'venues', label: 'Venues', icon: FiMapPin },
]
const tools = [
  { id: 'inventory', label: 'Inventory', url: '/inventory', icon: FiBox, aria: 'Open inventory' },
  { id: 'invoice', label: 'Invoice', url: '/invoice-templates', icon: FiFileText, aria: 'Open invoice maker' },
  { id: 'team', label: 'Team', url: '/team', icon: FiUsers, aria: 'Manage team' },
  { id: 'receipt', label: 'Receipt', url: '/invoice-templates?documentType=acknowledgement-receipt', icon: FiCheckCircle, aria: 'Open acknowledgement receipt maker' },
]

export default function BusinessShell() {
  const { user, logout: signOut } = useAuth()
  const admin = user?.role === 'admin'
  const location = useLocation()
  const navigate = useNavigate()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [colorMode, setColorMode] = useState<ColorMode>(() => localStorage.getItem(appearanceKey) === 'light' ? 'light' : 'dark')
  const palette = palettes[colorMode]
  const scannerPage = location.pathname === '/inventory/scan'
  const isReceipt = new URLSearchParams(location.search).get('documentType') === 'acknowledgement-receipt'
  const selected = location.pathname === '/' ? getDashboardView(location.search)
    : location.pathname.startsWith('/inventory') ? 'inventory' : location.pathname === '/team' ? 'team' : isReceipt ? 'receipt' : 'invoice'
  const currentLabel = [...views, ...tools].find(item => item.id === selected)?.label ?? 'Events'

  useEffect(() => {
    localStorage.setItem(appearanceKey, colorMode)
  }, [colorMode])
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [location.pathname, location.search])

  const logout = async () => {
    try { await signOut(); setDrawerOpen(false); navigate('/login', { replace: true }) } catch { window.alert('Unable to log out. Please retry.') }
  }

  const link = (id: string, label: string, url: string, Icon: typeof FiList, aria?: string) => {
    const active = selected === id
    return (
      <Box key={id} component={Link} to={url} aria-label={aria}
        aria-current={active ? 'page' : undefined}
        onClick={() => setDrawerOpen(false)}
        sx={{
          display: 'flex', alignItems: 'center', gap: 1.3, minHeight: 43, px: 1.4,
          borderRadius: '9px', position: 'relative', boxSizing: 'border-box',
          color: active ? palette.selectedText : palette.muted,
          bgcolor: active ? palette.selected : 'transparent',
          textDecoration: 'none', fontSize: 14, fontWeight: active ? 700 : 550,
          cursor: 'pointer', transition: 'background-color 150ms ease, color 150ms ease, transform 150ms ease',
          '&:hover': { bgcolor: active ? palette.selected : palette.soft, color: active ? palette.selectedText : palette.text, transform: 'translateX(2px)' },
          '&:focus-visible': { outline: `2px solid ${palette.accent}`, outlineOffset: 2 },
          '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover': { transform: 'none' } },
        }}>
        <Icon size={19} aria-hidden='true' />
        <Box component='span' sx={{ flex: 1 }}>{label}</Box>
        {active && <Box aria-hidden='true' sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: palette.accent }} />}
      </Box>
    )
  }

  const sidebar = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, boxSizing: 'border-box', px: 1.5, py: 2, color: palette.text, fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3, px: 1.1, minHeight: 46 }}>
        <Box component={Link} to='/' onClick={() => setDrawerOpen(false)} aria-label='Legato home' sx={{ display: 'flex', alignItems: 'center' }}>
          <Box component='img' src='/legato-logo.png' alt='Legato Sounds and Lights' sx={{ width: 150, height: 40, objectFit: 'contain', filter: colorMode === 'light' ? 'invert(1)' : 'none' }} />
        </Box>
        {!desktop && <IconButton aria-label='Close navigation' onClick={() => setDrawerOpen(false)} sx={{ color: palette.muted }}><FiX size={21}/></IconButton>}
      </Box>
      <Box component='nav' aria-label='Main navigation' sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Typography component='span' sx={{ px: 1.4, pb: 0.4, fontSize: 11, fontWeight: 650, color: palette.muted, letterSpacing: '.05em' }}>WORKSPACE</Typography>
        {views.filter(item => admin || ['events','calendar'].includes(item.id)).map(item => link(item.id, item.label, dashboardUrl(item.id), item.icon))}
        <Box sx={{ height: '1px', bgcolor: palette.border, my: 1.5, mx: 1 }} />
        <Typography component='span' sx={{ px: 1.4, pb: 0.4, fontSize: 11, fontWeight: 650, color: palette.muted, letterSpacing: '.05em' }}>BUSINESS TOOLS</Typography>
        {tools.filter(item => admin || item.id === 'inventory').map(item => link(item.id, item.label, item.url, item.icon, item.aria))}
      </Box>
      <Typography sx={{ px:1.4, fontSize:13, color:palette.text, fontWeight:650, overflowWrap:'anywhere' }}>{user?.name}</Typography><Typography sx={{ px:1.4, color:palette.muted, fontSize:11, textTransform:'capitalize' }}>{user?.role}</Typography>
      <Box sx={{ borderTop: `1px solid ${palette.border}`, mt: 1, pt: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, color: palette.muted, px: 0.5 }}>
          <FiSun size={17} aria-hidden='true' />
          <Tooltip title={colorMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Switch checked={colorMode === 'dark'} onChange={(_, checked) => setColorMode(checked ? 'dark' : 'light')}
              slotProps={{ input: { role: 'switch', 'aria-label': 'Dark mode' } }}
              sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: palette.accent }, '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': { bgcolor: palette.accent }, '& .MuiSwitch-track': { bgcolor: palette.muted } }} />
          </Tooltip>
          <FiMoon size={17} aria-hidden='true' />
        </Box>
        <Tooltip title='Log out'>
          <IconButton aria-label='Log out' onClick={logout} sx={{ width: 42, height: 42, borderRadius: '9px', color: palette.muted, '&:hover': { bgcolor: palette.soft, color: palette.danger } }}><FiLogOut size={20}/></IconButton>
        </Tooltip>
      </Box>
    </Box>
  )

  return (
    <Box data-color-mode={colorMode} sx={{
      '--legato-page': palette.page, '--legato-panel': palette.panel, '--legato-soft': palette.soft,
      '--legato-text': palette.text, '--legato-muted': palette.muted, '--legato-border': palette.border,
      '--legato-accent': palette.accent, '--legato-field': palette.field, '--legato-danger': palette.danger,
      '--legato-mobile-header-height': desktop || scannerPage ? '0px' : '62px',
      minHeight: '100dvh', display: 'grid', gridTemplateColumns: desktop && !scannerPage ? '224px minmax(0, 1fr)' : 'minmax(0, 1fr)',
      bgcolor: palette.page, color: palette.text,
    }}>
      {desktop ? (
        <Box component='aside' sx={{ display:scannerPage?'none':undefined, position: 'sticky', top: 0, height: '100dvh', bgcolor: palette.panel, borderRight: `1px solid ${palette.border}`, boxSizing: 'border-box', '@media print': { display: 'none' } }}>{sidebar}</Box>
      ) : (
        <>
          <Box component='header' sx={{ position: 'sticky', top: 0, zIndex: 30, display: scannerPage?'none':'flex', alignItems: 'center', gap: 1.25, height: 62, boxSizing: 'border-box', px: 1.5, bgcolor: palette.panel, borderBottom: `1px solid ${palette.border}`, '@media print': { display: 'none' } }}>
            <IconButton aria-label='Open navigation' aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)} sx={{ color: palette.text, borderRadius: '8px', bgcolor: palette.soft, width: 42, height: 42 }}><FiMenu size={23}/></IconButton>
            <Typography sx={{ fontWeight: 700, fontSize: 16, color: palette.text }}>{currentLabel}</Typography>
            <Box sx={{ flex: 1 }} />
            <Box component='img' src='/legato-logo.png' alt='Legato Sounds and Lights' sx={{ width: 105, height: 28, objectFit: 'contain', filter: colorMode === 'light' ? 'invert(1)' : 'none' }} />
          </Box>
          <Drawer open={drawerOpen&&!scannerPage} onClose={() => setDrawerOpen(false)} slotProps={{ paper: { sx: { width: 'min(280px, 86vw)', bgcolor: palette.panel, color: palette.text, borderRight: `1px solid ${palette.border}` } } }}>{sidebar}</Drawer>
        </>
      )}
      <Box component='main' sx={{ minWidth: 0, width: '100%', '@media print': { gridColumn: '1 / -1' } }}>
        <Outlet context={{ colorMode }} />
      </Box>
    </Box>
  )
}
