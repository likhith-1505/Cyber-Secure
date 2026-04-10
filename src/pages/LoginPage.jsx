import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { login } from '../services/auth'

function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const from = location.state?.from?.pathname || '/dashboard'

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const ok = login(username.trim(), password)
      if (!ok) {
        setError('Invalid username or password.')
        return
      }
      navigate(from, { replace: true })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(167,139,250,0.22),transparent_40%),radial-gradient(circle_at_85%_85%,rgba(109,40,217,0.3),transparent_45%)]" />

      <div className="relative w-full max-w-md animate-[fadeIn_.35s_ease-out] rounded-2xl border border-violet-500/30 bg-slate-900/75 p-6 shadow-[0_0_0_1px_rgba(167,139,250,0.12),0_30px_60px_rgba(2,6,23,0.65)] backdrop-blur md:p-7">
        <div className="mb-6 flex items-center gap-3">
          <span className="rounded-xl border border-violet-500/40 bg-violet-500/15 p-2.5 text-violet-200">
            <ShieldCheck size={18} />
          </span>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-violet-200/80">Secure Access</p>
            <h1 className="text-xl font-semibold text-slate-100">Home Intrusion Detection</h1>
          </div>
        </div>

        <p className="mb-5 text-sm text-slate-400">Sign in to access the monitoring dashboard.</p>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block space-y-1.5">
            <span className="text-xs uppercase tracking-[0.14em] text-slate-400">Username</span>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-2.5 text-sm text-slate-100 outline-none ring-violet-500/50 transition focus:border-violet-500/70 focus:ring-2"
              placeholder="Enter username"
              required
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs uppercase tracking-[0.14em] text-slate-400">Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/85 px-3 py-2.5 text-sm text-slate-100 outline-none ring-violet-500/50 transition focus:border-violet-500/70 focus:ring-2"
              placeholder="Enter password"
              required
            />
          </label>

          {error ? (
            <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-violet-500/45 bg-violet-500/20 px-4 py-2.5 text-sm font-medium text-violet-100 transition hover:bg-violet-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LockKeyhole size={15} />
            {isSubmitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default LoginPage
