import { getAdminUser } from '@/lib/auth'
import { GithubAuthError, GithubRateLimitError, GithubUnavailableError, parseGithubUrl } from '@/lib/github/client'
import { generateProjectBrief } from '@/lib/ai/generate-project-brief'
import type { ProjectEvent } from '@/lib/project-stream'

export async function POST(request: Request) {
  if (
    !request.headers.get('content-type')?.startsWith('application/json') ||
    request.headers.get('sec-fetch-site') === 'cross-site'
  )
    return new Response(null, { status: 403 })
  if (!(await getAdminUser())) return new Response(null, { status: 401 })
  const body = await request.json().catch(() => null)
  const url = typeof body?.repoUrl === 'string' ? body.repoUrl.trim() : ''
  const repo = parseGithubUrl(url)
  const abort = new AbortController()
  const cancel = () => abort.abort()
  if (request.signal.aborted) return new Response(null, { status: 400 })
  request.signal.addEventListener('abort', cancel, { once: true })
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const heartbeat = setInterval(() => {
        if (!abort.signal.aborted) controller.enqueue(encoder.encode('\n'))
      }, 15000)
      const encoder = new TextEncoder()
      let phase = 'preparar la propuesta'
      function send(event: ProjectEvent) {
        if (event.type === 'reading') phase = 'analizar el repositorio'
        if (event.type === 'writing') phase = 'redactar la ficha'
        if (event.type === 'planning') phase = 'preparar las capturas y el guion'
        if (event.type === 'reviewing') phase = 'revisar la ficha'
        if (!abort.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      }
      try {
        if (!repo) return send({ type: 'error', message: 'Revisa la URL del repositorio de GitHub.' })
        if (!process.env.OPENAI_API_KEY)
          return send({ type: 'error', message: 'Falta configurar OPENAI_API_KEY en el servidor.' })
        send({ type: 'reading', files: 0 })
        const brief = await generateProjectBrief(
          url,
          repo.name,
          typeof body.notes === 'string' ? body.notes : undefined,
          { send, signal: abort.signal },
        )
        send({
          type: 'done',
          result: {
            success: true,
            title: brief.title,
            description: brief.description,
            features: brief.features,
            techStack: brief.techStack.map((t) => t.name),
            status: brief.status,
            liveUrl: brief.links.demo,
            periodStart: brief.period.start,
            periodEnd: brief.period.end,
            content: brief.content,
            notices: brief.notices,
            guide: {
              category: brief.category,
              shots: brief.shots,
              beats: brief.videoBeats,
              mockups: brief.mockupIdeas,
              sources: brief.sources,
              questions: brief.questions,
              generatedAt: new Date().toISOString(),
            },
          },
        })
      } catch (error) {
        if (!abort.signal.aborted) {
          const status = error instanceof Error && 'status' in error && typeof error.status === 'number'
            ? error.status : undefined
          console.error('[project-brief]', phase, error instanceof Error ? error.name : 'error', status)
          let message = `No se pudo terminar de ${phase}. Vuelve a intentarlo.`
          if (error instanceof GithubAuthError) message = 'GitHub ha denegado el acceso. Revisa los permisos del repositorio.'
          else if (error instanceof GithubRateLimitError) message = 'Se alcanzó el límite de GitHub. Inténtalo más tarde.'
          else if (error instanceof GithubUnavailableError) message = 'GitHub no pudo entregar los archivos del repositorio.'
          else if (status === 429) message = 'Se alcanzó el límite de OpenAI. Revisa la cuota o inténtalo más tarde.'
          else if (status) message = `OpenAI devolvió un error (${status}) al ${phase}.`
          send({ type: 'error', message })
        }
      } finally {
        clearInterval(heartbeat)
        request.signal.removeEventListener('abort', cancel)
        if (!abort.signal.aborted) controller.close()
      }
    },
    cancel,
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  })
}
