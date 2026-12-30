import Image from 'next/image'
import type { ReactNode } from 'react'
import { IconExternalLink, IconWorld } from '@tabler/icons-react'
import { Card, CardFooter, CardTitle, Status, buttonLook } from '@/components/admin/ui'
import { siteUrl } from '@/lib/site'
import { CopyLink } from './CopyLink'

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted">{name}</dt>
      <dd className="min-w-0 truncate">{children}</dd>
    </div>
  )
}

interface SiteCardProps {
  published: number
  total: number
  available: boolean
  hasCv: boolean
  /** Cuándo se tocó por última vez una ficha o el perfil. */
  updated: string | null
}

/** La web pública de un vistazo: cómo se ve al compartirla y qué está enseñando ahora. */
export function SiteCard({ published, total, available, hasCv, updated }: SiteCardProps) {
  return (
    <Card aria-labelledby="site-title">
      <CardTitle id="site-title" icon={IconWorld}>
        Tu web
      </CardTitle>
      <a href={siteUrl} target="_blank" rel="noopener noreferrer" className="group relative m-4 mb-2 block aspect-[1200/630] overflow-hidden rounded-lg border border-line sm:mx-5">
        <Image
          src="/portfolio-social.jpg"
          alt="Tarjeta que se ve al compartir la web"
          fill
          sizes="(max-width: 1280px) 100vw, 460px"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
        />
      </a>
      <dl className="divide-y divide-line-soft px-4 pb-2 text-[13px] sm:px-5">
        <Row name="Dirección">
          <span translate="no">{siteUrl.replace('https://', '')}</span>
        </Row>
        <Row name="Fichas a la vista">
          {published} de {total}
        </Row>
        <Row name="Disponibilidad">
          <Status tone={available ? 'ok' : 'idle'}>{available ? 'Disponible' : 'No disponible'}</Status>
        </Row>
        <Row name="CV">
          <Status tone={hasCv ? 'ok' : 'warn'}>{hasCv ? 'Subido' : 'Sin subir'}</Status>
        </Row>
        {updated && <Row name="Último cambio">{updated}</Row>}
      </dl>
      <CardFooter>
        <CopyLink url={siteUrl} />
        <a href={siteUrl} target="_blank" rel="noopener noreferrer" {...buttonLook({ variant: 'primary', size: 'sm' })}>
          Visitar
          <IconExternalLink size={15} aria-hidden="true" />
        </a>
      </CardFooter>
    </Card>
  )
}
