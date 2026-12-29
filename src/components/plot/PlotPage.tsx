import type { GroveTheme } from '@/lib/project-plot'
import { editionFor, projectView, type ProjectInput } from '@/lib/project-editor'
import ProjectSheet from './ProjectSheet'

export default function PlotPage({ project, theme, showRepo }: { project: ProjectInput; theme: GroveTheme; showRepo: boolean }) {
  return <ProjectSheet view={projectView(project, editionFor(project), showRepo)} theme={theme} />
}
