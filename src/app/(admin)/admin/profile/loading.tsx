export default function ProfileLoading() {
  return (
    <div
      className="flex flex-col gap-4 animate-pulse motion-reduce:animate-none"
      style={{ height: 'calc(100vh - 140px)' }}
      role="status"
    >
      <span className="sr-only">Cargando perfil…</span>
      <div className="flex gap-8 flex-1 min-h-0">
        <div className="flex flex-col gap-4 shrink-0" style={{ width: 680 }}>
          <div className="h-4 w-36 rounded bg-[#141414]" />
          <div className="flex-1 rounded-xl border border-[#1a1a1a] bg-[#0d0d0d]" />
          <div className="h-10 rounded-lg bg-[#141414]" />
        </div>
        <div
          className="flex flex-col gap-4 min-h-0"
          style={{ width: 'calc((100vh - 140px - 96px) * 210 / 297)' }}
        >
          <div className="h-4 w-36 rounded bg-[#141414]" />
          <div className="flex-1 rounded-lg border border-[#1a1a1a] bg-[#0d0d0d]" />
          <div className="h-10 rounded-lg bg-[#141414]" />
        </div>
      </div>
    </div>
  )
}
