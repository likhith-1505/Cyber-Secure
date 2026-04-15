import { useEffect, useState } from 'react'
import {
  API_BASE_URL,
  createEmployee,
  deleteEmployee,
  fetchEmployees,
  updateEmployee,
} from '../services/api'

const emptyForm = {
  full_name: '',
  designation: '',
  department: '',
  badge_id: '',
  status: 'authorized',
  reference_photo: '',
  notes: '',
}

const statuses = ['authorized', 'restricted', 'watchlist']

function statusPillClasses(status) {
  if (status === 'authorized') {
    return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
  }
  if (status === 'restricted') {
    return 'border-amber-500/40 bg-amber-500/10 text-amber-200'
  }
  return 'border-rose-500/40 bg-rose-500/10 text-rose-200'
}

function resolvePhotoUrl(path) {
  const raw = String(path || '').trim()
  if (!raw) {
    return ''
  }
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return raw
  }
  if (raw.startsWith('/')) {
    return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
  }
  return `${API_BASE_URL}/api/camera/intelligence/view?image_path=${encodeURIComponent(raw)}`
}

function previewNotes(value) {
  const text = (value || '').trim()
  if (!text) {
    return 'No notes provided'
  }
  return text.length > 100 ? `${text.slice(0, 97)}...` : text
}

