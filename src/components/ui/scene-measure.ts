// Medidas del contenido del Hero para las capas que se dibujan a su alrededor.

/** Caja de un elemento respecto a un antepasado, con offsetTop, que ignora las animaciones de entrada */
export function offsetBox(root: HTMLElement, element: HTMLElement) {
  let left = 0
  let top = 0
  let current: HTMLElement | null = element
  while (current && current !== root) {
    left += current.offsetLeft
    top += current.offsetTop
    current = current.offsetParent as HTMLElement | null
  }
  return { left, top, width: element.offsetWidth, height: element.offsetHeight }
}

/** Lo que ocupan de verdad las letras de cada bloque, no su caja, que llega hasta el final de la columna */
export function textBoxes(hero: HTMLElement) {
  const origin = hero.getBoundingClientRect()
  return [...hero.querySelectorAll<HTMLElement>('[data-journey-intro] > *')].flatMap((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const box = range.getBoundingClientRect()
    return box.width > 0 && box.height > 0
      ? [{ left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }]
      : []
  })
}
