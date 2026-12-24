/** Downloads a file that has been made here. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // The download reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
