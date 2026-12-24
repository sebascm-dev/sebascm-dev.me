const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' })

/** How long ago something was saved, in words. */
export function ago(time: number): string {
  const minutes = Math.round((time - Date.now()) / 60_000)
  if (minutes > -1) return 'ahora mismo'
  if (minutes > -60) return relative.format(minutes, 'minute')
  if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), 'hour')
  return relative.format(Math.round(minutes / 60 / 24), 'day')
}
