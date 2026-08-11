"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/utils"
import { ShieldBan, ShieldCheck } from "lucide-react"

export default function AdminOrganizationsPage() {
  const { token, user } = useAuth()
  const [organizations, setOrganizations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const fetchOrganizations = async () => {
    if (!token || user?.globalRole !== "SUPER_ADMIN") return
    try {
      setLoading(true)
      const data = await apiClient.get<any[]>("/saas/admin/organizations", token)
      setOrganizations(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load organizations")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrganizations()
  }, [token, user])

  const handleToggleStatus = async (orgId: string, currentStatus: string) => {
    const newStatus = currentStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE"
    const actionText = newStatus === "SUSPENDED" ? "suspend" : "reactivate"
    
    if (!confirm(`Are you sure you want to ${actionText} this organization?`)) return
    
    try {
      await apiClient.put(`/saas/admin/organizations/${orgId}/status`, { status: newStatus }, token)
      toast.success(`Organization ${newStatus.toLowerCase()} successfully`)
      fetchOrganizations()
    } catch (error: any) {
      toast.error(error.message || `Failed to ${actionText} organization`)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-destructive">Organizations</h2>
          <p className="text-muted-foreground">
            Manage all tenant organizations on the platform.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Organizations</CardTitle>
          <CardDescription>
            {organizations.length} organizations registered on the platform.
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
                  <TableHead>Organization</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Users / Instances</TableHead>
                  <TableHead>Created At</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {organizations.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="font-medium">{org.name}</TableCell>
                    <TableCell>
                      <Badge variant={org.status === "ACTIVE" ? "default" : "destructive"}>
                        {org.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {org.subscription?.plan?.name ? (
                        <div className="flex flex-col">
                          <span>{org.subscription.plan.name}</span>
                          <span className="text-xs text-muted-foreground">{org.subscription.status}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground italic">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-muted-foreground">
                        {org._count?.memberships || 0} / {org._count?.instances || 0}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDateTime(org.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {org.status === "ACTIVE" ? (
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => handleToggleStatus(org.id, org.status)}
                        >
                          <ShieldBan className="mr-2 h-4 w-4" />
                          Suspend
                        </Button>
                      ) : (
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="text-primary hover:bg-primary/10 hover:text-primary"
                          onClick={() => handleToggleStatus(org.id, org.status)}
                        >
                          <ShieldCheck className="mr-2 h-4 w-4" />
                          Reactivate
                        </Button>
                      )}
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
