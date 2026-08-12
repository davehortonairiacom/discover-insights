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
import McpRegisterDashboard from './pages/dash/McpRegisterDashboard'
import ModelDeprecationDashboard from './pages/dash/ModelDeprecationDashboard'
import CredentialRegisterDashboard from './pages/dash/CredentialRegisterDashboard'
import DeviceWatchlistDashboard from './pages/dash/DeviceWatchlistDashboard'
import AdoptionCurveDashboard from './pages/dash/AdoptionCurveDashboard'
import Settings from './pages/Settings'
import NotFound from './pages/NotFound'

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
          <Route path="/insights" element={<Insights />} />
          {/* Dashboards are per-insight and hand-built, so they route above the
              generic detail page rather than being generated from the catalog. */}
          <Route path="/insights/coverage-confidence/dashboard" element={<CoverageDashboard />} />
          <Route path="/insights/mcp-register/dashboard" element={<McpRegisterDashboard />} />
          <Route path="/insights/model-deprecation/dashboard" element={<ModelDeprecationDashboard />} />
          <Route path="/insights/credential-register/dashboard" element={<CredentialRegisterDashboard />} />
          <Route path="/insights/ungoverned-devices/dashboard" element={<DeviceWatchlistDashboard />} />
          <Route path="/insights/adoption-curve/dashboard" element={<AdoptionCurveDashboard />} />
          <Route path="/insights/:insightId" element={<InsightDetail />} />
          {/* Insights Beta — dashboards derived from competitor screens. */}
          <Route path="/beta" element={<BetaIndex />} />
          <Route path="/beta/ai-discovery" element={<AiDiscoveryBeta />} />
          <Route path="/beta/ai-discovery/user/:email" element={<UserDetailBeta />} />
          <Route path="/beta/ai-discovery/:app" element={<AppDetailBeta />} />
          <Route path="/beta/exec-adoption" element={<ExecAdoptionBeta />} />
          <Route path="/beta/exec-governance" element={<ExecGovernanceBeta />} />
          <Route path="/beta/user-risk" element={<UserRiskBeta />} />
          <Route path="/beta/shadow-governed" element={<ShadowGovernedBeta />} />
          <Route path="/beta/privacy-exposure" element={<PrivacyExposureBeta />} />
          <Route path="/beta/platform-mcp" element={<PlatformMcpBeta />} />
          <Route path="/beta/finops-spend" element={<FinOpsBeta />} />
          <Route path="/beta/remediation" element={<RemediationBeta />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
