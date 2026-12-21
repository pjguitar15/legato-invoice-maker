import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useEffect } from 'react'
import { getDashboardView } from './components/businessNavigation'
import './App.css'
import BusinessManager from './pages/BusinessManager'
import CreateInvoice from './pages/CreateInvoice'
import PackageTemplateSelection from './pages/PackageTemplateSelection'
import ReviewInvoice from './pages/ReviewInvoice'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import ProtectedRoute from './components/ProtectedRoute'
import BusinessShell from './components/BusinessShell'

function App() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    const receipt = new URLSearchParams(search).get('documentType') === 'acknowledgement-receipt'
    const document = receipt ? 'Receipt' : 'Invoice'
    const view = getDashboardView(search)
    const title = pathname === '/' ? view[0].toUpperCase() + view.slice(1)
      : pathname === '/login' ? 'Sign in'
      : pathname === '/inventory' ? 'Inventory'
      : pathname.endsWith('/review') ? document + ' preview'
      : pathname.startsWith('/package/') ? document + ' editor'
      : document
    window.document.title = title + ' | Legato Sounds & Lights'
  }, [pathname, search])

  return (
    <>
      <Routes>
        <Route path='/login' element={<Login />} />
        <Route element={<ProtectedRoute><BusinessShell /></ProtectedRoute>}>
          <Route path='/' element={<BusinessManager />} />
          <Route path='/inventory' element={<Inventory />} />
          <Route path='/invoice-templates' element={<PackageTemplateSelection />} />
          <Route path='/package/:packageId' element={<CreateInvoice />} />
          <Route path='/package/:packageId/review' element={<ReviewInvoice />} />
        </Route>
        <Route path='*' element={<Navigate to='/' replace />} />
      </Routes>
    </>
  )
}

export default App
