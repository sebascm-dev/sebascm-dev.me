/**
 * Construye un enlace directo de WhatsApp (`https://wa.me/...`) a partir de un teléfono guardado en el perfil.
 * Devuelve `null` si el valor está vacío o no tiene formato numérico válido, permitiendo caer a correo.
 */
export function buildWhatsAppUrl(phone?: string | null, message?: string): string | null {
  if (!phone) return null
  const stripped = phone.replace(/\D/g, '').replace(/^00/, '')
  // Si es un número español de 9 dígitos sin prefijo, añade el código internacional +34
  const digits = /^[6789]\d{8}$/.test(stripped) ? `34${stripped}` : stripped
  if (digits.length < 9 || digits.length > 15) return null
  const base = `https://wa.me/${digits}`
  const trimmed = message?.trim()
  return trimmed ? `${base}?text=${encodeURIComponent(trimmed)}` : base
}
