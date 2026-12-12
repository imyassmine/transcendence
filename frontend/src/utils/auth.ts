import { useOutletContext } from 'react-router-dom'

import { api, ApiError } from './api'

const AUTH = '/api/v1/auth'

export const GOOGLE_LOGIN_URL = `${AUTH}/oauth/google/login`

export type User = {
  id: string
  name: string
  email: string
  totp_enabled: boolean
}

export function login(email: string, password: string, code?: string) {
  return api.post<User>(`${AUTH}/login`, code ? { email, password, code } : { email, password })
}

export function twoFactorRequired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401 && error.message.includes('2fa required')
}

export function updateName(name: string) {
  return api.patch<User>(`${AUTH}/me`, { name })
}

export function deleteAccount() {
  return api.delete<void>(`${AUTH}/me`)
}

export function setupTwoFactor() {
  return api.post<{ otpauth_uri: string; secret: string }>(`${AUTH}/2fa/setup`, {})
}

export function enableTwoFactor(code: string) {
  return api.post<void>(`${AUTH}/2fa/enable`, { code })
}

export function disableTwoFactor(code: string) {
  return api.post<void>(`${AUTH}/2fa/disable`, { code })
}

export async function downloadMyData(): Promise<void> {
  const response = await fetch(`${AUTH}/me/export`, { credentials: 'include' })
  if (!response.ok) throw new ApiError(response.status, response.statusText)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(await response.blob())
  link.download = 'transcendence-data.json'
  link.click()
  URL.revokeObjectURL(link.href)
}

export function me() {
  return api.get<User>(`${AUTH}/me`)
}

export function logout() {
  return api.post<void>(`${AUTH}/logout`, undefined)
}

export function useUser(): User {
  return useOutletContext<User>()
}

export async function register(name: string, email: string, password: string) {
  await api.post<User>(`${AUTH}/register`, { name, email, password })
  return login(email, password)
}

export function authErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'auth.errors.network'
  if (error.status === 401) return 'auth.errors.invalidCredentials'
  if (error.status === 409) return 'auth.errors.emailTaken'
  if (error.status === 422) return 'auth.errors.invalidInput'
  return 'auth.errors.unknown'
}
