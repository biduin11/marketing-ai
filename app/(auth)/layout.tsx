import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { Brand } from "@/components/brand"

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (session?.user) redirect("/")

  return (
    <main className="grid min-h-dvh place-items-center bg-card px-5 py-10 sm:bg-background">
      <div className="w-full max-w-[420px] sm:rounded-xl sm:border sm:bg-card sm:p-9">
        <div className="mb-9"><Brand /></div>
        {children}
      </div>
    </main>
  )
}
