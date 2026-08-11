"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { Activity, CreditCard, Database, DollarSign, MessageSquare, Server, Users } from "lucide-react"
import type { AdminStats, ServerHealth } from "@/types"

export default function AdminDashboardPage() {
  const { token, user } = useAuth()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [health, setHealth] = useState<ServerHealth | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchAdminData() {
      if (!token || user?.globalRole !== "SUPER_ADMIN") return

      try {
        setLoading(true)
        const [statsData, healthData] = await Promise.all([
          apiClient.get<AdminStats>("/saas/admin/stats", token),
          apiClient.get<ServerHealth>("/saas/admin/health", token)
        ])
        setStats(statsData)
        setHealth(healthData)
      } catch (error) {
        console.error("Failed to load admin dashboard data:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchAdminData()
    const interval = setInterval(fetchAdminData, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [token, user])

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-64" />
          <Skeleton className="mt-2 h-4 w-96" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      </div>
    )
  }

  if (!stats || !health) return null

  const memoryUsagePercent = ((health.memory.heapUsedMB / health.memory.heapTotalMB) * 100).toFixed(1)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-destructive">Platform Administration</h2>
          <p className="text-muted-foreground">
            Global metrics, server health, and platform overview.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stats.pendingPayments > 0 && (
            <Badge variant="destructive" className="h-9 px-4 text-sm animate-pulse">
              {stats.pendingPayments} Pending Payments
            </Badge>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Revenue & Subscriptions */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${stats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
            <p className="text-xs text-muted-foreground mt-1">
              From approved payments
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Subscriptions</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeSubscriptions}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Active subscriptions out of {stats.totalSubscriptions} total
            </p>
          </CardContent>
        </Card>

        {/* Global Usage */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Organizations</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeOrganizations}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Active organizations out of {stats.totalOrganizations}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalUsers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Registered platform users
            </p>
          </CardContent>
        </Card>

        {/* WhatsApp Server Health */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">WhatsApp Instances</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.connectedInstances}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Currently connected out of {stats.totalInstances} total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Memory Usage</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{health.memory.heapUsedMB} MB</div>
            <div className="mt-2 h-2 w-full bg-secondary rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary" 
                style={{ width: `${Math.min(100, Number(memoryUsagePercent))}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {memoryUsagePercent}% of {health.memory.heapTotalMB} MB allocated
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Server Uptime</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.floor(health.uptime / 3600)}h {Math.floor((health.uptime % 3600) / 60)}m
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Node {health.nodeVersion} on {health.platform}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
