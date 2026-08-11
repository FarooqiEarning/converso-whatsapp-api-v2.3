"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { ShieldCheck, LogOut, RefreshCw, AlertTriangle, Clock, CheckCircle2, MessageSquare, ExternalLink } from "lucide-react"

export default function WaitingApprovalPage() {
  const { token, activeOrg, logout } = useAuth()
  const router = useRouter()
  const [latestPayment, setLatestPayment] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const checkStatus = async (showToast = false) => {
    if (!token || !activeOrg) return
    try {
      setIsRefreshing(true)
      const history = await apiClient.get<any[]>("/saas/payments/history", token, activeOrg.id)
      
      if (!history || history.length === 0) {
        toast.error("No payment record found. Redirecting to plan selection.")
        router.push("/onboarding/select-plan")
        return
      }

      const latest = history[0] // history is returned in descending order
      setLatestPayment(latest)

      // If approved, redirect to dashboard
      if (latest.status === "APPROVED") {
        toast.success("Your payment was approved! Welcome aboard.")
        router.push("/")
      } else if (showToast) {
        toast.success("Status checked! Current status is " + latest.status.replace("_", " "))
      }
    } catch (error: any) {
      console.error("Failed to load status:", error)
      if (showToast) toast.error("Failed to refresh status")
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    checkStatus()

    // Setup polling every 30 seconds
    const interval = setInterval(() => {
      checkStatus()
    }, 30000)

    return () => clearInterval(interval)
  }, [token, activeOrg])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background/50 p-4 space-y-6">
        <RefreshCw className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground animate-pulse">Checking approval status...</p>
      </div>
    )
  }

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case "APPROVED":
        return {
          title: "Payment Verified!",
          color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
          icon: <CheckCircle2 className="h-12 w-12 text-emerald-500" />,
          description: "Your workspace is now active. You have full premium permissions."
        }
      case "REJECTED":
        return {
          title: "Payment Verification Failed",
          color: "text-destructive bg-destructive/10 border-destructive/20",
          icon: <AlertTriangle className="h-12 w-12 text-destructive" />,
          description: "The administrator rejected the transaction. See details and submit a new receipt."
        }
      case "INFO_REQUESTED":
        return {
          title: "Action Required: Info Requested",
          color: "text-warning bg-amber-500/10 border-amber-500/20",
          icon: <AlertTriangle className="h-12 w-12 text-amber-500" />,
          description: "The administrator requires additional proof. See the administrator notes below."
        }
      case "UNDER_REVIEW":
      case "PENDING":
      default:
        return {
          title: "Awaiting Administrator Verification",
          color: "text-blue-500 bg-blue-500/10 border-blue-500/20",
          icon: <Clock className="h-12 w-12 text-blue-500 animate-pulse" />,
          description: "We are currently verifying your transaction. This process normally takes between 10 to 60 minutes."
        }
    }
  }

  const display = getStatusDisplay(latestPayment?.status || "PENDING")

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 p-6 md:p-12 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />

      {/* Top Navbar */}
      <div className="flex justify-between items-center max-w-2xl w-full mx-auto mb-12 relative z-10">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground p-1.5 rounded-lg">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <span className="font-bold tracking-tight text-sm text-foreground">Converso Empire</span>
        </div>
        <Button variant="ghost" size="sm" onClick={logout} className="text-muted-foreground hover:text-foreground">
          <LogOut className="mr-2 h-4 w-4" /> Log Out
        </Button>
      </div>

      {/* Main waiting card */}
      <div className="max-w-2xl w-full mx-auto relative z-10 flex-1 flex flex-col justify-center">
        <Card className="shadow-xl border-border/80">
          <CardHeader className="text-center pt-8 pb-6 border-b">
            <div className="mx-auto flex justify-center mb-4">
              {display.icon}
            </div>
            <CardTitle className="text-2xl font-extrabold text-foreground">{display.title}</CardTitle>
            <CardDescription className="text-sm px-6 mt-2">{display.description}</CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {/* Payment Meta Info */}
            <div className="grid grid-cols-2 gap-4 text-sm bg-muted/40 p-4 rounded-lg">
              <div>
                <span className="text-xs text-muted-foreground block uppercase font-medium tracking-wider">Workspace</span>
                <span className="font-semibold text-foreground">{activeOrg?.name}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block uppercase font-medium tracking-wider">Pricing Plan</span>
                <span className="font-semibold text-primary">{latestPayment?.plan?.name}</span>
              </div>
              <div className="col-span-2 border-t my-1" />
              <div>
                <span className="text-xs text-muted-foreground block uppercase font-medium tracking-wider">Transaction ID</span>
                <span className="font-mono text-xs font-semibold text-foreground break-all">{latestPayment?.transactionId || "—"}</span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block uppercase font-medium tracking-wider">Amount Paid</span>
                <span className="font-semibold text-emerald-600">${latestPayment?.amount.toFixed(2)}</span>
              </div>
              <div className="col-span-2 border-t my-1" />
              <div className="col-span-2">
                <span className="text-xs text-muted-foreground block uppercase font-medium tracking-wider">Submitted Time</span>
                <span className="text-xs font-medium text-foreground">
                  {latestPayment?.createdAt ? new Date(latestPayment.createdAt).toLocaleString() : "N/A"}
                </span>
              </div>
            </div>

            {/* Admin Notes Box */}
            {(latestPayment?.status === "REJECTED" || latestPayment?.status === "INFO_REQUESTED" || latestPayment?.adminNotes) && (
              <div className={`p-4 rounded-lg border text-sm ${
                latestPayment.status === "REJECTED" ? "bg-red-50/50 border-red-200 text-red-800" :
                latestPayment.status === "INFO_REQUESTED" ? "bg-amber-50/50 border-amber-200 text-amber-800" :
                "bg-muted/30 border-border text-foreground"
              }`}>
                <h5 className="font-bold flex items-center gap-1.5 mb-1.5 uppercase text-xs tracking-wider">
                  📢 Administrator Feedback
                </h5>
                <p className="text-sm font-medium leading-relaxed">
                  {latestPayment.adminNotes || "No details provided by the reviewer."}
                </p>
              </div>
            )}
          </CardContent>
          <CardFooter className="p-6 border-t bg-muted/10 flex flex-col sm:flex-row gap-3 justify-between">
            {latestPayment?.status === "REJECTED" || latestPayment?.status === "INFO_REQUESTED" ? (
              <Button 
                onClick={() => router.push("/onboarding/select-plan")} 
                className="w-full sm:w-auto px-6"
              >
                Submit New Payment
              </Button>
            ) : (
              <Button 
                onClick={() => checkStatus(true)} 
                disabled={isRefreshing}
                variant="outline"
                className="w-full sm:w-auto px-6"
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                Manual Refresh
              </Button>
            )}

            <div className="flex gap-2 w-full sm:w-auto">
              <Button 
                variant="ghost" 
                onClick={() => router.push("/support")}
                className="flex-1 sm:flex-none text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <MessageSquare className="mr-2 h-4 w-4" /> Support
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>

      <div className="text-center text-xs text-muted-foreground mt-8">
        Your workspace is pending subscription validation. You can navigate to <a href="/support" className="underline text-foreground">Support Tickets</a> to request help.
      </div>
    </div>
  )
}
