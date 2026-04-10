import { useEffect, useRef } from 'react'

/**
 * Hook for lightweight auto-refresh on mounted components
 * Prevents overlapping requests and cleans up on unmount
 *
 * @param {Function} callback - Function to call on each refresh interval
 * @param {number} intervalMs - Interval in milliseconds (default 12000 = 12 seconds)
 * @param {boolean} enabled - Whether auto-refresh is enabled (default true)
 */
export function useAutoRefresh(callback, intervalMs = 12000, enabled = true) {
  const intervalId = useRef(null)
  const isRequestInFlight = useRef(false)
  const callbackRef = useRef(callback)

  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) {
      return
    }

    // Start interval immediately after mount
    intervalId.current = setInterval(async () => {
      if (typeof document !== 'undefined' && document.hidden) {
        return
      }

      // Prevent overlapping requests
      if (isRequestInFlight.current) {
        return
      }

      isRequestInFlight.current = true

      try {
        await callbackRef.current()
      } catch (_err) {
        // Silent fail on auto-refresh to avoid disrupting user experience
      } finally {
        isRequestInFlight.current = false
      }
    }, intervalMs)

    // Cleanup on unmount or when enabled changes
    return () => {
      if (intervalId.current) {
        clearInterval(intervalId.current)
      }
    }
  }, [intervalMs, enabled])
}
