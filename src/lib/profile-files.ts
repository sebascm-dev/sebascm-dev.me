// Lo que se admite al subir la foto y el CV: lo comprueban el formulario y el servidor.

/** Vercel corta las peticiones a los 4,5 MB, contando el resto del formulario. */
export const MAX_FILE_BYTES = 4_000_000

export function cvProblem(file: { type: string; size: number }) {
  if (file.type !== 'application/pdf') return 'El CV tiene que ser un PDF.'
  if (file.size > MAX_FILE_BYTES) return 'El CV pesa demasiado: el máximo son 4 MB.'
  return ''
}

export function photoProblem(file: { type: string; size: number }) {
  if (!file.type.startsWith('image/')) return 'La foto tiene que ser una imagen.'
  if (file.size > MAX_FILE_BYTES) return 'La foto pesa demasiado: el máximo son 4 MB.'
  return ''
}
