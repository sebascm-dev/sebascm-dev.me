// Where the photos of the backdrop come from. Everything is asked for straight
// from the browser: neither service needs a key, and both let any page read
// what they return.

import type { Photo } from '@/lib/mockup'

/** The photo itself, as if it had been dropped on the studio. */
export async function fetchPhoto(photo: Photo): Promise<File> {
  const response = await fetch(photo.full)
  if (!response.ok) throw new Error(`photo ${photo.id}: ${response.status}`)
  const blob = await response.blob()
  return new File([blob], photo.id, { type: blob.type })
}

const OPENVERSE = 'https://api.openverse.org/v1/images/'

/** Without an account it answers ten searches a day. */
export class SearchesSpent extends Error {}

export type WebPhotos = { photos: Photo[]; more: boolean }

type OpenverseImage = { id: string; creator: string | null; foreign_landing_url: string; thumbnail: string; width: number | null; height: number | null }

/** Answers of this visit: asking twice would spend another search. */
const answers = new Map<string, WebPhotos>()

/** Free to use photos, with no need to credit anyone, for whatever the selection does not have. */
export async function searchOpenverse(query: string, page: number): Promise<WebPhotos> {
  const params = new URLSearchParams({ q: query, page: String(page), page_size: '20', source: 'stocksnap,rawpixel,flickr', license: 'cc0,pdm', category: 'photograph' })
  const url = `${OPENVERSE}?${params}`
  const known = answers.get(url)
  if (known) return known
  const response = await fetch(url)
  if (response.status === 429) throw new SearchesSpent()
  if (!response.ok) throw new Error(`openverse: ${response.status}`)
  const { results, page_count } = (await response.json()) as { results: OpenverseImage[]; page_count: number }
  const answer = {
    photos: results.map(({ id, creator, foreign_landing_url, thumbnail, width, height }) => ({
      id,
      author: creator || 'Openverse',
      link: foreign_landing_url,
      aspect: width && height ? width / height : 1.5,
      thumb: thumbnail,
      full: `${OPENVERSE}${id}/thumb/?full_size=true&compressed=false`,
    })),
    more: page < page_count,
  }
  answers.set(url, answer)
  return answer
}
