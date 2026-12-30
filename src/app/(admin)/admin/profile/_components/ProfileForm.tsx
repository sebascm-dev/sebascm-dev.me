'use client'

import { useEffect, useState, type ComponentProps, type ReactNode, type Ref } from 'react'
import Image from 'next/image'
import {
  IconBrandGithub, IconBrandInstagram, IconBrandLinkedin, IconBrandX, IconBrandYoutube, IconBriefcase, IconCamera,
  IconClock, IconId, IconLink, IconLock, IconMail, IconMailbox, IconMap2, IconMapPin, IconPhone, IconSchool, IconShare,
  IconUser, IconWorld, type Icon,
} from '@tabler/icons-react'
import type { InferSelectModel } from 'drizzle-orm'
import { Card, CardTitle, Field, Switch, cx, inputClass, labelClass } from '@/components/admin/ui'
import { photoProblem } from '@/lib/profile-files'
import type { profile } from '@/lib/schema'
import { toast } from '@/lib/toast'

export type Profile = InferSelectModel<typeof profile>
type FieldName = Exclude<keyof Profile, 'available'>

/** Se guardan, pero la web no los enseña. */
const PRIVATE: ReadonlySet<FieldName> = new Set<FieldName>([
  'dni', 'birthDate', 'community', 'country', 'zip', 'experience', 'twitter', 'instagram', 'youtube', 'website',
])

const Lock = () => <IconLock size={12} role="img" aria-label="Solo en el panel" className="shrink-0 text-faint" />

function Section({ title, icon, aside, children }: { title: string; icon: Icon; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardTitle icon={icon} aside={aside}>
        {title}
      </CardTitle>
      <div className="grid gap-4 p-4 sm:p-5">{children}</div>
    </Card>
  )
}

function PhotoField({ url }: { url: string | null }) {
  const [preview, setPreview] = useState('')
  useEffect(() => () => URL.revokeObjectURL(preview), [preview])
  const shown = preview || url

  return (
    <label className="relative row-span-2 block cursor-pointer overflow-hidden rounded-lg border border-line bg-raised transition-colors hover:border-line-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent @[34rem]:row-span-4">
      {shown ? (
        // La recién elegida vive en el navegador: no hay nada que optimizar.
        <Image src={shown} alt="" fill sizes="200px" loading="eager" unoptimized={!!preview} className="object-cover" />
      ) : (
        <IconUser size={36} className="absolute inset-0 m-auto text-faint" aria-hidden="true" />
      )}
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-black/85 to-transparent px-2 pt-8 pb-2.5 text-xs font-medium">
        <IconCamera size={14} aria-hidden="true" />
        {shown ? 'Cambiar' : 'Subir foto'}
      </span>
      <input
        type="file"
        name="avatar"
        accept="image/*"
        aria-label="Foto de perfil"
        title="Hasta 4 MB. De momento solo sale en este panel."
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(event) => {
          const file = event.target.files?.[0]
          const problem = file ? photoProblem(file) : ''
          if (problem) {
            event.target.value = ''
            toast.error(problem)
          }
          setPreview(file && !problem ? URL.createObjectURL(file) : '')
        }}
      />
    </label>
  )
}

interface ProfileFormProps {
  ref: Ref<HTMLFormElement>
  initialData: Profile | null
  /** Se ha tocado algo: quien guarda decide si hay cambios. */
  onChange: () => void
  onSubmit: () => void
}

