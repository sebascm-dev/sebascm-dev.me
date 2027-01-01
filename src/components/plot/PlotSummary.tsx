import { useState } from 'react'
import { IconArrowUpRight, IconBrandGithub, IconPhoto } from '@tabler/icons-react'
import type { ProjectView } from '@/lib/project-editor'
import { useGallery } from './PlotGallery'
import styles from './project-sheet.module.css'

export function PlotSummary({ view }: { view: ProjectView }) {
  const { select, selected } = useGallery()
  const [more, setMore] = useState(false)
  const { description, challenge, solution, result, features, stack, live, repo } = view
  const details = !!(features.length || stack.length)
  return (
    <section
      className={styles.summary}
      data-more={more && details}
      data-details={details}
      aria-label="Resumen del proyecto"
    >
      {(view.status || view.period) && (
        <p className={styles.status}>{[view.status, view.period].filter(Boolean).join(' · ')}</p>
      )}
      <div className={styles.story}>
        {description && <p className={styles.lede}>{description}</p>}
        {challenge && (
          <section>
            <h2>El problema</h2>
            <p>{challenge}</p>
          </section>
        )}
        {solution && (
          <section>
            <h2>La solución</h2>
            <p>{solution}</p>
          </section>
        )}
        {result && (
          <section>
            <h2>El resultado</h2>
            <p>{result}</p>
          </section>
        )}
      </div>
      {details && (
        <div className={styles.specifics}>
          {!!features.length && (
            <section>
              <h2>Funcionalidades</h2>
              <ul className={styles.details}>
                {features.map(({ text, index }, i) => (
                  <li key={i}>
                    {index == null ? (
                      text
                    ) : (
                      <button type="button" aria-pressed={selected === index} onClick={() => select(index)}>
                        {text} <IconPhoto size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!!stack.length && (
            <ul aria-label="Tecnologías" className={styles.stack}>
              {stack.map((name, i) => (
                <li key={i}>{name}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className={styles.links}>
        {details && (
          <button className={styles.more} type="button" onClick={() => setMore(!more)}>
            {more ? 'Volver al resumen' : 'Ver detalles'}
          </button>
        )}
        {live && (
          <a
            className={`${styles.action} ${styles.primary}`}
            href={live}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver {new URL(live).hostname.replace(/^www\./, '')} <IconArrowUpRight size={14} />
          </a>
        )}
        {repo && (
          <a className={styles.action} href={repo} target="_blank" rel="noopener noreferrer">
            <IconBrandGithub size={14} /> GitHub
          </a>
        )}
      </div>
    </section>
  )
}
