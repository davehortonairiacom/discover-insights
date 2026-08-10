import { GapNote } from './DashShell'
import { normApp as norm } from './AppIcon'

const nf = new Intl.NumberFormat()

// Calls from the MCP request log that belong to a tool — matched by name
// containment in either direction, since the log's assetName and the tool
// registry's name don't share an id.
export const callsForTool = (calls, tool) =>
  calls.filter((c) => norm(c.assetName) && norm(tool.name) && (norm(c.assetName).includes(norm(tool.name)) || norm(tool.name).includes(norm(c.assetName))))

export const callFailed = (c) => !/success|ok|^2\d\d$/i.test(String(c.status ?? ''))

// MCP tool detail sheet, laid out after the competitor's inventory drill-in:
// name + status chip, summary tiles, then a Tool Info key-value list. Shared
// by the per-app drill-in and the Platform dashboard.
export default function McpSheet({ tool, calls, onClose }) {
  const failed = calls.filter(callFailed).length
  const info = [
    ['Name', tool.name],
    ['Type', 'Model Context Protocol'],
    ['Provider', tool.provider],
    ['Endpoint', tool.apiEndpoint],
    ['Project', tool.projectName],
    ['Via gateway', tool.routeThroughACC != null ? (tool.routeThroughACC ? 'Yes' : 'No') : null],
    ['JWT forwarding', tool.useJwtForwarding != null ? (tool.useJwtForwarding ? 'Yes' : 'No') : null],
    ['Created', tool.createdAt ? new Date(tool.createdAt).toLocaleDateString() : null],
    ['ID', tool.id],
  ].filter(([, v]) => v != null && v !== '')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 ring-1 ring-slate-200">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-slate-500"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" /><path d="M12 11v9M12 11L4 6.5M12 11l8-4.5" /></svg>
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{tool.name}</h2>
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Active</span>
            </div>
            <div className="text-xs text-slate-400">MCP</div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Calls, 7d</div>
            <div className="mt-1 text-sm font-semibold tabular-nums text-slate-800">{nf.format(calls.length)}</div>
            <div className="text-[11px] text-slate-400">{failed ? <span className="text-red-600">{failed} failed</span> : 'none failed'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Category</div>
            <div className="mt-1 text-sm font-semibold text-slate-800">{tool.toolType || 'MCP'}</div>
            <div className="text-[11px] text-slate-400">{tool.provider || '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Owner</div>
            <div className="mt-1 truncate text-sm font-semibold text-slate-800">{tool.projectName || '—'}</div>
            <div className="text-[11px] text-slate-400">project</div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Access control</div>
            <div className={`mt-1 text-sm font-semibold ${tool.routeThroughACC ? 'text-emerald-600' : 'text-amber-600'}`}>{tool.routeThroughACC ? 'Gateway-routed' : 'Direct'}</div>
            <div className="text-[11px] text-slate-400">{tool.useJwtForwarding ? 'JWT forwarded' : 'no JWT forward'}</div>
          </div>
        </div>

        <h3 className="mt-6 text-sm font-semibold text-slate-800">Tool info</h3>
        <dl className="mt-2 divide-y divide-slate-100 text-sm">
          {info.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-1.5">
              <dt className="shrink-0 text-slate-400">{k}</dt>
              <dd className="truncate text-right font-medium text-slate-700" title={String(v)}>{String(v)}</dd>
            </div>
          ))}
        </dl>
        {tool.description && <p className="mt-3 text-xs text-slate-500">{tool.description}</p>}

        <GapNote>
          The competitor's approve / hold / block workflow has no wired Airia endpoint — access control here reports the tool's actual routing state rather than offering buttons that wouldn't act.
        </GapNote>
      </div>
    </div>
  )
}
