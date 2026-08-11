"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Activity, CreditCard, MessageSquare, PlusCircle, Users } from "lucide-react"
import Link from "next/link"
import type { Subscription, Instance } from "@/types"

export default function CustomerDashboard() {
  const { token, activeOrg } = useAuth()
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [instances, setInstances] = useState<Instance[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchData() {
      if (!token || !activeOrg) return

      try {
        setLoading(true)
        const [subData, instData] = await Promise.all([
          apiClient.get<Subscription>("/saas/billing/subscription", token, activeOrg.id),
          apiClient.get<Instance[]>("/saas/instances", token, activeOrg.id)
        ])
        setSubscription(subData)
        setInstances(instData)
      } catch (error) {
        console.error("Failed to load dashboard data:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchData()
  }, [token, activeOrg])

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-64" />
          <Skeleton className="mt-2 h-4 w-96" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-[300px] rounded-xl" />
          <Skeleton className="h-[300px] rounded-xl" />
        </div>
      </div>
    )
  }

  const activeInstances = instances.filter(i => i.connectionStatus === "open").length
  const totalInstances = instances.length
  const planName = subscription?.plan?.name || "No Active Plan"
  const instanceLimit = subscription?.customInstanceLimit ?? subscription?.plan?.maxInstances ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground">
            Overview of your WhatsApp automation in {activeOrg?.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/instances">
            <Button>
              <PlusCircle className="mr-2 h-4 w-4" />
              New Instance
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Instances</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalInstances} / {instanceLimit}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {activeInstances} currently connected
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Current Plan</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{planName}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {subscription?.status === "ACTIVE" ? (
                <span className="text-primary font-medium">Active</span>
              ) : (
                <span className="text-destructive font-medium">{subscription?.status}</span>
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Days Remaining</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{subscription?.daysRemaining || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Renews on {subscription ? new Date(subscription.renewalDate).toLocaleDateString() : "N/A"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Team Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">1</div>
            <p className="text-xs text-muted-foreground mt-1">
              Out of {subscription?.plan?.maxUsers || 5} allowed
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Recent Instances</CardTitle>
            <CardDescription>Your recently created WhatsApp connections.</CardDescription>
          </CardHeader>
          <CardContent>
            {instances.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-center">
                <div className="rounded-full bg-muted p-3 mb-4">
                  <MessageSquare className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="font-semibold text-lg">No instances yet</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Create your first WhatsApp instance to start automating.
                </p>
                <Link href="/instances">
                  <Button variant="outline">Create Instance</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {instances.slice(0, 5).map(inst => (
                  <div key={inst.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium">{inst.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {inst.number || (inst.ownerJid ? inst.ownerJid.split('@')[0] : "Unpaired")}
                      </p>
                    </div>
                    <Badge variant={inst.connectionStatus === "open" ? "default" : "secondary"}>
                      {inst.connectionStatus}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Manage your workspace settings.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Link href="/instances">
              <Button variant="outline" className="w-full justify-start h-12">
                <MessageSquare className="mr-4 h-5 w-5 text-muted-foreground" />
                Manage WhatsApp Connections
              </Button>
            </Link>
            <Link href="/api-keys">
              <Button variant="outline" className="w-full justify-start h-12">
                <Activity className="mr-4 h-5 w-5 text-muted-foreground" />
                Manage API Keys
              </Button>
            </Link>
            <Link href="/billing">
              <Button variant="outline" className="w-full justify-start h-12">
                <CreditCard className="mr-4 h-5 w-5 text-muted-foreground" />
                Upgrade Subscription Plan
              </Button>
            </Link>
            <Link href="/team">
              <Button variant="outline" className="w-full justify-start h-12">
                <Users className="mr-4 h-5 w-5 text-muted-foreground" />
                Invite Team Members
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
