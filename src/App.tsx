import { Navigate, Route, Routes } from 'react-router'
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
