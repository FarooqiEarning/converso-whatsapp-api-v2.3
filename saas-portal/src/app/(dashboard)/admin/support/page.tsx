"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"

export default function AdminSupportPage() {
  const { token, user } = useAuth()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // We haven't created the specific /admin/support endpoint in the backend yet,
    // so this is a placeholder/mockup until it's fully wired.
    setLoading(false)
  }, [token, user])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-destructive">Support Queue</h2>
          <p className="text-muted-foreground">
            Manage global support tickets from all organizations.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Global Support Tickets</CardTitle>
          <CardDescription>
            Feature coming soon. Requires backend `admin/support` API endpoint.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="p-12 text-center text-muted-foreground border rounded-lg bg-muted/50">
            This module is currently under construction.
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
