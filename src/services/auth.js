const AUTH_STORAGE_KEY = 'cyber-secure:auth-session'

const DEMO_CREDENTIALS = {
  username: 'Asta',
  password: 'asta15',
}

export function isAuthenticated() {
  return localStorage.getItem(AUTH_STORAGE_KEY) === 'true'
}

export function login(username, password) {
  const valid = username === DEMO_CREDENTIALS.username && password === DEMO_CREDENTIALS.password
  if (valid) {
    localStorage.setItem(AUTH_STORAGE_KEY, 'true')
  }
  return valid
}

export function logout() {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}

export { DEMO_CREDENTIALS }
