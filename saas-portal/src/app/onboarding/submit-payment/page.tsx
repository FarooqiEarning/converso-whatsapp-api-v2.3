"use client"

import { useEffect, useState, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { ArrowLeft, Copy, Check, Upload, ShieldCheck, HelpCircle, Loader2 } from "lucide-react"
import type { Plan } from "@/types"

function SubmitPaymentContent() {
  const { token, activeOrg } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const planId = searchParams.get("planId")

  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(true)
  const [transactionId, setTransactionId] = useState("")
  const [userNotes, setUserNotes] = useState("")
  const [screenshot, setScreenshot] = useState<File | null>(null)
  const [copiedAccount, setCopiedAccount] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!token || !activeOrg || !planId) {
      router.push("/onboarding/select-plan")
      return
    }

    async function fetchPlan() {
      try {
        setLoading(true)
        const plans = await apiClient.get<Plan[]>("/saas/billing/plans", token, activeOrg!.id)
        const foundPlan = plans.find((p) => p.id === planId)
        if (!foundPlan) {
          toast.error("Selected plan not found")
          router.push("/onboarding/select-plan")
          return
        }
        setPlan(foundPlan)
      } catch (error: any) {
        toast.error("Failed to load plan details")
      } finally {
        setLoading(false)
      }
    }

    fetchPlan()
  }, [planId, token, activeOrg, router])

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedAccount(true)
    toast.success("Account number copied to clipboard!")
    setTimeout(() => setCopiedAccount(false), 2000)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!plan || !transactionId) return

    setIsSubmitting(true)
    try {
      const apiUrl = "https://whatsapp.api.conversoempire.world"

      // Submit as FormData since it contains an optional screenshot file
      const formData = new FormData()
      formData.append("planId", plan.id)
      formData.append("transactionId", transactionId)
      formData.append("userNotes", userNotes)
      formData.append("billingCycle", "MONTHLY")
      if (screenshot) {
        formData.append("screenshot", screenshot)
      }

      const response = await fetch(`${apiUrl}/saas/payments/submit`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "x-org-id": activeOrg!.id,
        },
        body: formData,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to submit payment proof")
      }

      toast.success("Payment submitted successfully! Directing to verification dashboard.")
      router.push("/onboarding/waiting-approval")
    } catch (error: any) {
      toast.error(error.message || "An error occurred during submission")
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 p-4 md:p-8 relative overflow-hidden">
      {/* Background glow elements */}
      <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />

      {/* Top Navbar */}
      <div className="flex justify-between items-center max-w-4xl w-full mx-auto mb-8 relative z-10">
        <Button variant="ghost" size="sm" onClick={() => router.push("/onboarding/select-plan")}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Plans
        </Button>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <span className="font-semibold text-sm">Onboarding Payment Step</span>
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-5 max-w-4xl w-full mx-auto relative z-10">
        {/* Left Side: Payment Instructions */}
        <div className="md:col-span-2 space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">Verification Transfer</h2>
            <p className="text-sm text-muted-foreground">
              Please transfer the subscription fee to our verified SadaPay account. Take a screenshot or copy the receipt reference.
            </p>
          </div>

          <Card className="border-emerald-500/20 bg-emerald-500/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2 text-emerald-700">
                🏦 SadaPay Transfer Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-foreground">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider block">Account Name</span>
                <span className="font-semibold text-emerald-900 block text-base">Qamar Saeed</span>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider block">Account Number</span>
                <div className="flex items-center justify-between bg-white border rounded-md p-2 mt-1">
                  <span className="font-mono text-emerald-900 font-bold">03214060907</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-emerald-700 hover:bg-emerald-500/10"
                    onClick={() => copyToClipboard("03214060907")}
                  >
                    {copiedAccount ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-blue-500/20 bg-blue-500/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2 text-blue-700">
                <HelpCircle className="h-4 w-4" /> Need Help?
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-blue-800 leading-relaxed">
              Upon submitting, our system logs your request. An admin validates the transaction, issues the subscription, and emails you using <strong>Resend</strong> configuration.
            </CardContent>
          </Card>
        </div>

        {/* Right Side: Payment Form */}
        <div className="md:col-span-3">
          <Card className="shadow-lg">
            <CardHeader className="border-b bg-card pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-xl font-bold">Submit Payment Receipt</CardTitle>
                  <CardDescription>Enter details for organization: {activeOrg?.name}</CardDescription>
                </div>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground block font-medium">Selected Plan</span>
                  <span className="font-extrabold text-primary text-base">{plan?.name}</span>
                  <span className="block text-xs font-semibold text-emerald-600">${plan?.price} Due</span>
                </div>
              </div>
            </CardHeader>
            <form onSubmit={handleSubmit}>
              <CardContent className="space-y-4 pt-6">
                <div className="space-y-2">
                  <Label htmlFor="transactionId">Transaction ID / Reference Number</Label>
                  <Input
                    id="transactionId"
                    placeholder="e.g. SADA-102938475"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">The unique transaction number received from SadaPay/Bank.</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="screenshot">Upload Payment Receipt Screenshot (Optional)</Label>
                  <div className="border-2 border-dashed rounded-lg p-6 hover:bg-muted/30 transition-colors cursor-pointer relative group">
                    <input
                      type="file"
                      id="screenshot"
                      className="absolute inset-0 opacity-0 cursor-pointer"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) {
                          if (file.size > 5 * 1024 * 1024) {
                            toast.error("File is too large. Max size is 5MB.")
                            return
                          }
                          setScreenshot(file)
                        }
                      }}
                    />
                    <div className="flex flex-col items-center justify-center text-center space-y-2">
                      <div className="rounded-full bg-primary/10 p-2 text-primary group-hover:bg-primary/20 transition-colors">
                        <Upload className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold text-foreground">
                        {screenshot ? screenshot.name : "Choose receipt image"}
                      </span>
                      <span className="text-xs text-muted-foreground">PNG, JPG, or WEBP up to 5MB</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="userNotes">Payment Notes (Optional)</Label>
                  <textarea
                    id="userNotes"
                    placeholder="E.g., Sent from SadaPay account under name John."
                    rows={3}
                    className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    value={userNotes}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setUserNotes(e.target.value)}
                  />
                </div>
              </CardContent>
              <CardFooter className="border-t bg-card/50 p-6 flex justify-end">
                <Button type="submit" size="lg" disabled={isSubmitting || !transactionId} className="w-full sm:w-auto px-8">
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...
                    </>
                  ) : (
                    "Submit Verification Proof"
                  )}
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default function SubmitPaymentPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <SubmitPaymentContent />
    </Suspense>
  )
}
