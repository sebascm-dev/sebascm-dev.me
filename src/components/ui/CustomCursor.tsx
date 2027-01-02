'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useReducedMotion } from '@/lib/use-reduced-motion';

/** Estado visual del cursor */
export type CursorState = 'hidden' | 'default' | 'interactive' | 'text';

/** Elementos pulsables: el círculo crece sobre ellos */
const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'summary',
  'label',
  'select',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  '[data-cursor="pointer"]',
].join(', ');

/** Campos donde se escribe: ahí vuelve el cursor de texto nativo */
const TEXT_SELECTOR = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"])',
  'textarea',
  '[contenteditable="true"]',
].join(', ');

/** Solo con ratón o trackpad: en pantallas táctiles no hay cursor que sustituir */
const FINE_POINTER_QUERY = '(pointer: fine) and (hover: hover)';

/** Clase en <html> que oculta el cursor nativo (ver globals.css) */
const ACTIVE_CLASS = 'custom-cursor';

/** Tamaño (px) y aspecto del círculo en cada estado */
const APPEARANCE: Record<Exclude<CursorState, 'hidden' | 'text'>, { size: number; fill: string; border: string; glow: string }> = {
  default: { size: 12, fill: 'rgba(34, 211, 238, 0)', border: 'rgba(34, 211, 238, 0.85)', glow: '0 0 0 rgba(34, 211, 238, 0)' },
  interactive: { size: 38, fill: 'rgba(34, 211, 238, 0.14)', border: 'rgba(103, 232, 249, 1)', glow: '0 0 18px rgba(34, 211, 238, 0.45)' },
};

/** Qué aspecto debe tener el cursor sobre `target` */
export function cursorStateFor(target: Element | null): CursorState {
  if (!target) return 'default';
  // Los diálogos modales (showModal) viven en la Top Layer por encima del cursor propio
  if (target.closest('dialog[open]')) return 'hidden';
  if (target.closest(TEXT_SELECTOR)) return 'text';
  const interactive = target.closest(INTERACTIVE_SELECTOR);
  if (!interactive) return 'default';
  // Un botón deshabilitado no se puede pulsar
  return interactive.matches(':disabled') ? 'default' : 'interactive';
}

function subscribeToPointer(onChange: () => void) {
  const query = window.matchMedia(FINE_POINTER_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const hasFinePointer = () => window.matchMedia(FINE_POINTER_QUERY).matches;

/** El destino de un evento puede ser el propio document, que no es un elemento */
const elementOf = (target: EventTarget | null) => (target instanceof Element ? target : null);

/**
 * Cursor circular propio: sigue al ratón en tiempo real (sin muelle ni retraso)
 * aplicando translate3d directo sobre el DOM y crece sobre elementos interactivos.
 * No se activa en pantallas táctiles y respeta la preferencia de movimiento reducido.
 */
export default function CustomCursor() {
  // En el servidor no hay ratón: se activa al hidratar
  const enabled = useSyncExternalStore(subscribeToPointer, hasFinePointer, () => false);
  const reducedMotion = useReducedMotion();
  const [state, setState] = useState<CursorState>('hidden');
  const [pressed, setPressed] = useState(false);

  // Posición directa en el DOM: 0 re-renders de React y 0 frames de retraso por spring
  const positionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    root.classList.add(ACTIVE_CLASS);

    const onMove = (event: PointerEvent) => {
      if (positionRef.current) {
        positionRef.current.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
      }
      // El primer movimiento lo hace visible; después manda el elemento bajo el cursor
      setState((current) => (current === 'hidden' ? cursorStateFor(elementOf(event.target)) : current));
    };
    const onOver = (event: PointerEvent) => {
      const next = cursorStateFor(elementOf(event.target));
      setState((current) => (current === next ? current : next));
    };
    const onLeave = () => {
      setPressed(false)
      setState((current) => (current === 'hidden' ? current : 'hidden'))
    }
    const onDown = () => setPressed(true)
    const onUp = () => setPressed(false)

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('blur', onUp, { passive: true });
    root.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      root.classList.remove(ACTIVE_CLASS);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  const visible = state === 'default' || state === 'interactive';
  const look = APPEARANCE[state === 'interactive' ? 'interactive' : 'default'];
  const size = look.size * (pressed ? 0.8 : 1);

  return (
    <div
      ref={positionRef}
      data-testid="custom-cursor"
      data-state={state}
      data-pressed={pressed}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[9999] will-change-transform"
      style={{ transform: 'translate3d(-100px, -100px, 0)' }}
    >
      {/* Anillo visual centrado sobre la coordenada exacta del puntero */}
      <div
        className={`-translate-x-1/2 -translate-y-1/2 rounded-full border ${
          reducedMotion ? '' : 'transition-[width,height,opacity,background-color,border-color,box-shadow] duration-150 ease-out'
        }`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          opacity: visible ? 1 : 0,
          backgroundColor: look.fill,
          borderColor: look.border,
          boxShadow: look.glow,
        }}
      />
    </div>
  );
}
