export const MAX_PROJECT_VIDEO_BYTES = 100 * 1024 * 1024
export const MAX_PROXIED_VIDEO_BYTES = 4_000_000

export function videoExtension(type: string) {
  if (type === 'video/mp4') return 'mp4'
  if (type === 'video/webm') return 'webm'
}

export function acceptsProjectVideo(type: string, bytes: number) {
  return Boolean(videoExtension(type)) && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= MAX_PROJECT_VIDEO_BYTES
}

/** Trozo de un vídeo que se está subiendo: `uploadVideoPart` los guarda junto a su clave. */
export const isVideoPart = (key: string) => /^demos\/\d+\/[\da-f-]{36}\.(mp4|webm)\.part-\d+$/.test(key)

export function projectVideoKey(projectId: number, key: string) {
  const match = key.match(/^demos\/(\d+)\/([\da-f-]{36})\.(mp4|webm)$/)
  return match && Number(match[1]) === projectId ? match[3] : undefined
}
