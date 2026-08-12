import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import './index.css'
import App from './App'
import Feeds from './pages/Feeds'
import FeedDetail from './pages/FeedDetail'
import Discovery from './pages/dashboard/Discovery'
import Posture from './pages/dashboard/Posture'
import Trends from './pages/dashboard/Trends'
import BetaIndex from './pages/beta/BetaIndex'
import AiDiscoveryBeta from './pages/beta/AiDiscoveryBeta'
import AppDetailBeta from './pages/beta/AppDetailBeta'
import UserDetailBeta from './pages/beta/UserDetailBeta'
import ExecAdoptionBeta from './pages/beta/ExecAdoptionBeta'
import ExecGovernanceBeta from './pages/beta/ExecGovernanceBeta'
import UserRiskBeta from './pages/beta/UserRiskBeta'
import ShadowGovernedBeta from './pages/beta/ShadowGovernedBeta'
import PrivacyExposureBeta from './pages/beta/PrivacyExposureBeta'
import PlatformMcpBeta from './pages/beta/PlatformMcpBeta'
import FinOpsBeta from './pages/beta/FinOpsBeta'
import RemediationBeta from './pages/beta/RemediationBeta'
import Settings from './pages/Settings'
import NotFound from './pages/NotFound'

// Preserves the sub-path when redirecting /beta/... to /insights/...
function BetaRedirect() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={`${pathname.replace(/^\/beta/, '/insights')}${search}${hash}`} replace />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<App />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          {/* The Shadow AI dashboard — three executive screens over one feed union. */}
          <Route path="/dashboard" element={<Discovery />} />
          <Route path="/dashboard/posture" element={<Posture />} />
          <Route path="/dashboard/trends" element={<Trends />} />
          <Route path="/feeds" element={<Feeds />} />
          <Route path="/feeds/:feedId" element={<FeedDetail />} />
          {/* Insights — the persona dashboards. This section used to live at
              /beta while the old fifteen-report catalog held /insights; the
              catalog is gone, so these take the name and the path. */}
          <Route path="/insights" element={<BetaIndex />} />
          <Route path="/insights/ai-discovery" element={<AiDiscoveryBeta />} />
          <Route path="/insights/ai-discovery/user/:email" element={<UserDetailBeta />} />
          <Route path="/insights/ai-discovery/:app" element={<AppDetailBeta />} />
          <Route path="/insights/exec-adoption" element={<ExecAdoptionBeta />} />
          <Route path="/insights/exec-governance" element={<ExecGovernanceBeta />} />
          <Route path="/insights/user-risk" element={<UserRiskBeta />} />
          <Route path="/insights/shadow-governed" element={<ShadowGovernedBeta />} />
          <Route path="/insights/privacy-exposure" element={<PrivacyExposureBeta />} />
          <Route path="/insights/platform-mcp" element={<PlatformMcpBeta />} />
          <Route path="/insights/finops-spend" element={<FinOpsBeta />} />
          <Route path="/insights/remediation" element={<RemediationBeta />} />

          {/* Old /beta links and bookmarks keep working. `*` carries the rest of
              the path through, so /beta/ai-discovery/user/x@y lands correctly. */}
          <Route path="/beta" element={<Navigate to="/insights" replace />} />
          <Route path="/beta/*" element={<BetaRedirect />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
