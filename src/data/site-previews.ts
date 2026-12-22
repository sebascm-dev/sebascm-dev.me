// Título, resumen y captura de las webs que ya salen en el río por su repositorio, mientras no
// tengan ficha en el panel. En cuanto se publique un proyecto con el mismo nombre, manda la ficha.

export interface SitePreview {
  title: string
  summary: string
  image?: string
  /** La web aún no está en línea: se muestra el tablón sin enlace */
  offline?: boolean
  /** Es este mismo portfolio: no se muestra */
  own?: boolean
}

/** Por nombre de repositorio */
export const sitePreviews: Record<string, SitePreview> = {
  'celiamunozfisio.com': {
    title: 'Fisioterapia Celia',
    summary: 'Portal de pacientes: citas, historial y contacto con la clínica.',
    image: '/images/sites/celiamunozfisio.webp',
  },
  'condadopadelacademy.com': {
    title: 'Condado Padel Academy',
    summary: 'Web de una academia de pádel: escuela, torneos y comunidad.',
    image: '/images/sites/condadopadelacademy.webp',
  },
  'sebascm-dev.me': { title: 'Este portfolio', summary: '', own: true },
  electricsound: {
    title: 'ElectricSound',
    summary: 'En construcción.',
    offline: true,
  },
}
