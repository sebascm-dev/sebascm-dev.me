// Lo que no puede salir de un proyecto. Se aplica dos veces: al código antes de enviarlo a la IA y a lo que la IA
// devuelve antes de enseñarlo. No se fía de que el modelo cumpla las instrucciones. Módulo puro.

/** Archivos que ni se leen: secretos, copias de datos reales y documentos sobre seguridad */
const SENSITIVE_PATHS = [
  /(^|\/)\.env/i,
  /\.(pem|key|p12|pfx|crt|cer|keystore|sqlite3?|db|dump|bak|csv|xlsx?)$/i,
  /(^|\/)(secrets?|credentials?|service-?account)[^/]*\.(json|ya?ml|toml|txt|ts|js)$/i,
  /(^|\/)(backups?|dumps?|exports?)\//i,
  /(^|\/)[^/]*(dump|backup|seed)[^/]*\.(sql|json)$/i,
  /(security|seguridad|audit|vulnerab|pentest)[^/]*\.(md|mdx|txt|json)$/i,
]

export const isSensitivePath = (path: string) => SENSITIVE_PATHS.some((pattern) => pattern.test(path))

/** Datos con una forma reconocible, y lo que se pone en su lugar */
const PRIVATE_DATA: { kind: string; pattern: RegExp; mask: string }[] = [
  { kind: 'una clave', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, mask: '[clave]' },
  { kind: 'una clave', pattern: /\b(?:sk|pk|rk|re|whsec|ghp|gho|github_pat|sbp|xox[abp]|AKIA|AIza)[-_]?[A-Za-z0-9_-]{16,}\b/g, mask: '[clave]' },
  { kind: 'una clave', pattern: /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/g, mask: '[clave]' },
  { kind: 'una conexión', pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp)s?:\/\/[^\s"'`]+/gi, mask: '[conexión]' },
  { kind: 'una contraseña', pattern: /((?:password|passwd|contraseña|secret|token|api[_-]?key)["']?\s*[:=]\s*)(["'`])(?!\s*\2)[^"'`\n]{6,}\2/gi, mask: '$1$2[clave]$2' },
  { kind: 'un correo', pattern: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi, mask: '[correo]' },
  { kind: 'un IBAN', pattern: /\b[A-Z]{2}\d{2}(?:[ -]?\d{4}){4,7}\b/g, mask: '[cuenta]' },
  { kind: 'un DNI', pattern: /\b(?:\d{8}|[XYZ]\d{7})[- ]?[A-HJ-NP-TV-Z]\b/g, mask: '[documento]' },
  { kind: 'un teléfono', pattern: /(?<![\w.#-])(?:(?:\+|00)34[ .-]?)?[6789]\d{2}(?:[ .-]?\d{3}){2}(?![\w.-]*\w)|(?<![\w.#-])(?:(?:\+|00)34[ .-]?)?[6789]\d{2}(?:[ .-]\d{2}){3}(?!\w)/g, mask: '[teléfono]' },
  { kind: 'una dirección IP', pattern: /(?<![\w.])(?!127\.|0\.0\.0\.0)(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/g, mask: '[ip]' },
]

/** Tapa los datos privados de un texto */
export const redact = (text: string) => PRIVATE_DATA.reduce((result, { pattern, mask }) => result.replace(pattern, mask), text)

/** Lo que no es un dato, pero tampoco se cuenta en público */
const PRIVATE_TOPICS: { kind: string; pattern: RegExp }[] = [
  { kind: 'habla de la seguridad del proyecto', pattern: /vulnerab\w*|inyecci[oó]n(?: de)? sql|\bxss\b|\bcsrf\b|\brls\b|fallos? de seguridad|brechas?|agujeros? de seguridad|sin (?:validar|cifrar|autenticar|proteger)|contraseña por defecto/gi },
  { kind: 'enseña la administración', pattern: /panel(?:es)? de (?:administraci[oó]n|control|admin)|\badministradores?\b|\bbackoffice\b|gesti[oó]n de (?:usuarios|permisos|roles)|permisos de (?:usuario|acceso)/gi },
  { kind: 'nombra una ruta interna', pattern: /(?<![\w/:.])\/(?:admin|api|dashboard|panel|auth|internal|private)(?:\/[\w[\]-]*)*/gi },
]

export interface Leak {
  quote: string
  kind: string
}

/** Lo que habría que mirar antes de publicar un texto */
export function findLeaks(text: string): Leak[] {
  const found = [
    ...PRIVATE_DATA.map(({ kind, pattern }) => ({ kind: `contiene ${kind}`, pattern })),
    ...PRIVATE_TOPICS,
  ].flatMap(({ kind, pattern }) => [...text.matchAll(pattern)].map(([quote]) => ({ quote, kind })))
  return found.filter(({ quote }, i) => found.findIndex((leak) => leak.quote === quote) === i)
}

/** Aplica un cambio a todos los textos de un objeto, por dentro que estén */
export function mapText<T>(value: T, change: (text: string) => string): T {
  if (typeof value === 'string') return change(value) as T
  if (Array.isArray(value)) return value.map((item) => mapText(item, change)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapText(item, change)])) as T
  return value
}
