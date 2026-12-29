// Fixed examples only. No project text, images, HTML or agent-provided content.
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, bold = false) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif'
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function card(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save()
  ctx.shadowColor = '#031d3866'
  ctx.shadowBlur = 60
  ctx.shadowOffsetY = 30
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, 42)
  ctx.fill()
  ctx.restore()
}

export function drawConfirmation(out: HTMLCanvasElement, reverse: boolean) {
  const ctx = out.getContext('2d')!
  ctx.save()
  ctx.translate((reverse ? 0.335 : 0.665) * out.width, out.height / 2)
  ctx.scale(out.width / 1920, out.height / 1080)
  ctx.translate(-426, -276)
  card(ctx, 852, 552)
  ctx.fillStyle = '#d6f5ec'
  ctx.beginPath()
  ctx.arc(94, 92, 42, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#08675c'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.strokeRect(73, 78, 42, 28)
  ctx.beginPath()
  ctx.moveTo(73, 78)
  ctx.lineTo(94, 94)
  ctx.lineTo(115, 78)
  ctx.stroke()
  label(ctx, 'CORREO DE EJEMPLO', 162, 101, 25, '#08675c', true)
  label(ctx, 'Tu cita está confirmada', 56, 221, 55, '#102739', true)
  label(ctx, 'Hemos recibido tu reserva.', 58, 293, 34, '#405568')
  label(ctx, 'Te esperamos a la hora que has elegido.', 58, 341, 34, '#405568')
  ctx.fillStyle = '#e2ecec'
  ctx.fillRect(56, 402, 740, 2)
  label(ctx, 'Puedes consultar los detalles en Mis Citas.', 58, 479, 31, '#405568')
  ctx.restore()
}

export function calendarReminder() {
  const canvas = document.createElement('canvas')
  canvas.width = 1170
  canvas.height = 2532
  const ctx = canvas.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 980, 2450)
  sky.addColorStop(0, '#08233e')
  sky.addColorStop(0.52, '#25898e')
  sky.addColorStop(1, '#061e3b')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1170, 2532)
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = '#b5ffed30'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(1390, 2490, 810 + i * 44, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.translate(65, 798)
  card(ctx, 1040, 720)
  label(ctx, 'CALENDARIO', 72, 152, 74, '#08675c', true)
  label(ctx, 'Tu próxima cita', 68, 332, 116, '#102739', true)
  label(ctx, 'Dentro de 30 minutos', 72, 465, 82, '#405568')
  label(ctx, 'Recordatorio de ejemplo', 72, 625, 62, '#526977')
  return canvas.toDataURL('image/png')
}
