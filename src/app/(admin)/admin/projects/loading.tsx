export default function ProjectsLoading() {
  return (
    <div className="space-y-4 animate-pulse motion-reduce:animate-none" role="status">
      <span className="sr-only">Cargando proyectos…</span>
      <div className="flex items-center justify-between">
        <div className="h-4 w-24 rounded bg-[#141414]" />
        <div className="h-9 w-36 rounded-lg bg-[#141414]" />
      </div>
      <div className="bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl divide-y divide-[#1a1a1a]">
        <div className="h-16 px-4 py-3" />
        <div className="h-16 px-4 py-3" />
        <div className="h-16 px-4 py-3" />
      </div>
    </div>
  )
}
