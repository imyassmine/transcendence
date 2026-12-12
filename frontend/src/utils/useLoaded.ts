import { useCallback, useEffect, useState } from 'react'

import { ApiError } from './api'

export type Loaded<T> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ready'; data: T }

export function useLoaded<T>(load: () => Promise<T>): [Loaded<T>, () => void] {
  const [state, setState] = useState<Loaded<T>>({ status: 'loading' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    load()
      .then((data) => current && setState({ status: 'ready', data }))
      .catch((error: unknown) => {
        if (!current) return
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 422)
        setState({ status: missing ? 'missing' : 'error' })
      })
    return () => {
      current = false
    }
  }, [load, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  return [state, reload]
}
