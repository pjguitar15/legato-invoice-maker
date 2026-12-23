import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useEffect } from 'react'
import { getDashboardView } from './components/businessNavigation'
import './App.css'
import BusinessManager from './pages/BusinessManager'
import CreateInvoice from './pages/CreateInvoice'
import PackageTemplateSelection from './pages/PackageTemplateSelection'
import ReviewInvoice from './pages/ReviewInvoice'
import Inventory from './pages/Inventory'
import Login, { PasswordPage } from './pages/Login'
import Team from './pages/Team'
import CrewSchedule from './pages/CrewSchedule'
import AuthProvider from './auth/AuthProvider'
import { useAuth } from './auth/context'
import ProtectedRoute from './components/ProtectedRoute'
import BusinessShell from './components/BusinessShell'

function Dashboard() { return useAuth().user?.role === 'admin' ? <BusinessManager /> : <CrewSchedule /> }

function App() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    const receipt = new URLSearchParams(search).get('documentType') === 'acknowledgement-receipt'
    const document = receipt ? 'Receipt' : 'Invoice'
    const view = getDashboardView(search)
    const title = pathname === '/' ? view[0].toUpperCase() + view.slice(1)
      : pathname === '/login' ? 'Sign in'
      : pathname === '/inventory/scan' ? 'Equipment scanner'
      : pathname === '/inventory' ? 'Inventory'
      : pathname === '/team' ? 'Team'
      : pathname === '/set-password' || pathname === '/forgot-password' ? 'Password'
      : pathname.endsWith('/review') ? document + ' preview'
      : pathname.startsWith('/package/') ? document + ' editor'
      : document
    window.document.title = title + ' | Legato Sounds & Lights'
  }, [pathname, search])

  return (
    <AuthProvider>
      <Routes>
        <Route path='/login' element={<Login />} />
        <Route path='/set-password' element={<PasswordPage />} />
        <Route path='/forgot-password' element={<PasswordPage reset />} />
        <Route element={<ProtectedRoute><BusinessShell /></ProtectedRoute>}>
          <Route path='/' element={<Dashboard />} />
          <Route path='/team' element={<Team />} />
          <Route path='/inventory/:mode?' element={<Inventory />} />
          <Route path='/invoice-templates' element={<PackageTemplateSelection />} />
          <Route path='/package/:packageId' element={<CreateInvoice />} />
          <Route path='/package/:packageId/review' element={<ReviewInvoice />} />
        </Route>
        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </AuthProvider>
  )
}

export default App
