"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/utils"
import { Check, Info, X, Eye, FileText, Image as ImageIcon } from "lucide-react"

export default function AdminPaymentsPage() {
  const { token, user } = useAuth()
  const [payments, setPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [currentTab, setCurrentTab] = useState<string>("PENDING")

  // Review Dialog State
  const [selectedPayment, setSelectedPayment] = useState<any | null>(null)
  const [adminNotes, setAdminNotes] = useState("")
  const [reviewStatus, setReviewStatus] = useState<"APPROVED" | "REJECTED" | "INFO_REQUESTED" | null>(null)
  const [isReviewing, setIsReviewing] = useState(false)

  // Image Preview Dialog State
  const [previewImage, setPreviewImage] = useState<string | null>(null)

  const fetchPayments = async (status?: string) => {
    if (!token || user?.globalRole !== "SUPER_ADMIN") return
    try {
      setLoading(true)
      let url = "/saas/admin/payments"
      if (status && status !== "ALL") {
        url += `?status=${status}`
      }
      const data = await apiClient.get<any[]>(url, token)
      setPayments(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load payments")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPayments(currentTab)
  }, [token, user, currentTab])

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPayment || !reviewStatus) return

    setIsReviewing(true)
    try {
      const apiUrl = "https://whatsapp.api.conversoempire.world"
      const response = await fetch(`${apiUrl}/saas/admin/payments/${selectedPayment.id}/review`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          status: reviewStatus,
          adminNotes
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to submit review decision")
      }

      toast.success(`Payment ${reviewStatus.toLowerCase()} successfully`)
      setSelectedPayment(null)
      fetchPayments(currentTab)
    } catch (error: any) {
      toast.error(error.message || "Failed to review payment")
    } finally {
      setIsReviewing(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return <Badge className="bg-emerald-500 hover:bg-emerald-600">APPROVED</Badge>
      case "REJECTED":
        return <Badge variant="destructive">REJECTED</Badge>
      case "INFO_REQUESTED":
        return <Badge variant="outline" className="text-amber-600 border-amber-500/30 bg-amber-50">INFO REQ</Badge>
      case "PENDING":
      default:
        return <Badge variant="secondary">PENDING</Badge>
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-foreground">Payment Verification</h2>
          <p className="text-muted-foreground">
            Audit and approve manual subscription payments, view bank receipts, and manage customer workspace states.
          </p>
        </div>
      </div>

      <Tabs defaultValue="PENDING" onValueChange={(val) => setCurrentTab(val)} className="space-y-4">
        <div className="flex justify-between items-center">
          <TabsList className="bg-muted">
            <TabsTrigger value="PENDING">Pending Review</TabsTrigger>
            <TabsTrigger value="APPROVED">Approved</TabsTrigger>
            <TabsTrigger value="REJECTED">Rejected</TabsTrigger>
            <TabsTrigger value="ALL">All Payments</TabsTrigger>
          </TabsList>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Manual Payments Ledger</CardTitle>
            <CardDescription>
              Displaying all submissions filtered by: <strong className="text-primary">{currentTab.replace("_", " ")}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Organization / Workspace</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Requested Plan / Limits</TableHead>
                      <TableHead>Current Active Sub</TableHead>
                      <TableHead>Transaction Ref</TableHead>
                      <TableHead>Receipt Image</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                          No payment requests found in this status queue.
                        </TableCell>
                      </TableRow>
                    ) : (
                      payments.map((payment) => {
                        const apiUrl = "https://whatsapp.api.conversoempire.world"
                        const imageSrc = payment.screenshotUrl?.startsWith("http")
                          ? payment.screenshotUrl
                          : `${apiUrl}${payment.screenshotUrl}`

                        return (
                          <TableRow key={payment.id} className="hover:bg-muted/10 transition-colors">
                            <TableCell className="font-semibold text-foreground">{payment.organization.name}</TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-medium">{payment.user.name}</span>
                                <span className="text-xs text-muted-foreground">{payment.user.email}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-semibold text-primary">{payment.plan.name}</span>
                                <span className="text-xs font-semibold text-emerald-600">${payment.amount.toFixed(2)}</span>
                                <span className="text-[10px] text-muted-foreground mt-0.5">
                                  Limit: {payment.plan.maxInstances} Instance{payment.plan.maxInstances !== 1 && 's'}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              {payment.organization.subscription ? (
                                <div className="flex flex-col gap-1">
                                  <Badge variant="outline" className="w-fit text-[10px] uppercase font-bold">
                                    {payment.organization.subscription.status}
                                  </Badge>
                                  <span className="text-[10px] text-muted-foreground">
                                    Plan: {payment.organization.subscription.plan?.name || "None"}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground italic">No Subscription</span>
                              )}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-semibold text-foreground">{payment.transactionId}</TableCell>
                            <TableCell>
                              {payment.screenshotUrl ? (
                                <div
                                  className="relative group h-10 w-10 border rounded overflow-hidden cursor-pointer hover:border-primary transition-all shadow-sm"
                                  onClick={() => setPreviewImage(imageSrc)}
                                >
                                  <img
                                    src={imageSrc}
                                    alt="Receipt"
                                    className="h-full w-full object-cover group-hover:scale-110 transition-transform"
                                  />
                                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Eye className="h-4 w-4 text-white" />
                                  </div>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground italic flex items-center gap-1">
                                  <ImageIcon className="h-3.5 w-3.5 text-muted-foreground/60" /> None
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="max-w-[150px] truncate text-xs text-muted-foreground">
                              {payment.userNotes ? (
                                <span title={payment.userNotes}>{payment.userNotes}</span>
                              ) : (
                                <span className="italic opacity-50">—</span>
                              )}
                            </TableCell>
                            <TableCell>{getStatusBadge(payment.status)}</TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatDateTime(payment.createdAt)}
                            </TableCell>
                            <TableCell className="text-right">
                              {payment.status === "PENDING" || payment.status === "INFO_REQUESTED" ? (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setSelectedPayment(payment)
                                    setAdminNotes(payment.adminNotes || "")
                                    setReviewStatus("APPROVED")
                                  }}
                                >
                                  Review
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground italic">
                                  Reviewed by {payment.reviewedBy?.name}
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </Tabs>

      {/* Review Dialog */}
      <Dialog open={!!selectedPayment} onOpenChange={(open) => !open && setSelectedPayment(null)}>
        {selectedPayment && (
          <DialogContent className="sm:max-w-[500px]">
            <form onSubmit={submitReview}>
              <DialogHeader>
                <DialogTitle className="text-xl font-bold">Review Manual Payment</DialogTitle>
                <DialogDescription>
                  Verify reference and notes for workspace: <strong>{selectedPayment.organization.name}</strong>
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-4 text-sm">
                <div className="bg-muted p-4 rounded-lg space-y-2 text-foreground border">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Transaction ID:</span>
                    <span className="font-mono font-bold">{selectedPayment.transactionId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Amount Paid:</span>
                    <span className="font-bold text-emerald-600">${selectedPayment.amount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Plan Requested:</span>
                    <span className="font-bold text-primary">{selectedPayment.plan.name}</span>
                  </div>
                  {selectedPayment.userNotes && (
                    <div className="mt-2 pt-2 border-t text-xs">
                      <span className="text-muted-foreground block uppercase font-medium tracking-wider mb-1">Customer Note:</span>
                      <p className="bg-white p-2 rounded border italic text-muted-foreground leading-normal">{selectedPayment.userNotes}</p>
                    </div>
                  )}
                  {selectedPayment.screenshotUrl && (
                    <div className="mt-2 pt-2 border-t text-xs flex justify-between items-center">
                      <span className="text-muted-foreground">Screenshot Receipt:</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-primary font-semibold"
                        onClick={() => {
                          const apiUrl = "https://whatsapp.api.conversoempire.world"
                          const imageSrc = selectedPayment.screenshotUrl?.startsWith("http")
                            ? selectedPayment.screenshotUrl
                            : `${apiUrl}${selectedPayment.screenshotUrl}`
                          setPreviewImage(imageSrc)
                        }}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" /> View Receipt
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="font-semibold text-foreground">Review Decision</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={reviewStatus === "APPROVED" ? "default" : "outline"}
                      onClick={() => setReviewStatus("APPROVED")}
                      className={reviewStatus === "APPROVED" ? "bg-emerald-600 hover:bg-emerald-700 flex-1 h-10" : "flex-1 h-10"}
                    >
                      <Check className="mr-2 h-4 w-4" /> Approve
                    </Button>
                    <Button
                      type="button"
                      variant={reviewStatus === "INFO_REQUESTED" ? "default" : "outline"}
                      onClick={() => setReviewStatus("INFO_REQUESTED")}
                      className={reviewStatus === "INFO_REQUESTED" ? "bg-amber-500 hover:bg-amber-600 text-white flex-1 h-10" : "flex-1 h-10"}
                    >
                      <Info className="mr-2 h-4 w-4" /> Request Info
                    </Button>
                    <Button
                      type="button"
                      variant={reviewStatus === "REJECTED" ? "destructive" : "outline"}
                      onClick={() => setReviewStatus("REJECTED")}
                      className="flex-1 h-10"
                    >
                      <X className="mr-2 h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="adminNotes" className="font-semibold text-foreground">Auditor Feedback / Notes (Visible to Customer)</Label>
                  <Input
                    id="adminNotes"
                    placeholder="E.g., Approved. Plan limits applied."
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    required={reviewStatus === "REJECTED" || reviewStatus === "INFO_REQUESTED"}
                  />
                  <p className="text-[10px] text-muted-foreground">Required if rejecting or requesting information.</p>
                </div>
              </div>

              <DialogFooter className="bg-muted/10 p-4 border-t rounded-b-lg flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setSelectedPayment(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!reviewStatus || isReviewing}>
                  {isReviewing ? "Submitting..." : "Submit Verification"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Image Preview Modal */}
      <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="sm:max-w-[700px] p-1 overflow-hidden bg-zinc-950 border-zinc-800">
          <DialogHeader className="p-4 bg-zinc-900 border-b border-zinc-800 flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-zinc-100 font-bold">Transaction Receipt Preview</DialogTitle>
              <DialogDescription className="text-zinc-400">Inspecting submitted verification screenshot.</DialogDescription>
            </div>
          </DialogHeader>
          <div className="flex items-center justify-center p-2 max-h-[75vh] overflow-y-auto bg-zinc-950">
            {previewImage && (
              <img
                src={previewImage}
                alt="Payment Receipt Screenshot"
                className="max-w-full max-h-[70vh] object-contain rounded-md shadow-2xl"
              />
            )}
          </div>
          <DialogFooter className="p-4 bg-zinc-900 border-t border-zinc-800 flex justify-end">
            <Button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            >
              Close Preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
