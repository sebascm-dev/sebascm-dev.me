'use client'

import { useTransition, type ChangeEvent } from 'react'
import { useRouter } from 'next/navigation'
import { IconDownload, IconExternalLink, IconFileCv, IconLoader2, IconUpload } from '@tabler/icons-react'
import { updateCv } from '@/app/actions/profile'
import { problem } from '@/components/admin/old-version'
import { Card, CardTitle, FileDrop, Status, buttonLook, cx } from '@/components/admin/ui'
import { cvProblem } from '@/lib/profile-files'
import { toast } from '@/lib/toast'

/** Un folio A4: el ancho de la columna sale de lo alta que es la ventana. */
const SHEET = 'xl:aspect-[210/297]'

/** El CV se guarda en cuanto se elige: va aparte del botón «Guardar». */
export function CvPanel({ cvUrl }: { cvUrl: string | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()

  function upload(file: File) {
    const wrong = cvProblem(file)
    if (wrong) return void toast.error(wrong)
    const data = new FormData()
    data.set('cv', file)
    start(async () => {
      try {
        const result = await updateCv(data)
        if (!result.success) return void toast.error(result.error ?? 'No se pudo subir el CV.')
        toast.success('CV actualizado. Ya se descarga desde la web.')
        router.refresh()
      } catch (error) {
        toast.error(problem(error, 'No se pudo subir el CV. Comprueba la conexión.'))
      }
    })
  }

  const input = {
    accept: 'application/pdf',
    disabled: pending,
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (file) upload(file)
    },
  }

  return (
    <Card aria-labelledby="cv-title" className="xl:sticky xl:top-[5.5rem]">
      <CardTitle
        id="cv-title"
        icon={IconFileCv}
        aside={<Status tone={cvUrl ? 'ok' : 'warn'}>{cvUrl ? 'En la web' : 'Sin subir'}</Status>}
      >
        Currículum
      </CardTitle>
      <div className="grid gap-3 p-4">
        {!cvUrl ? (
          <FileDrop
            icon={pending ? IconLoader2 : IconFileCv}
            title={pending ? 'Subiendo…' : 'Subir el CV'}
            hint="Arrastra un PDF o pulsa para elegirlo · hasta 4 MB"
            className={cx(SHEET, 'flex-col justify-center py-10 text-center')}
            {...input}
          />
        ) : (
          <>
            {/* Un PDF incrustado no se ve en la mayoría de los móviles: ahí queda el botón de abrirlo. */}
            <div className={cx(SHEET, 'relative overflow-hidden rounded-lg border border-line bg-raised max-xl:hidden')}>
              <iframe
                key={cvUrl}
                src={`${cvUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                title="Vista previa del CV"
                loading="lazy"
                className="absolute -top-3 -left-3 h-[calc(100%+36px)] w-[calc(100%+24px)]"
              />
            </div>
            <div className="flex gap-2">
              <label
                aria-busy={pending || undefined}
                {...buttonLook({}, 'relative min-w-0 flex-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent')}
              >
                {pending ? <IconLoader2 size={16} className="animate-spin" aria-hidden="true" /> : <IconUpload size={16} aria-hidden="true" />}
                {pending ? 'Subiendo…' : 'Reemplazar CV'}
                <input type="file" title="Un PDF de hasta 4 MB" className="absolute inset-0 w-full cursor-pointer opacity-0" {...input} />
              </label>
              <a href={cvUrl} target="_blank" rel="noopener" aria-label="Abrir el CV en otra pestaña" title="Abrir" {...buttonLook({ square: true })}>
                <IconExternalLink size={16} aria-hidden="true" />
              </a>
              <a href="/api/cv" download {...buttonLook()}>
                <IconDownload size={16} aria-hidden="true" />
                Descargar
              </a>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
