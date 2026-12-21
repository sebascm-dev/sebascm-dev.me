export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="flex flex-1 bg-background text-foreground">{children}</main>
}
