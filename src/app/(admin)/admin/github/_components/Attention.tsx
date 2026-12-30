import { Suspense } from 'react'
import { IconAlertCircle, IconBellRinging, IconCircleCheck, IconGitPullRequest, IconMessage, IconPlayerPlay } from '@tabler/icons-react'
import { getChecks, getProjects, getReviews, runState, type Project } from '@/lib/github/operations'
import { Card, CardTitle } from '@/components/admin/ui'
import { settle } from '@/lib/github/settle'

function Task({ url, label, title }: { url: string; label: string; title: string }) {
  return (
    <a className="-mx-2 block rounded-md px-2 py-1.5 transition-colors hover:bg-hover" href={url} target="_blank" rel="noopener noreferrer">
      <span className="block truncate text-[13px]" title={title}>{title}</span>
      <span className="block truncate text-xs text-muted">{label}</span>
    </a>
  )
}

export async function Checks({ projects }: { projects: Project[] }) {
  const checks = await getChecks(projects)
  const missing = checks.filter(check => !check.runs.ok)
  const failures = checks.flatMap(({ name, runs }) => runs.ok
    ? runs.value.filter(run => runState(run) === 'Fallida').map(run => ({ name, run })) : [])
  const hasRuns = checks.some(({ runs }) => runs.ok && runs.value.length > 0)

  return (
    <div className="pt-3">
      <h3 className="mb-1 flex items-center gap-2 text-xs font-medium text-muted">
        <IconPlayerPlay size={15} /> GitHub Actions
      </h3>
      {failures.map(({ name, run }) => (
        <Task key={run.html_url} url={run.html_url} title={run.name} label={name + ' · Ejecución fallida'} />
      ))}
      {!failures.length && hasRuns && (
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <IconCircleCheck size={14} className="text-ok" /> Sin fallos pendientes en los flujos consultados
        </p>
      )}
      {!hasRuns && !missing.length && <p className="text-xs text-muted">Sin ejecuciones en las ramas principales</p>}
      {missing.length > 0 && (
        <p className="text-xs text-warn">Actions no disponible en {missing.map(item => item.name).join(', ')}</p>
      )}
      <p className="mt-2 text-[11px] text-muted">Rama principal · hasta 30 ejecuciones por proyecto{projects.length > 12 ? ' · 12 proyectos recientes' : ''}</p>
    </div>
  )
}

export async function IssueCount() {
  const projects = await settle(getProjects())
  return projects.ok ? projects.value.reduce((sum, project) => sum + project.issues.totalCount, 0) : '—'
}

export async function Attention() {
  const [projects, reviews] = await Promise.all([settle(getProjects()), settle(getReviews())])
  const requested = reviews.ok ? reviews.value.nodes : []
  const open = projects.ok ? projects.value.flatMap(project => [
    { type: 'PR', icon: IconGitPullRequest, list: project.pullRequests, path: '/pulls' },
    { type: 'Issues', icon: IconAlertCircle, list: project.issues, path: '/issues' },
  ].filter(group => group.list.totalCount).map(group => ({ ...group, project }))) : []

  return (
    <Card aria-labelledby="attention-title">
      <CardTitle id="attention-title" icon={IconBellRinging} aside={<span className="text-[13px] text-faint">Ahora</span>}>
        Requiere atención
      </CardTitle>
      <div className="divide-y divide-line px-4 pb-4 @[38rem]:px-5">
      <div className="scrollbar-thin max-h-80 space-y-3 @[61rem]:max-h-[26rem] overflow-y-auto py-3">
        {!reviews.ok && <p className="text-xs text-warn">No se pudieron consultar tus revisiones.</p>}
        {reviews.ok && reviews.value.issueCount > 0 && (
          <div>
            <a href="https://github.com/pulls/review-requested" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 text-[13px] hover:underline">
              <IconMessage size={15} /> Revisiones solicitadas · {reviews.value.issueCount}
            </a>
            {requested.map(pr => <Task key={pr.url} url={pr.url} title={pr.title} label={pr.repository.nameWithOwner + ' #' + pr.number} />)}
          </div>
        )}
        {!projects.ok && <p className="text-xs text-warn">No se pudieron consultar los proyectos.</p>}
        {reviews.ok && projects.ok && !requested.length && !open.length && (
          <p className="flex items-center gap-2 text-xs text-muted">
            <IconCircleCheck size={16} className="shrink-0 text-ok" /> Sin revisiones, PR ni issues pendientes
          </p>
        )}
        {open.map(({ project, icon: Icon, list, type, path }) => (
          <div key={project.name + path}>
            <a href={project.url + path} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 text-[13px] hover:underline">
              <Icon size={15} /> {type} · {project.name} ({list.totalCount})
            </a>
            {list.nodes.slice(0, 3).map(item => (
              <Task key={item.url} url={item.url} title={item.title}
                label={'#' + item.number + ('isDraft' in item && item.isDraft ? ' · Borrador' : '')} />
            ))}
          </div>
        ))}
      </div>
      {projects.ok && (
        <Suspense fallback={<p className="pt-3 text-xs text-muted">Consultando Actions…</p>}>
          <Checks projects={projects.value} />
        </Suspense>
      )}
      </div>
    </Card>
  )
}
