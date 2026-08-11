"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/utils"
import { FileText } from "lucide-react"
import type { AuditLog } from "@/types"

export default function AuditLogsPage() {
  const { token, activeOrg } = useAuth()
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchLogs() {
      if (!token || !activeOrg) return
      try {
        setLoading(true)
        const data = await apiClient.get<AuditLog[]>("/saas/audit-logs", token, activeOrg.id)
        setLogs(data)
      } catch (error: any) {
        toast.error(error.message || "Failed to load audit logs")
      } finally {
        setLoading(false)
      }
    }

    fetchLogs()
  }, [token, activeOrg])

  const getActionColor = (action: string) => {
    if (action.includes("delete") || action.includes("suspend") || action.includes("reject")) return "destructive"
    if (action.includes("create") || action.includes("submit") || action.includes("approve")) return "default"
    if (action.includes("update") || action.includes("edit")) return "secondary"
    return "outline"
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Audit Logs</h2>
          <p className="text-muted-foreground">
            Security and activity tracking for your organization.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity History</CardTitle>
          <CardDescription>
            A chronologically ordered list of important events in {activeOrg?.name}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center border rounded-lg border-dashed">
              <FileText className="h-10 w-10 text-muted-foreground mb-4" />
              <h3 className="font-semibold text-lg">No audit logs found</h3>
              <p className="text-sm text-muted-foreground">
                Activity will appear here as you and your team perform actions.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date / Time</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>IP Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium">
                      {log.user?.name || "System"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getActionColor(log.action) as any}>
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-md truncate" title={log.details}>
                      {log.details}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {log.ipAddress || "—"}
                    </TableCell>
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
