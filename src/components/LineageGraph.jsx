import { useState } from 'react'

// Lineage graph in plain SVG, same dependency-free approach as Donut/Radar.
// Three layers: a subject (the user) → the applications they touch → the
// services behind those apps (MCP servers, OAuth grants). Clicking an app
// focuses its connections; clicking the background clears the focus.
//
//   apps:     [{ name, domain, events }]
//   services: [{ id, name, kind: 'mcp' | 'grant', viaApps: [appName], direct }]
//             `direct` marks a service the user calls without an app in
//             between (their own MCP requests) — drawn from the user node.
const W = 780
const ROW = 48
const NODE_W = 170
const X = { user: 16, app: 300, svc: 594 }

const trunc = (s, n = 19) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s))
const hueOf = (name) => [...String(name || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)

function edgePath(x1, y1, x2, y2) {
  const mx = (x1 + x2) / 2
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`
}

export default function LineageGraph({ userLabel, apps, services }) {
  const [focus, setFocus] = useState(null)
  const rows = Math.max(apps.length, services.length, 1)
  const H = rows * ROW + 40
  const yAt = (i, count) => 20 + (H - 40) * (count <= 1 ? 0.5 : i / (count - 1))
  const appY = new Map(apps.map((a, i) => [a.name, yAt(i, apps.length)]))
  const svcY = new Map(services.map((s, i) => [s.id, yAt(i, services.length)]))
  const userY = H / 2

  const svcActive = (s) => !focus || s.viaApps.includes(focus)
  const kindColor = (k) => (k === 'grant' ? '#f59e0b' : '#0ea5e9')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Lineage for ${userLabel}`}
      onClick={() => setFocus(null)}>
      {/* user → app edges */}
      {apps.map((a) => (
        <path key={`ua-${a.name}`} d={edgePath(X.user + NODE_W, userY, X.app, appY.get(a.name))}
          fill="none" stroke="#818cf8" strokeWidth={1 + Math.min(4, Math.log2((a.events || 0) + 1))}
          opacity={!focus || focus === a.name ? 0.6 : 0.12} />
      ))}
      {/* app → service and user → service (direct) edges */}
      {services.map((s) => (
        <g key={`e-${s.id}`}>
          {s.viaApps.map((appName) => appY.has(appName) && (
            <path key={`${s.id}-${appName}`} d={edgePath(X.app + NODE_W, appY.get(appName), X.svc, svcY.get(s.id))}
              fill="none" stroke={kindColor(s.kind)} strokeWidth="1.5"
              opacity={!focus || focus === appName ? 0.55 : 0.12} />
          ))}
          {s.direct && (
            <path d={edgePath(X.user + NODE_W, userY, X.svc, svcY.get(s.id))}
              fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3"
              opacity={focus ? 0.12 : 0.5} />
          )}
        </g>
      ))}

      {/* user node */}
      <g>
        <rect x={X.user} y={userY - 19} width={NODE_W} height="38" rx="10" fill="#eef2ff" stroke="#c7d2fe" />
        <circle cx={X.user + 19} cy={userY} r="10" fill="#6366f1" />
        <text x={X.user + 19} y={userY + 3} textAnchor="middle" className="fill-white text-[9px] font-bold">
          {String(userLabel).slice(0, 2).toUpperCase()}
        </text>
        <text x={X.user + 36} y={userY + 3.5} className="fill-slate-700 text-[11px] font-semibold">{trunc(userLabel, 16)}</text>
      </g>

      {/* app nodes — click to focus that app's services */}
      {apps.map((a) => {
        const y = appY.get(a.name)
        const dim = focus && focus !== a.name
        return (
          <g key={a.name} className="cursor-pointer" opacity={dim ? 0.35 : 1}
            onClick={(e) => { e.stopPropagation(); setFocus(focus === a.name ? null : a.name) }}>
            <rect x={X.app} y={y - 19} width={NODE_W} height="38" rx="10" fill="white"
              stroke={focus === a.name ? '#6366f1' : '#e2e8f0'} strokeWidth={focus === a.name ? 2 : 1} />
            <circle cx={X.app + 19} cy={y} r="10" fill={`hsl(${hueOf(a.name)} 60% 92%)`} />
            <text x={X.app + 19} y={y + 3} textAnchor="middle" style={{ fill: `hsl(${hueOf(a.name)} 60% 40%)` }} className="text-[9px] font-bold">
              {String(a.name).charAt(0).toUpperCase()}
            </text>
            {a.domain && <image href={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(a.domain)}&sz=32`} x={X.app + 11} y={y - 8} width="16" height="16" />}
            <text x={X.app + 36} y={y - 1} className="fill-slate-700 text-[11px] font-semibold">{trunc(a.name)}</text>
            <text x={X.app + 36} y={y + 11} className="fill-slate-400 text-[9px]">{a.events} events</text>
          </g>
        )
      })}

      {/* service nodes */}
      {services.map((s) => {
        const y = svcY.get(s.id)
        const active = svcActive(s) || (s.direct && !focus)
        return (
          <g key={s.id} opacity={active ? 1 : 0.25}>
            <rect x={X.svc} y={y - 19} width={NODE_W} height="38" rx="10"
              fill={s.kind === 'grant' ? '#fffbeb' : '#f0f9ff'} stroke={s.kind === 'grant' ? '#fde68a' : '#bae6fd'} />
            {s.kind === 'mcp' ? (
              <path d={`M${X.svc + 19},${y - 8} l7,4 v8 l-7,4 l-7,-4 v-8 z`} fill="none" stroke="#0284c7" strokeWidth="1.5" />
            ) : (
              <circle cx={X.svc + 19} cy={y} r="7" fill="none" stroke="#d97706" strokeWidth="1.5" />
            )}
            <text x={X.svc + 34} y={y - 1} className="fill-slate-700 text-[11px] font-semibold">{trunc(s.name)}</text>
            <text x={X.svc + 34} y={y + 11} className="fill-slate-400 text-[9px]">
              {s.kind === 'grant' ? 'OAuth grant' : 'MCP service'}{s.direct ? ' · called directly' : ''}
            </text>
          </g>
        )
      })}

      {apps.length === 0 && (
        <text x={W / 2} y={H / 2} textAnchor="middle" className="fill-slate-400 text-[12px]">No application activity to draw.</text>
      )}
    </svg>
  )
}
