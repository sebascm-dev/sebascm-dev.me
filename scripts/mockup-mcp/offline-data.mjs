// Solo datos. Ningún componente, estilo, código del servidor o texto del agente.
const services = ['Valoración de movilidad', 'Sesión de seguimiento', 'Ejercicio terapéutico'].map((name, i) => ({
  name,
  id: String(i + 1),
  duration_minutes: [45, 30, 60][i],
  price: [45, 30, 60][i],
}))
const day = (i) => {
  const d = new Date()
  d.setDate(d.getDate() + i)
  return d.toLocaleDateString('sv-SE')
}
const patient = { id: 'demo', profile_completed: true, name: 'Paciente de prueba', avatar_url: null }
const appointments = services.slice(0, 2).map((service, i) => ({
  id: String(i),
  service,
  status: 'confirmed',
  start_at: day(i + 3) + 'T10:00:00',
  end_at: day(i + 3) + 'T10:45:00',
}))
export async function createServerClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'demo' } } }) },
    from(table) {
      if (!['patients', 'appointments', 'schedule_blocks'].includes(table)) throw Error('Datos no disponibles')
      return {
        select() {
          return this
        },
        eq() {
          return this
        },
        lte() {
          return this
        },
        gte() {
          return this
        },
        limit() {
          return { data: [] }
        },
        single() {
          return { data: patient }
        },
        order() {
          return { data: appointments }
        },
      }
    },
  }
}
export async function getSettings() {
  return { settings: { allow_patient_booking: true, cancellation_hours: 24 } }
}
export async function getBookingServices() {
  return { services }
}
export async function getBookingAvailability() {
  return {
    availability: Object.fromEntries(
      Array.from({ length: 13 }, (_, i) => [day(i + 1), ['09:30', '10:00', '16:00']]),
    ),
  }
}
export async function createBooking({ startAt, serviceId }) {
  return {
    success: true,
    appointment: { id: 'demo', start_at: startAt, service: services.find((s) => s.id === serviceId) },
  }
}
export async function getWorkingHours() {
  return {
    workingHours: Object.fromEntries(
      ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((key, i) => [
        key,
        { active: i < 5, start: '09:00', end: '14:00' },
      ]),
    ),
  }
}
export async function getPatientDocuments() {
  return {
    data: ['Consentimiento de ejemplo', 'Información de prueba'].map((name, id) => ({
      id,
      name,
      created_at: day(-4),
    })),
  }
}
export async function unavailable() {
  throw Error('Operación no disponible sin conexión')
}
export {
  unavailable as login,
  unavailable as signInWithGoogleIdToken,
  unavailable as cancelAppointment,
  unavailable as getDocumentSignedUrl,
}
