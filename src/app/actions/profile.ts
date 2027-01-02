'use server'

import { cache } from 'react'
import { revalidatePath, unstable_cache, updateTag } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { profile } from '@/lib/schema'
import { uploadFile, deleteFile } from '@/lib/r2'
import { getAdminUser } from '@/lib/auth'
import { cvProblem, photoProblem } from '@/lib/profile-files'

export type ProfileActionResult = {
  success: boolean
  error?: string
}

const PROFILE_CACHE_TAG = 'profile'

async function fetchProfileRow() {
  const rows = await db.select().from(profile).limit(1)
  return rows[0] ?? null
}

// Caché selectiva compartida entre el layout del admin, /admin/profile, /api/cv y la home.
// Se invalida al instante al guardar desde updateProfile() y updateCv().
const readCachedProfile = cache(
  unstable_cache(fetchProfileRow, ['profile'], {
    revalidate: 300,
    tags: [PROFILE_CACHE_TAG],
  })
)

export async function getProfile() {
  return readCachedProfile()
}

/** Escribe solo las columnas que recibe: lo demás del perfil se queda como estaba. */
async function saveProfile(id: number | undefined, values: Partial<typeof profile.$inferInsert>) {
  const row = { ...values, updatedAt: new Date() }
  if (id === undefined) await db.insert(profile).values(row)
  else await db.update(profile).set(row).where(eq(profile.id, id))

  updateTag(PROFILE_CACHE_TAG)
  revalidatePath('/admin/profile')
  revalidatePath('/')
}

const store = async (file: File, key: string) => uploadFile(Buffer.from(await file.arrayBuffer()), key, file.type)

/** Deja solo caracteres seguros para la ruta en R2 sin cambiar nombres normales como `yo.webp`. */
function safeFileName(name: string, fallback: string) {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[.-]+|[.-]+$/g, '')
  return clean || fallback
}

export async function updateProfile(formData: FormData): Promise<ProfileActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  const text = (name: string) => (formData.get(name) as string | null)?.trim() || null
  const rawExperience = text('experience')
  const parsedExperience = rawExperience ? Number(rawExperience) : null
  if (parsedExperience !== null && (!Number.isSafeInteger(parsedExperience) || parsedExperience < 0)) {
    return { success: false, error: 'Los años de experiencia tienen que ser un número entero.' }
  }
  const photo = formData.get('avatar') as File | null
  const newPhoto = photo && photo.size > 0 ? photo : null
  const problem = newPhoto && photoProblem(newPhoto)
  if (problem) return { success: false, error: problem }

  try {
    const existing = await fetchProfileRow()
    const uploaded = newPhoto && (await store(newPhoto, `avatars/${Date.now()}-${safeFileName(newPhoto.name, 'avatar.webp')}`))

    await saveProfile(existing?.id, {
      firstName: text('firstName'),
      lastName1: text('lastName1'),
      lastName2: text('lastName2'),
      birthDate: text('birthDate'),
      dni: text('dni'),
      email: text('email'),
      phone: text('phone'),
      location: text('location'),
      province: text('province'),
      zip: text('zip'),
      community: text('community'),
      country: text('country'),
      jobTitle: text('jobTitle'),
      experience: parsedExperience,
      degree: text('degree'),
      bio: text('bio'),
      available: formData.get('available') === 'true',
      github: text('github'),
      linkedin: text('linkedin'),
      twitter: text('twitter'),
      instagram: text('instagram'),
      youtube: text('youtube'),
      website: text('website'),
      ...(uploaded && { avatarUrl: uploaded.url, avatarKey: uploaded.key }),
    })

    // La foto anterior se borra cuando la nueva ya está guardada, nunca antes.
    if (uploaded && existing?.avatarKey) await deleteFile(existing.avatarKey)
    return { success: true }
  } catch (err) {
    console.error('[updateProfile error]', err)
    return { success: false, error: 'Error al guardar el perfil.' }
  }
}

/** El CV se cambia por su cuenta, sin pasar por el resto del perfil. */
export async function updateCv(formData: FormData): Promise<ProfileActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  const file = formData.get('cv')
  if (!(file instanceof File) || !file.size) return { success: false, error: 'Elige un PDF.' }
  const problem = cvProblem(file)
  if (problem) return { success: false, error: problem }

  try {
    const existing = await fetchProfileRow()
    const { url, key } = await store(file, `cv/${Date.now()}-${safeFileName(file.name, 'cv.pdf')}`)
    await saveProfile(existing?.id, { cvUrl: url, cvKey: key })
    if (existing?.cvKey) await deleteFile(existing.cvKey)
    return { success: true }
  } catch (err) {
    console.error('[updateCv error]', err)
    return { success: false, error: 'No se pudo subir el CV.' }
  }
}
