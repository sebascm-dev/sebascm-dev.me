import type { Metadata } from 'next'
import { about } from '@/data/about'
import { siteUrl } from './site'

export const portfolioImage = '/portfolio-social.jpg?v=3'

export function socialMetadata(
  title: string,
  description: string,
  path: string,
  cover?: string,
): Metadata {
  const image = {
    url: new URL(cover || portfolioImage, siteUrl),
    width: 1200,
    height: 630,
    type: 'image/jpeg',
    alt: cover ? title : 'Sebastián Contreras junto a un estanque con una pata y tres patitos.',
  }
  const url = new URL(path, siteUrl)
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title, description, url,
      siteName: about.name,
      locale: 'es_ES',
      type: 'website',
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
