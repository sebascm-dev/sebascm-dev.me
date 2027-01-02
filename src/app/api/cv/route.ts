import { getProfile } from '@/app/actions/profile'
import { getObject } from '@/lib/r2'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const profile = await getProfile()

    if (!profile?.cvKey) {
      return new NextResponse('CV no disponible', { status: 404 })
    }

    const { body, contentLength } = await getObject(profile.cvKey)

    return new NextResponse(body, {
      headers: {
        'Content-Type': 'application/pdf',
        ...(contentLength != null ? { 'Content-Length': String(contentLength) } : {}),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-cache',
        'Content-Disposition':
          'attachment; filename="Curriculum - Sebastian Contreras Marin.pdf"; filename*=UTF-8\'\'Curr%C3%ADculum%20-%20Sebasti%C3%A1n%20Contreras%20Mar%C3%ADn.pdf',
      },
    })
  } catch {
    return new NextResponse('Error al obtener el CV', { status: 502 })
  }
}
