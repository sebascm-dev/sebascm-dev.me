'use client'

import Image from 'next/image'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { IconSettings } from '@tabler/icons-react'
import { LinkPendingHint } from './LinkPendingHint'

function ProfileLinkInner({
  avatarSrc,
  name,
  email,
  active,
}: {
  avatarSrc: string
  name: string
  email: string
  active: boolean
}) {
  const { pending } = useLinkStatus()
  const highlighted = active || pending

  return (
    <span
      className={`px-4 py-4 border-b border-[#1a1a1a] flex items-center gap-3 transition-colors ${
        highlighted ? 'bg-[#1a1a1a]' : 'hover:bg-[#1a1a1a]'
      }`}
    >
      <Image
        src={avatarSrc}
        alt={name}
        width={36}
        height={36}
        className={`rounded-full object-cover w-9 h-9 ${highlighted ? 'ring-1 ring-[#22d3ee]/60' : ''}`}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-white truncate">Sebastián</p>
        <p className="text-xs text-gray-500 truncate">{email}</p>
      </div>
      <LinkPendingHint />
    </span>
  )
}

export function AdminProfileLink({
  avatarSrc,
  name,
  email,
}: {
  avatarSrc: string
  name: string
  email: string
}) {
  const pathname = usePathname()
  const active = pathname.startsWith('/admin/profile')

  return (
    <Link href="/admin/profile" prefetch={active ? false : true} className="block cursor-pointer">
      <ProfileLinkInner avatarSrc={avatarSrc} name={name} email={email} active={active} />
    </Link>
  )
}

function SettingsLinkInner({ active }: { active: boolean }) {
  const { pending } = useLinkStatus()
  const highlighted = active || pending

  return (
    <span
      className={
        highlighted
          ? 'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-white bg-[#1a1a1a] transition-colors'
          : 'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-[#1a1a1a] transition-colors'
      }
    >
      <IconSettings size={16} className={highlighted ? 'text-[#22d3ee]' : undefined} />
      <span>Ajustes</span>
      <LinkPendingHint />
    </span>
  )
}

export function AdminSettingsLink() {
  const pathname = usePathname()
  const active = pathname.startsWith('/admin/settings')

  return (
    <Link href="/admin/settings" prefetch={active ? false : true} className="block cursor-pointer">
      <SettingsLinkInner active={active} />
    </Link>
  )
}
