"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { formatDateTime, maskToken } from "@/lib/utils"

export default function AdminInstancesPage() {
  const { token, user } = useAuth()
  const [instances, setInstances] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchInstances() {
      if (!token || user?.globalRole !== "SUPER_ADMIN") return
      try {
        setLoading(true)
        const data = await apiClient.get<any[]>("/saas/admin/instances", token)
        setInstances(data)
      } catch (error: any) {
        toast.error(error.message || "Failed to load global instances")
      } finally {
        setLoading(false)
      }
    }

    fetchInstances()
  }, [token, user])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-destructive">Global Instances</h2>
          <p className="text-muted-foreground">
            Monitor all WhatsApp connections across all organizations.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Instances</CardTitle>
          <CardDescription>
            {instances.length} WhatsApp instances deployed globally.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Instance Name</TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Number</TableHead>
                  <TableHead>DB State</TableHead>
                  <TableHead>Live Connection</TableHead>
                  <TableHead>Created At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {instances.map((inst) => (
                  <TableRow key={inst.id}>
                    <TableCell className="font-medium">{inst.name}</TableCell>
                    <TableCell>
                      {inst.organization?.name || <span className="text-muted-foreground italic">Orphaned</span>}
                    </TableCell>
                    <TableCell>{inst.number || (inst.ownerJid ? inst.ownerJid.split('@')[0] : "Unpaired")}</TableCell>
                    <TableCell>
                      <Badge variant={inst.connectionStatus === "open" ? "default" : "secondary"}>
                        {inst.connectionStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={inst.liveConnectionState === "open" ? "default" : "outline"} className={inst.liveConnectionState === "open" ? "bg-green-600 hover:bg-green-700" : ""}>
                        {inst.liveConnectionState || "unknown"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(inst.createdAt)}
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
