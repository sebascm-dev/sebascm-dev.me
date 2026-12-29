'use client'

import type { ProjectView } from '@/lib/project-editor'
import type { GroveTheme } from '@/lib/project-plot'
import PlotWind from './PlotWind'
import PlotBack from './PlotBack'
import { PlotGallery, PlotPanels } from './PlotGallery'
import { PlotSummary } from './PlotSummary'
import styles from './project-sheet.module.css'

export default function ProjectSheet({
  view,
  theme,
  preview = false,
  previewSummary = false,
}: {
  view: ProjectView
  theme: GroveTheme
  preview?: boolean
  previewSummary?: boolean
}) {
  return (
    <article className={styles.sheet} data-project-sheet="">
      <PlotWind />
      <div className={styles.inner}>
        <header className={styles.header}>
          <div className={styles.toolbar}>
            <PlotBack className={styles.back} preview={preview} />
          </div>
          <h1 className={styles.title}>{view.title}</h1>
        </header>
        <PlotPanels
          key={previewSummary ? "writing" : "browsing"}
          initialSummary={previewSummary}
          gallery={<PlotGallery media={view.media} theme={theme} title={view.title} preview={preview} />}
          summary={<PlotSummary view={view} />}
        />
      </div>
    </article>
  )
}
