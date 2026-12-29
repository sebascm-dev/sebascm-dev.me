// Only external examples explicitly requested by a composition in the saved plan.
export function accessoryFor(job, order) {
  const idea = job.mockups?.[order - (job.shots?.length ?? 0) - 1]
  if (!job.repository || !idea) return
  if (/\b(?:correo|e-?mail)\b/i.test(idea) && /confirmaci[oó]n/i.test(idea)) return 'correo'
  if (/recordatorio/i.test(idea) && /calendario/i.test(idea)) return 'calendario'
}
