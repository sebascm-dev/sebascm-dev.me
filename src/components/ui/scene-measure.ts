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
