"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { CheckCircle2, CreditCard, ExternalLink, ShieldAlert, Upload } from "lucide-react"
import type { Plan, Subscription, Payment } from "@/types"

export default function BillingPage() {
  const { token, activeOrg } = useAuth()
  const [plans, setPlans] = useState<Plan[]>([])
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  
  // Payment Submission State
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null)
  const [transactionId, setTransactionId] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const fetchData = async () => {
    if (!token || !activeOrg) return
    try {
      setLoading(true)
      const [plansData, subData, paymentsData] = await Promise.all([
        apiClient.get<Plan[]>("/saas/billing/plans", token, activeOrg.id),
        apiClient.get<Subscription>("/saas/billing/subscription", token, activeOrg.id).catch(() => null),
        apiClient.get<Payment[]>("/saas/payments/history", token, activeOrg.id)
      ])
      setPlans(plansData)
      setSubscription(subData)
      setPayments(paymentsData)
    } catch (error: any) {
      toast.error(error.message || "Failed to load billing data")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [token, activeOrg])

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPlan || !transactionId) return

    setIsSubmitting(true)
    try {
      await apiClient.post("/saas/payments/submit", {
        planId: selectedPlan.id,
        transactionId
      }, token, activeOrg?.id)
      
      toast.success("Payment submitted successfully! An administrator will review it shortly.")
      setIsDialogOpen(false)
      setTransactionId("")
      fetchData()
    } catch (error: any) {
      toast.error(error.message || "Failed to submit payment")
    } finally {
      setIsSubmitting(false)
    }
  }

  const hasPendingPayment = payments.some(p => p.status === "PENDING")

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Billing & Plans</h2>
        <p className="text-muted-foreground">
          Manage your subscription and billing history for {activeOrg?.name}.
        </p>
      </div>

      {hasPendingPayment && (
        <div className="bg-primary/10 border border-primary/20 text-primary p-4 rounded-lg flex items-start gap-4">
          <ShieldAlert className="h-5 w-5 mt-0.5 flex-shrink-0" />
          <div>
            <h4 className="font-semibold">Payment under review</h4>
            <p className="text-sm opacity-90">
              You have a pending payment waiting for administrator verification. Once verified, your subscription will be updated automatically.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-[400px] rounded-xl" />)}
        </div>
      ) : (
        <>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {plans.map((plan) => {
              const isCurrentPlan = subscription?.plan?.id === plan.id;
              
              return (
                <Card key={plan.id} className={`flex flex-col ${isCurrentPlan ? 'border-primary shadow-md' : ''}`}>
                  <CardHeader>
                    <div className="flex justify-between items-center mb-2">
                      <CardTitle className="text-xl">{plan.name}</CardTitle>
                      {isCurrentPlan && <Badge>Current</Badge>}
                    </div>
                    <CardDescription>{plan.description || "The perfect plan for your needs."}</CardDescription>
                    <div className="mt-4 flex items-baseline text-3xl font-bold">
                      ${plan.price}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">/ {plan.billingCycle.toLowerCase()}</span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center">
                        <CheckCircle2 className="mr-2 h-4 w-4 text-primary" />
                        {plan.maxInstances} WhatsApp Instance{plan.maxInstances !== 1 && 's'}
                      </li>
                      <li className="flex items-center">
                        <CheckCircle2 className="mr-2 h-4 w-4 text-primary" />
                        {plan.maxUsers} Team Member{plan.maxUsers !== 1 && 's'}
                      </li>
                      {Object.keys(plan.features || {}).map((feature) => (
                        <li key={feature} className="flex items-center">
                          <CheckCircle2 className="mr-2 h-4 w-4 text-primary" />
                          <span className="capitalize">{feature.replace(/([A-Z])/g, ' $1').trim()}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    <Dialog open={isDialogOpen && selectedPlan?.id === plan.id} onOpenChange={(open) => {
                      setIsDialogOpen(open)
                      if (open) setSelectedPlan(plan)
                    }}>
                      <DialogTrigger asChild>
                        <Button 
                          className="w-full" 
                          variant={isCurrentPlan ? "outline" : "default"}
                          disabled={hasPendingPayment && !isCurrentPlan}
                        >
                          {isCurrentPlan ? "Renew Plan" : "Upgrade to " + plan.name}
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-[425px]">
                        <form onSubmit={submitPayment}>
                          <DialogHeader>
                            <DialogTitle>Submit Payment for {plan.name}</DialogTitle>
                            <DialogDescription>
                              To upgrade to the {plan.name} plan (${plan.price}/{plan.billingCycle.toLowerCase()}), please submit payment to the platform administrator and enter the transaction reference below.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="grid gap-4 py-4">
                            <div className="rounded-md bg-muted p-4 space-y-2 text-sm">
                              <p className="font-semibold text-foreground">Payment Instructions:</p>
                              <p>Please send ${plan.price} via bank transfer, Stripe, or crypto to the admin details provided to you.</p>
                              <p>Once paid, paste the transaction ID/hash below.</p>
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="transactionId">Transaction ID / Reference Number</Label>
                              <Input 
                                id="transactionId" 
                                placeholder="e.g. TXN-987654321" 
                                value={transactionId}
                                onChange={(e) => setTransactionId(e.target.value)}
                                required
                              />
                            </div>
                          </div>
                          <DialogFooter>
                            <Button type="submit" disabled={isSubmitting || !transactionId}>
                              {isSubmitting ? "Submitting..." : "Submit for Verification"}
                            </Button>
                          </DialogFooter>
                        </form>
                      </DialogContent>
                    </Dialog>
                  </CardFooter>
                </Card>
              )
            })}
          </div>

          <div className="mt-8">
            <h3 className="text-xl font-bold mb-4">Payment History</h3>
            <Card>
              <CardContent className="p-0">
                {payments.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    No payment history found.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Plan</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Transaction Ref</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Notes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell className="whitespace-nowrap">
                            {new Date(payment.createdAt).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="font-medium">{payment.plan.name}</TableCell>
                          <TableCell>${payment.amount.toFixed(2)}</TableCell>
                          <TableCell className="font-mono text-xs">{payment.transactionId}</TableCell>
                          <TableCell>
                            <Badge variant={
                              payment.status === "APPROVED" ? "default" :
                              payment.status === "REJECTED" ? "destructive" :
                              payment.status === "INFO_REQUESTED" ? "outline" : "secondary"
                            }>
                              {payment.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                            {payment.adminNotes || "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
