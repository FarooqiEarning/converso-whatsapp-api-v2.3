"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { CheckCircle2, ChevronRight, LogOut, ArrowRight, ShieldCheck } from "lucide-react"
import type { Plan } from "@/types"

export default function SelectPlanPage() {
  const { token, activeOrg, logout } = useAuth()
  const router = useRouter()
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token || !activeOrg) return

    async function fetchPlans() {
      try {
        setLoading(true)
        const data = await apiClient.get<Plan[]>("/saas/billing/plans", token, activeOrg!.id)
        setPlans(data)
      } catch (error: any) {
        toast.error(error.message || "Failed to load pricing plans")
      } finally {
        setLoading(false)
      }
    }

    fetchPlans()
  }, [token, activeOrg])

  const handleSelectPlan = (planId: string) => {
    router.push(`/onboarding/submit-payment?planId=${planId}`)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background/50 p-4 space-y-6">
        <div className="text-center space-y-2">
          <Skeleton className="h-10 w-64 mx-auto" />
          <Skeleton className="h-4 w-96 mx-auto" />
        </div>
        <div className="grid gap-6 md:grid-cols-3 max-w-6xl w-full">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="flex flex-col h-[450px]">
              <CardHeader className="space-y-2">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-10 w-28 mt-4" />
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                {[1, 2, 3, 4].map((j) => (
                  <Skeleton key={j} className="h-4 w-full" />
                ))}
              </CardContent>
              <CardFooter>
                <Skeleton className="h-10 w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 p-6 md:p-12 relative overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />

      {/* Top Navbar */}
      <div className="flex justify-between items-center max-w-7xl w-full mx-auto mb-12 relative z-10">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground p-1.5 rounded-lg">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <span className="text-xl font-bold tracking-tight text-foreground">Converso Empire</span>
        </div>
        <Button variant="ghost" size="sm" onClick={logout} className="text-muted-foreground hover:text-foreground">
          <LogOut className="mr-2 h-4 w-4" /> Log Out
        </Button>
      </div>

      {/* Hero Header */}
      <div className="text-center max-w-3xl mx-auto mb-16 space-y-4 relative z-10">
        <Badge variant="outline" className="px-3 py-1 bg-background text-primary border-primary/20 text-xs font-semibold uppercase tracking-wider animate-pulse">
          Account Setup Stage 2
        </Badge>
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
          Activate Your SaaS Workspace
        </h1>
        <p className="text-lg text-muted-foreground">
          Please select a premium pricing plan for <span className="font-semibold text-foreground">{activeOrg?.name}</span> to unlock instances, dashboard access, and advanced integrations.
        </p>
      </div>

      {/* Pricing Cards Grid */}
      <div className="grid gap-8 md:grid-cols-3 max-w-6xl w-full mx-auto relative z-10 flex-1 items-stretch">
        {plans.map((plan) => {
          const isBusiness = plan.id.toLowerCase().includes("business")
          const isProfessional = plan.id.toLowerCase().includes("professional")

          return (
            <Card 
              key={plan.id} 
              className={`flex flex-col relative transition-all duration-300 hover:scale-[1.02] hover:shadow-xl ${
                isProfessional 
                  ? 'border-primary ring-2 ring-primary/20 shadow-lg md:scale-[1.03] hover:scale-[1.05]' 
                  : 'border-border/65'
              }`}
            >
              {isProfessional && (
                <div className="absolute top-0 right-1/2 translate-x-1/2 -translate-y-1/2 z-20">
                  <Badge className="bg-primary text-primary-foreground font-semibold px-4 py-1 uppercase text-[10px] tracking-wider rounded-full shadow-md">
                    Most Popular
                  </Badge>
                </div>
              )}
              <CardHeader className="p-6 pb-4">
                <CardTitle className="text-2xl font-bold text-foreground">{plan.name}</CardTitle>
                <CardDescription className="min-h-[40px] mt-1">{plan.description || "The ideal tier to scale your WhatsApp interactions."}</CardDescription>
                <div className="mt-6 flex items-baseline text-4xl font-extrabold text-foreground">
                  ${plan.price}
                  <span className="ml-1 text-sm font-normal text-muted-foreground">/{plan.billingCycle.toLowerCase()}</span>
                </div>
              </CardHeader>
              <CardContent className="p-6 pt-2 flex-1">
                <div className="border-t my-4 opacity-50" />
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">What's Included:</p>
                <ul className="space-y-3.5 text-sm">
                  <li className="flex items-center text-foreground font-medium">
                    <CheckCircle2 className="mr-3 h-5 w-5 text-emerald-500 flex-shrink-0" />
                    {plan.maxInstances} Connected WhatsApp Instance{plan.maxInstances !== 1 && 's'}
                  </li>
                  <li className="flex items-center text-foreground font-medium">
                    <CheckCircle2 className="mr-3 h-5 w-5 text-emerald-500 flex-shrink-0" />
                    {plan.maxUsers} Organization Member{plan.maxUsers !== 1 && 's'}
                  </li>
                  {Object.entries(plan.features || {}).map(([feature, value]) => (
                    <li key={feature} className="flex items-center text-muted-foreground">
                      <CheckCircle2 className="mr-3 h-5 w-5 text-emerald-500/80 flex-shrink-0" />
                      <span className="capitalize">{feature.replace(/([A-Z])/g, ' $1').trim()}: {String(value)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="p-6 mt-auto">
                <Button 
                  onClick={() => handleSelectPlan(plan.id)}
                  className="w-full text-sm font-semibold h-11"
                  variant={isProfessional ? "default" : "outline"}
                >
                  Choose {plan.name} <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {/* Footer support */}
      <div className="text-center text-xs text-muted-foreground mt-16 max-w-md mx-auto">
        Need custom quotas or enterprise billing? We can accommodate your scale. Contact us at <a href="mailto:support@conversoempire.world" className="underline text-foreground">support@conversoempire.world</a>
      </div>
    </div>
  )
}