function EmployeeDirectoryPage() {
  const [employees, setEmployees] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [formErrors, setFormErrors] = useState({})

  const loadEmployees = async () => {
    setIsLoading(true)
    setError('')
    try {
      const payload = await fetchEmployees()
      setEmployees(payload.employees)
    } catch (err) {
      setError(err?.message || 'Unable to load employee records')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadEmployees()
  }, [])

  const validateForm = () => {
    const nextErrors = {}

    if ((form.full_name || '').trim().length < 2) {
      nextErrors.full_name = 'Full name must be at least 2 characters.'
    }
    if ((form.designation || '').trim().length < 2) {
      nextErrors.designation = 'Role/designation must be at least 2 characters.'
    }
    if ((form.department || '').trim().length < 2) {
      nextErrors.department = 'Department must be at least 2 characters.'
    }
    if ((form.badge_id || '').trim().length < 2) {
      nextErrors.badge_id = 'Badge ID must be at least 2 characters.'
    }
    if (!statuses.includes((form.status || '').trim().toLowerCase())) {
      nextErrors.status = 'Status must be authorized, restricted, or watchlist.'
    }

    setFormErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const updateFormField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    setFormErrors((prev) => {
      if (!prev[field]) {
        return prev
      }
      const copy = { ...prev }
      delete copy[field]
      return copy
    })
  }

  const handleCreate = async (event) => {
    event.preventDefault()
    if (!validateForm()) {
      setMessage('')
      setError('Please correct the highlighted fields and try again.')
      return
    }

    setIsSaving(true)
    setError('')
    setMessage('')
    try {
      await createEmployee({
        full_name: form.full_name.trim(),
        designation: form.designation.trim(),
        department: form.department.trim(),
        badge_id: form.badge_id.trim(),
        status: form.status.trim().toLowerCase(),
        reference_photo: form.reference_photo.trim(),
        notes: form.notes.trim(),
      })
      setMessage('Employee record added successfully.')
      setForm(emptyForm)
      setFormErrors({})
      await loadEmployees()
    } catch (err) {
      setError(err?.message || 'Unable to create employee record')
    } finally {
      setIsSaving(false)
    }
  }

  const handleStatusChange = async (recordId, status) => {
    setError('')
    try {
      await updateEmployee(recordId, { status })
      await loadEmployees()
    } catch (err) {
      setError(err?.message || 'Unable to update employee status')
    }
  }

  const handleDelete = async (recordId) => {
    setError('')
    try {
      await deleteEmployee(recordId)
      await loadEmployees()
    } catch (err) {
      setError(err?.message || 'Unable to delete employee record')
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Employee Directory and Watchlist</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manual analyst reference only. No biometric identification or automatic face matching.
        </p>
      </div>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
        <h2 className="text-sm font-semibold text-slate-200">Add Employee Record</h2>
        <p className="mt-1 text-xs text-slate-400">These records are used by analysts for manual camera review only.</p>
        <form onSubmit={handleCreate} className="mt-3 grid gap-3 lg:grid-cols-2">
          <label className="text-xs text-slate-300">
            Full name
            <input
              required
              value={form.full_name}
              onChange={(event) => updateFormField('full_name', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
            {formErrors.full_name ? <span className="mt-1 block text-rose-300">{formErrors.full_name}</span> : null}
          </label>
          <label className="text-xs text-slate-300">
            Role / designation
            <input
              required
              value={form.designation}
              onChange={(event) => updateFormField('designation', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
            {formErrors.designation ? <span className="mt-1 block text-rose-300">{formErrors.designation}</span> : null}
          </label>
          <label className="text-xs text-slate-300">
            Department
            <input
              required
              value={form.department}
              onChange={(event) => updateFormField('department', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
            {formErrors.department ? <span className="mt-1 block text-rose-300">{formErrors.department}</span> : null}
          </label>
          <label className="text-xs text-slate-300">
            Employee / badge ID
            <input
              required
              value={form.badge_id}
              onChange={(event) => updateFormField('badge_id', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
            {formErrors.badge_id ? <span className="mt-1 block text-rose-300">{formErrors.badge_id}</span> : null}
          </label>
          <label className="text-xs text-slate-300">
            Access status
            <select
              value={form.status}
              onChange={(event) => updateFormField('status', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            >
              {statuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
            {formErrors.status ? <span className="mt-1 block text-rose-300">{formErrors.status}</span> : null}
          </label>
          <label className="text-xs text-slate-300">
            Reference photo URL/path (optional)
            <input
              value={form.reference_photo}
              onChange={(event) => updateFormField('reference_photo', event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
          </label>
          <label className="text-xs text-slate-300 lg:col-span-2">
            Analyst notes (optional)
            <textarea
              value={form.notes}
              onChange={(event) => updateFormField('notes', event.target.value)}
              className="mt-1 min-h-[90px] w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/50"
            />
          </label>
          <button
            type="submit"
            disabled={isSaving}
            className="w-fit rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-sm text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60"
          >
            {isSaving ? 'Saving...' : 'Add Employee'}
          </button>
        </form>
        {message ? <p className="mt-3 text-sm text-emerald-300">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}
      </article>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.35)]">
        <h2 className="text-sm font-semibold text-slate-200">Directory Records</h2>
        {isLoading ? (
          <p className="mt-3 text-sm text-slate-400">Loading employee records...</p>
        ) : employees.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No records yet.</p>
        ) : (
          <>
            <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {employees.slice(0, 6).map((employee) => (
                <article key={`card-${employee.record_id}`} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="mb-2 flex items-center gap-3">
                    <div className="h-12 w-12 overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
                      {resolvePhotoUrl(employee.reference_photo) ? (
                        <img
                          src={resolvePhotoUrl(employee.reference_photo)}
                          alt={employee.full_name}
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">N/A</div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-100">{employee.full_name}</p>
                      <p className="truncate text-xs text-slate-400">{employee.designation}</p>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-slate-300">
                    <p>Department: {employee.department}</p>
                    <p>Badge ID: {employee.badge_id}</p>
                    <span className={[
                      'inline-flex rounded-full border px-2 py-0.5 text-[11px]',
                      statusPillClasses(employee.status),
                    ].join(' ')}>
                      {employee.status}
                    </span>
                    <p className="pt-1 text-slate-400">{previewNotes(employee.notes)}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm text-slate-200">
              <thead className="text-xs uppercase tracking-[0.12em] text-slate-400">
                <tr>
                  <th className="pb-2">Photo</th>
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Role</th>
                  <th className="pb-2">Department</th>
                  <th className="pb-2">Badge ID</th>
                  <th className="pb-2">Status</th>
                  <th className="pb-2">Reference Photo</th>
                  <th className="pb-2">Notes</th>
                  <th className="pb-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.record_id} className="border-t border-slate-800 align-top">
                    <td className="py-2">
                      <div className="h-10 w-10 overflow-hidden rounded-md border border-slate-700 bg-slate-900">
                        {resolvePhotoUrl(employee.reference_photo) ? (
                          <img
                            src={resolvePhotoUrl(employee.reference_photo)}
                            alt={employee.full_name}
                            onError={(event) => {
                              event.currentTarget.style.display = 'none'
                            }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">N/A</div>
                        )}
                      </div>
                    </td>
                    <td className="py-2">{employee.full_name}</td>
                    <td className="py-2">{employee.designation}</td>
                    <td className="py-2">{employee.department}</td>
                    <td className="py-2">{employee.badge_id}</td>
                    <td className="py-2">
                      <select
                        value={employee.status}
                        onChange={(event) => handleStatusChange(employee.record_id, event.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        {statuses.map((status) => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                      <div className="mt-1">
                        <span className={[
                          'inline-flex rounded-full border px-2 py-0.5 text-[11px]',
                          statusPillClasses(employee.status),
                        ].join(' ')}>
                          {employee.status}
                        </span>
                      </div>
                    </td>
                    <td className="py-2">
                      {resolvePhotoUrl(employee.reference_photo) ? (
                        <a
                          href={resolvePhotoUrl(employee.reference_photo)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-violet-300 hover:text-violet-200"
                        >
                          Open photo
                        </a>
                      ) : (
                        <span className="text-slate-500">N/A</span>
                      )}
                    </td>
                    <td className="py-2 max-w-[280px] whitespace-pre-wrap text-xs text-slate-300">
                      {previewNotes(employee.notes)}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => handleDelete(employee.record_id)}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-xs text-rose-200 hover:bg-rose-500/20"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </article>

      <article className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-5">
        <h2 className="text-sm font-semibold text-violet-200">Future Scope (Non-functional Placeholder)</h2>
        <p className="mt-2 text-sm text-violet-100/90">
          Upcoming: automated watchlist matching and external criminal database integration.
        </p>
        <p className="mt-1 text-xs text-violet-100/80">
          This project currently supports manual analyst review only. No biometric identification is implemented.
        </p>
      </article>
    </section>
  )
}

export default EmployeeDirectoryPage