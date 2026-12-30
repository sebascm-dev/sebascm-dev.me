// Portfolio con una persona y tres proyectos inventados. Ningún dato de aquí es real.
import { REPOS } from './mocks.mjs'

const text = (value) => "'" + String(value).replaceAll("'", "''") + "'"
const list = (values) => 'ARRAY[' + values.map(text).join(',') + ']::text[]'

const projects = [
  {
    slug: 'web-de-servicios',
    title: 'Web de Servicios',
    description: 'Web de una empresa de reformas que explica cada servicio y recibe solicitudes ordenadas.',
    cover: 'servicios-portada',
    shots: [['servicios-inicio', 'Inicio'], ['servicios-lista', 'Servicios'], ['servicios-proceso', 'Proceso'], ['servicios-contacto', 'Contacto']],
    challenge: 'Las consultas llegaban por varios canales y sin los datos necesarios para preparar una respuesta.',
    solution: 'Una web que presenta cada servicio, enseña el proceso paso a paso y recoge la solicitud completa en un único formulario.',
    features: [['Catálogo de servicios con precios orientativos', 1], ['Proceso explicado en cuatro pasos', 2], ['Solicitud guiada con aviso inmediato', 3], ['Diseño adaptado a móvil y ordenador', 0]],
    stack: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'Supabase'],
    status: 'Finalizado', start: '2026-07', end: '2026-10', months: 5,
  },
  {
    slug: 'reservas-de-taller',
    title: 'Reservas de Taller',
    description: 'Calendario para reservar plaza en talleres creativos sin llamadas ni mensajes.',
    cover: 'talleres-portada',
    shots: [],
    challenge: 'Las plazas se apuntaban a mano y a veces se repetían.',
    solution: 'Un calendario con plazas en directo y confirmación automática.',
    features: [['Plazas disponibles en directo'], ['Lista de espera automática']],
    stack: ['Next.js', 'Supabase', 'TypeScript'],
    status: 'Finalizado', start: '2026-03', end: '2026-06', months: 9,
  },
  {
    slug: 'tienda-de-ceramica',
    title: 'Tienda de Cerámica',
    description: 'Tienda en línea de piezas hechas a mano, con existencias reales por unidad.',
    cover: 'ceramica-portada',
    shots: [],
    challenge: 'Cada pieza es única y se vendía dos veces.',
    solution: 'Una tienda que reserva la pieza al añadirla a la cesta.',
    features: [['Existencias por pieza única'], ['Pago en un solo paso']],
    stack: ['Next.js', 'Stripe', 'Tailwind CSS'],
    status: 'En desarrollo', start: '2026-11', months: 1,
  },
]

export default {
  schema: 'drizzle',
  env: { NEXT_PUBLIC_APP_URL: 'https://portfolio-demo.example' },
  // Lo que hay que esperar en el navegador antes de capturar.
  ready: '!document.querySelector("[data-scene-loader]")',
  seed({ now }) {
    const sql = [
      `insert into profile(first_name,last_name_1,last_name_2,email,location,province,job_title,degree,bio,available,github,linkedin)
       values('Alex','Rivera','Campos','hola@example.com','Puerto Claro','España','Estudio Marea','Desarrollador de producto',
       'Diseño y construyo webs, reservas y automatizaciones que resuelven problemas concretos de pequeños negocios.',true,
       'https://github.com/ejemplo','https://linkedin.com/in/ejemplo');`,
      `insert into settings(activity_tooltip_enabled) values(true);`,
    ]
    let image = 0
    projects.forEach((p, i) => {
      const ids = p.shots.map(() => ++image)
      const content = JSON.stringify({
        version: 2,
        challenge: p.challenge,
        solution: p.solution,
        features: p.features.map(([label, shot]) => ({ text: label, ...(shot !== undefined && { imageId: ids[shot] }) })),
        album: p.shots.map(([, caption], n) => ({ id: ids[n], caption })),
        showRepo: false,
        guide: { shots: [], mockups: [], beats: [], sources: [] },
        locks: [],
      })
      const created = new Date(now.getTime() - (i + 1) * 86400000).toISOString()
      sql.push(`insert into projects(slug,title,description,content,cover_url,tech_stack,status,period_start,period_end,repo_id,published,created_at)
        values(${[p.slug, p.title, p.description, content, `/demo/${p.cover}.webp`].map(text).join(',')},${list(p.stack)},${text(p.status)},${text(p.start)},${p.end ? text(p.end) : 'null'},${text(REPOS[i].id)},true,${text(created)});`)
      p.shots.forEach(([file], n) =>
        sql.push(`insert into project_images(project_id,url,key,kind,sort_order) values((select id from projects where slug=${text(p.slug)}),${text(`/demo/${file}.webp`)},${text(`proyectos/${p.slug}/${file}.webp`)},'mockup',${n});`),
      )
    })
    return sql.join('\n')
  },
}
