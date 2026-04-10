const THEME_STORAGE_KEY = 'cyber-secure:theme'
const VALID_THEMES = new Set(['dark', 'light', 'system'])

function getSystemResolvedTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function resolveTheme(theme) {
  if (theme === 'system') {
    return getSystemResolvedTheme()
  }
  return theme === 'light' ? 'light' : 'dark'
}

export function getStoredThemePreference() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY)
    if (value && VALID_THEMES.has(value)) {
      return value
    }
  } catch (_err) {
    // Ignore storage access issues and fall back to defaults.
  }
  return 'dark'
}

export function applyThemePreference(themePreference, { persist = false } = {}) {
  const selected = VALID_THEMES.has(themePreference) ? themePreference : 'dark'
  const resolved = resolveTheme(selected)

  const root = document.documentElement
  root.classList.remove('theme-dark', 'theme-light')
  root.classList.add(resolved === 'dark' ? 'theme-dark' : 'theme-light')
  root.dataset.themePreference = selected

  if (resolved === 'dark') {
    root.style.colorScheme = 'dark'
  } else {
    root.style.colorScheme = 'light'
  }

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, selected)
    } catch (_err) {
      // Ignore storage access issues.
    }
  }

  return { selected, resolved }
}

export function initTheme() {
  const selected = getStoredThemePreference()
  return applyThemePreference(selected)
}
