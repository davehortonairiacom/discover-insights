import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import App from './App'
import Feeds from './pages/Feeds'
import FeedDetail from './pages/FeedDetail'
import Insights from './pages/Insights'
import InsightDetail from './pages/InsightDetail'
import CoverageDashboard from './pages/CoverageDashboard'
import Settings from './pages/Settings'
import NotFound from './pages/NotFound'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<App />}>
          <Route path="/" element={<Navigate to="/feeds" replace />} />
          <Route path="/feeds" element={<Feeds />} />
          <Route path="/feeds/:feedId" element={<FeedDetail />} />
          <Route path="/insights" element={<Insights />} />
          {/* Dashboards are per-insight and hand-built, so they route above the
              generic detail page rather than being generated from the catalog. */}
          <Route path="/insights/coverage-confidence/dashboard" element={<CoverageDashboard />} />
          <Route path="/insights/:insightId" element={<InsightDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
