import { useCallback, useTransition } from 'react'
import { logout } from '@/app/actions/auth'
import { warnOldVersion } from './old-version'

/** Cierra la sesión desde cualquier menú del panel. */
export function useLogout() {
  const [leaving, start] = useTransition()
  const leave = useCallback(
    () =>
      start(async () => {
        try {
          await logout()
        } catch (error) {
          warnOldVersion(error)
        }
      }),
    [],
  )
  return [leaving, leave] as const
}
