import { Bell, LogOut, Menu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { pageTitles } from '../../config/navigation'
import NotificationToastStack from '../notifications/NotificationToastStack'
import { getAlertSeverityBadgeClasses } from '../../utils/alertStyles'
import { formatToIST } from '../../utils/timeFormat'
import {
  clearAllNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeSecurityDataChanged,
} from '../../services/api'
import { logout } from '../../services/auth'

function TopHeader({ onOpenMenu }) {
  const location = useLocation()
  const navigate = useNavigate()
  const currentTitle = pageTitles[location.pathname] ?? 'Dashboard'
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [toastQueue, setToastQueue] = useState([])
  const [unread, setUnread] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [isActionLoading, setIsActionLoading] = useState(false)
  const [error, setError] = useState('')
  const hasLoadedRef = useRef(false)
  const knownNotificationIdsRef = useRef(new Set())
  const toastTimersRef = useRef(new Map())
  const isFetchingRef = useRef(false)
  const notificationListRef = useRef(null)

  const dismissToast = (toastId) => {
    const activeTimer = toastTimersRef.current.get(toastId)
    if (activeTimer) {
      window.clearTimeout(activeTimer)
      toastTimersRef.current.delete(toastId)
    }

    setToastQueue((current) => current.filter((toast) => toast.toastId !== toastId))
  }

  const queueToasts = (newNotifications) => {
    if (newNotifications.length === 0) {
      return
    }

    const now = Date.now()
    const nextToasts = newNotifications.slice(0, 3).map((item, index) => ({
      toastId: `${item.id}-${now}-${index}`,
      title: item.title,
      message: item.message,
      severity: item.severity,
      timestamp: item.timestamp,
    }))

    setToastQueue((current) => [...nextToasts, ...current].slice(0, 4))

    nextToasts.forEach((toast) => {
      const timer = window.setTimeout(() => {
        dismissToast(toast.toastId)
      }, 5500)
      toastTimersRef.current.set(toast.toastId, timer)
    })
  }

  const getNotificationTarget = (item) => {
    const alertId = item.related_alert_id || item.alert_id
    if (alertId) {
      return `/alerts?alert=${encodeURIComponent(alertId)}`
    }

    const eventId = item.related_event_id || item.event_id
    if (eventId) {
      return `/event-logs?event=${encodeURIComponent(eventId)}`
    }

    return ''
  }

  const loadNotifications = async (options = {}) => {
    const { showLoading = false } = options
    if (isFetchingRef.current) {
      return
    }

    isFetchingRef.current = true
    if (showLoading) {
      setIsLoading(true)
    }
    setError('')

    try {
      const payload = await fetchNotifications(30)

      const nextIds = new Set(payload.notifications.map((item) => item.id))
      if (!hasLoadedRef.current) {
        hasLoadedRef.current = true
      } else {
        const newItems = payload.notifications.filter(
          (item) => !knownNotificationIdsRef.current.has(item.id),
        )
        queueToasts(newItems)
      }

      knownNotificationIdsRef.current = nextIds
      setNotifications(payload.notifications)
      setUnread(payload.unread)
    } catch {
      setError('Unable to load notifications')
    } finally {
      if (showLoading) {
        setIsLoading(false)
      }
      isFetchingRef.current = false
    }
  }

  const handleOpenNotifications = async () => {
    if (!isOpen) {
      // Reset scroll position to top when opening panel
      if (notificationListRef.current) {
        notificationListRef.current.scrollTop = 0
      }
      await loadNotifications({ showLoading: true })
    }
    setIsOpen((prev) => !prev)
  }

  const handleMarkRead = async (notificationId) => {
    try {
      await markNotificationRead(notificationId)
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notificationId
            ? {
                ...item,
                read: true,
              }
            : item,
        ),
      )
      setUnread((prev) => Math.max(0, prev - 1))
    } catch {
      // Keep current panel state on mark-read failure.
    }
  }

  const handleNotificationClick = async (item) => {
    if (!item.read) {
      await handleMarkRead(item.id)
    }

    const target = getNotificationTarget(item)
    if (target) {
      setIsOpen(false)
      navigate(target)
    }
  }

  const handleMarkAllRead = async () => {
    setIsActionLoading(true)
    try {
      await markAllNotificationsRead()
      await loadNotifications()
    } catch {
      setError('Unable to mark all notifications as read')
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleClearAll = async () => {
    setIsActionLoading(true)
    try {
      await clearAllNotifications()
      await loadNotifications()
    } catch {
      setError('Unable to clear notifications')
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    loadNotifications()
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => {
      loadNotifications()
    }, 15000)

    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    return subscribeSecurityDataChanged(() => {
      loadNotifications()
    })
  }, [])

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timer) => {
        window.clearTimeout(timer)
      })
      toastTimersRef.current.clear()
    }
  }, [])

  return (
    <>
      <NotificationToastStack toasts={toastQueue} onDismiss={dismissToast} />
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/70 px-4 py-3 backdrop-blur md:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenMenu}
              className="inline-flex rounded-lg border border-slate-700 p-2 text-slate-300 hover:border-slate-600 hover:text-white lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-slate-500">
                Intrusion Detection
              </p>
              <h1 className="text-lg font-semibold text-slate-100">{currentTitle}</h1>
            </div>
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
              title="Logout"
            >
              <LogOut size={15} />
              Logout
            </button>

            <button
              type="button"
              onClick={handleOpenNotifications}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:border-violet-500/50 hover:text-slate-100"
            >
              <span className="relative inline-flex">
                <Bell size={16} />
                {unread > 0 ? (
                  <span className="absolute -right-1.5 -top-1.5 inline-flex min-h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
                    {unread > 99 ? '99+' : unread}
                  </span>
                ) : null}
              </span>
              Notifications
            </button>

            {isOpen ? (
              <div className="absolute right-0 top-full z-30 mt-2 w-[min(92vw,360px)] rounded-2xl border border-slate-800 bg-slate-950/95 p-3 shadow-[0_20px_45px_rgba(2,6,23,0.65)]">
                <div className="mb-3">
                  <p className="text-sm font-semibold text-slate-100">Security Notifications</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      disabled={isActionLoading || notifications.length === 0 || unread === 0}
                      className="whitespace-nowrap text-[11px] text-violet-200 hover:text-violet-100 disabled:cursor-not-allowed disabled:text-slate-600"
                    >
                      Mark all as read
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      disabled={isActionLoading || notifications.length === 0}
                      className="whitespace-nowrap text-[11px] text-rose-300 hover:text-rose-200 disabled:cursor-not-allowed disabled:text-slate-600"
                    >
                      Clear all
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      className="whitespace-nowrap text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                </div>

                {isLoading ? (
                  <p className="py-5 text-center text-xs text-slate-400">Loading notifications...</p>
                ) : error ? (
                  <p className="py-5 text-center text-xs text-rose-300">{error}</p>
                ) : notifications.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-400">No notifications yet.</p>
                ) : (
                  <div
                    ref={notificationListRef}
                    className="max-h-96 space-y-2 overflow-y-auto pr-1"
                  >
                    {notifications.map((item) => (
                      <article
                        key={item.id}
                        onClick={() => handleNotificationClick(item)}
                        className={[
                          'rounded-xl border bg-slate-900/70 px-3 py-2.5',
                          item.read ? 'border-slate-800' : 'border-violet-500/30',
                          'cursor-pointer hover:border-violet-500/40',
                        ].join(' ')}
                      >
                        <div className="mb-1 flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-slate-100">{item.title}</p>
                          <span
                            className={[
                              'rounded-full border px-2 py-0.5 text-[10px]',
                              getAlertSeverityBadgeClasses(item.severity),
                            ].join(' ')}
                          >
                            {item.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">{item.message}</p>
                        <div className="mt-2 flex items-center justify-between">
                          <p className="text-[11px] text-slate-400">{formatToIST(item.timestamp)}</p>
                          {item.read ? (
                            <span className="text-[11px] text-slate-500">Read</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-violet-200">Unread</span>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  handleMarkRead(item.id)
                                }}
                                className="rounded-md border border-violet-500/35 bg-violet-500/10 px-2 py-1 text-[11px] text-violet-200 hover:bg-violet-500/20"
                              >
                                Mark read
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </header>
    </>
  )
}

export default TopHeader
