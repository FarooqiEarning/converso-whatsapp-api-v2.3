"use client"

import { useAuth } from "@/app/context/auth-context"
import { Sidebar } from "@/components/layout/sidebar"
import { Header } from "@/components/layout/header"
import { useRouter, usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { apiClient } from "@/lib/api-client"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, token, activeOrg, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [subLoading, setSubLoading] = useState(true)

  useEffect(() => {
    if (loading) return

    if (!user) {
      router.push("/login")
      return
    }

    // Platform SUPER_ADMIN has access to everything
    if (user.globalRole === "SUPER_ADMIN") {
      setSubLoading(false)
      return
    }

    if (!token || !activeOrg) {
      setSubLoading(false)
      return
    }

    async function verifySubscription() {
      try {
        setSubLoading(true)
        const sub = await apiClient.get<any>("/saas/billing/subscription", token, activeOrg!.id)

        if (sub && sub.status !== "ACTIVE" && sub.status !== "EXPIRING_SOON" && sub.status !== "GRACE_PERIOD") {
          // Fetch payment history to determine whether they've submitted proof of payment
          const history = await apiClient.get<any[]>("/saas/payments/history", token, activeOrg!.id)
          const hasPaymentSubmitted = history && history.length > 0

          // Allow accessing billing page and support page to resolve invoice or get help
          if (pathname !== "/billing" && pathname !== "/support") {
            if (hasPaymentSubmitted) {
              router.push("/onboarding/waiting-approval")
            } else {
              router.push("/onboarding/select-plan")
            }
          }
        }
      } catch (error) {
        console.error("Subscription validation failed:", error)
      } finally {
        setSubLoading(false)
      }
    }

    verifySubscription()
  }, [user, token, activeOrg, loading, pathname, router])

  if (loading || subLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-full animate-pulse bg-primary/20" />
          <p className="text-sm text-muted-foreground animate-pulse">Loading workspace...</p>
        </div>
      </div>
    )
  }

  if (!user) return null

  // Ensure admin routes are only accessible by SUPER_ADMIN
  if (pathname.startsWith("/admin") && user.globalRole !== "SUPER_ADMIN") {
    router.push("/")
    return null
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto bg-muted/20 p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
