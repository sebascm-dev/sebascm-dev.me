'use client'

import { useEffect, useState } from 'react'

export default function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const toggleVisibility = () => {
      // En el móvil, el pie ya trae su propio «Al estanque»: que el botón no lo tape
      const footer = document.querySelector('[data-journey-footer]')?.getBoundingClientRect()
      const atFooter = Boolean(footer?.height && footer.top < window.innerHeight - 40)
      setIsVisible(window.scrollY > 400 && !atFooter)
    }

    toggleVisibility()
    window.addEventListener('scroll', toggleVisibility, { passive: true })
    return () => window.removeEventListener('scroll', toggleVisibility)
  }, [])

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Volver arriba"
      aria-hidden={!isVisible}
      tabIndex={isVisible ? 0 : -1}
      className={`fixed bottom-4 right-4 z-50 p-2.5 lg:bottom-8 lg:right-8 lg:p-3 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--accent)] shadow-lg transition-[opacity,transform,background-color,color] duration-200 ease-out hover:bg-[var(--accent)] hover:text-[var(--background)] active:scale-90 cursor-pointer flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-[var(--background)] group ${
        isVisible ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto' : 'opacity-0 scale-50 translate-y-5 pointer-events-none'
      }`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-full border-2 border-[var(--accent)] pointer-events-none opacity-0 group-hover:animate-ping"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="relative z-10 w-6 h-6 transition-transform duration-150 group-hover:scale-105"
      >
        <path d="M12 5l0 14" />
        <path d="M18 11l-6 -6" />
        <path d="M6 11l6 -6" />
      </svg>
    </button>
  )
}
