export default function Loading() {
  return (
    <div role="status" className="space-y-5 motion-safe:animate-pulse">
      <span className="sr-only">Cargando panel…</span>
      <div className="h-6 w-44 rounded bg-white/10" />
      <div className="h-3 w-2/5 rounded bg-white/5" />
      <div className="h-36 rounded-lg border border-white/5 bg-white/[0.02]" />
    </div>
  )
}
