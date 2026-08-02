import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <div className="text-sm font-medium text-slate-700">Page not found</div>
      <Link to="/feeds" className="mt-2 inline-block text-sm text-indigo-600 hover:underline">Back to Feeds</Link>
    </div>
  )
}
