"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/utils"
import { LifeBuoy, Plus } from "lucide-react"
import type { SupportTicket } from "@/types"

export default function SupportPage() {
  const { token, activeOrg } = useAuth()
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [loading, setLoading] = useState(true)

  const fetchTickets = async () => {
    if (!token || !activeOrg) return
    try {
      setLoading(true)
      const data = await apiClient.get<SupportTicket[]>("/saas/support", token, activeOrg.id)
      setTickets(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load support tickets")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTickets()
  }, [token, activeOrg])

  const handleCreate = async () => {
    const subject = prompt("Ticket Subject:")
    if (!subject) return
    const message = prompt("Please describe your issue:")
    if (!message) return

    try {
      await apiClient.post("/saas/support", { subject, message }, token, activeOrg?.id)
      toast.success("Support ticket created")
      fetchTickets()
    } catch (error: any) {
      toast.error(error.message || "Failed to create ticket")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Support</h2>
          <p className="text-muted-foreground">
            Get help and contact the platform support team.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleCreate}>
            <Plus className="mr-2 h-4 w-4" />
            New Ticket
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Your Tickets</CardTitle>
          <CardDescription>
            Recent support requests and their current status.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center border rounded-lg border-dashed">
              <LifeBuoy className="h-10 w-10 text-muted-foreground mb-4" />
              <h3 className="font-semibold text-lg">No support tickets</h3>
              <p className="text-sm text-muted-foreground mb-4 max-w-sm">
                You haven't opened any support tickets yet. Need help? Open one now.
              </p>
              <Button onClick={handleCreate} variant="outline">Create a Ticket</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Last Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.map((ticket) => (
                  <TableRow key={ticket.id} className="cursor-pointer hover:bg-muted/50" onClick={() => toast.info(`Viewing ticket ${ticket.id} (Feature coming soon)`)}>
                    <TableCell className="font-medium">{ticket.subject}</TableCell>
                    <TableCell>
                      <Badge variant={ticket.status === "OPEN" ? "default" : ticket.status === "IN_PROGRESS" ? "secondary" : "outline"}>
                        {ticket.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={ticket.priority === "HIGH" ? "destructive" : "outline"} className={ticket.priority === "HIGH" ? "" : "text-foreground"}>
                        {ticket.priority}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(ticket.updatedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
