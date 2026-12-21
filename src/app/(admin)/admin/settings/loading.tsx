export default function SettingsLoading() {
  return (
    <div className="max-w-xl" role="status">
      <span className="sr-only">Cargando ajustes…</span>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)] mb-4">
        Ajustes
      </p>
      <div className="space-y-6 animate-pulse motion-reduce:animate-none">
        <div className="h-64 rounded-lg border border-white/10 bg-[#0d0d0d]" />
        <div className="h-24 rounded-lg border border-[#1a1a1a] bg-[#0d0d0d]" />
        <div className="h-10 w-40 rounded-lg bg-[#141414]" />
      </div>
    </div>
  )
}