export function ProfileForm({ ref, initialData, onChange, onSubmit }: ProfileFormProps) {
  const field = (name: FieldName, label: string, icon?: Icon, props: Omit<ComponentProps<typeof Field>, 'label' | 'name' | 'icon'> = {}) => (
    <Field
      label={
        PRIVATE.has(name) ? (
          <span className="flex items-center gap-1.5">
            {label}
            <Lock />
          </span>
        ) : (
          label
        )
      }
      name={name}
      icon={icon}
      defaultValue={String(initialData?.[name] ?? '')}
      {...props}
    />
  )

  return (
    <form
      ref={ref}
      aria-label="Perfil"
      className="@container grid min-w-0 gap-6"
      onChange={onChange}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {/* Con Intro se guarda desde cualquier campo. */}
      <button type="submit" className="hidden" tabIndex={-1} />

      <Section
        title="Datos personales"
        icon={IconUser}
        aside={
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-faint">
            <IconLock size={12} aria-hidden="true" />
            No sale en la web
          </span>
        }
      >
        {/* La foto, tan alta como las cuatro filas de al lado. En estrecho, solo como el nombre y el primer apellido. */}
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 @[34rem]:grid-cols-[11rem_repeat(6,minmax(0,1fr))] @[34rem]:gap-x-3 @[44rem]:grid-cols-[13rem_repeat(6,minmax(0,1fr))]">
          <PhotoField url={initialData?.avatarUrl ?? null} />
          {field('firstName', 'Nombre', IconUser, { autoComplete: 'given-name', className: '@[34rem]:col-span-6' })}
          {field('lastName1', 'Primer apellido', IconUser, { className: '@[34rem]:col-span-3' })}
          {field('lastName2', 'Segundo apellido', IconUser, { className: 'col-span-2 @[34rem]:col-span-3' })}
          {field('email', 'Correo', IconMail, { type: 'email', autoComplete: 'email', className: 'col-span-2 @[34rem]:col-span-6' })}
          <div className="col-span-2 grid grid-cols-2 gap-4 @[34rem]:col-span-6 @[34rem]:grid-cols-[1fr_1.2fr_1.1fr] @[34rem]:gap-x-3">
            {field('dni', 'DNI', IconId, { autoComplete: 'off', placeholder: '12345678A' })}
            {field('phone', 'Teléfono', IconPhone, {
              type: 'tel',
              autoComplete: 'tel',
              placeholder: '+34 600 000 000',
              title: 'Abre WhatsApp desde el botón de contacto de la web',
              className: '@max-[34rem]:order-first @max-[34rem]:col-span-2',
            })}
            {field('birthDate', 'Nacimiento', undefined, { type: 'date' })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 @[34rem]:grid-cols-3 @[34rem]:gap-x-3">
          {field('province', 'Provincia', IconMap2)}
          {field('community', 'Comunidad autónoma', IconMap2)}
          {field('country', 'País', IconWorld, { autoComplete: 'country-name', className: '@max-[34rem]:order-1' })}
          {field('location', 'Localidad', IconMapPin, { className: 'col-span-2' })}
          {field('zip', 'Código postal', IconMailbox, { inputMode: 'numeric', autoComplete: 'postal-code', className: '@max-[34rem]:order-1' })}
        </div>
      </Section>

      <Section title="Perfil profesional" icon={IconBriefcase}>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 @[34rem]:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_5.5rem] @[34rem]:gap-x-3">
          <label className="block" title="Apagado, la portada dice «Trabajando en…» con tu puesto de trabajo">
            <span className={labelClass}>Disponible</span>
            <span className={cx(inputClass, 'flex! w-auto! cursor-pointer items-center justify-center px-4!')}>
              <Switch name="available" value="true" defaultChecked={initialData?.available ?? false} />
            </span>
          </label>
          {field('jobTitle', 'Puesto de trabajo', IconBriefcase)}
          {field('degree', 'Titulación', IconSchool, { placeholder: 'Ingeniería Informática', className: '@max-[34rem]:order-1' })}
          {field('experience', 'Años', IconClock, { type: 'number', min: 0, max: 80 })}
        </div>
        <label className="block">
          <span className={labelClass}>Biografía</span>
          <textarea
            name="bio"
            defaultValue={initialData?.bio ?? ''}
            rows={4}
            placeholder="Qué haces, para quién y qué te diferencia."
            className={inputClass}
          />
        </label>
      </Section>

      <Section title="Redes sociales" icon={IconShare}>
        <div className="grid gap-4 @[34rem]:grid-cols-2 @[34rem]:gap-x-3">
          {field('github', 'GitHub', IconBrandGithub, { placeholder: 'https://github.com/usuario' })}
          {field('linkedin', 'LinkedIn', IconBrandLinkedin, { placeholder: 'https://linkedin.com/in/usuario' })}
          {field('twitter', 'X', IconBrandX, { placeholder: 'https://x.com/usuario' })}
          {field('instagram', 'Instagram', IconBrandInstagram, { placeholder: 'https://instagram.com/usuario' })}
          {field('youtube', 'YouTube', IconBrandYoutube, { placeholder: 'https://youtube.com/@usuario' })}
          {field('website', 'Otra web', IconLink, { placeholder: 'https://ejemplo.com' })}
        </div>
      </Section>
    </form>
  )
}
