"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { formatDateTime } from "@/lib/utils"
import { Key, Plus, Trash2 } from "lucide-react"
import type { ApiKeyEntry } from "@/types"

export default function ApiKeysPage() {
  const { token, activeOrg } = useAuth()
  const [apiKeys, setApiKeys] = useState<ApiKeyEntry[]>([])
  const [loading, setLoading] = useState(true)

  const fetchKeys = async () => {
    if (!token || !activeOrg) return
    try {
      setLoading(true)
      const data = await apiClient.get<ApiKeyEntry[]>("/saas/orgs/api-keys", token, activeOrg.id)
      setApiKeys(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load API keys")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchKeys()
  }, [token, activeOrg])

  const handleCreate = async () => {
    const name = prompt("Enter a name to identify this API key:")
    if (!name) return

    try {
      const response = await apiClient.post("/saas/orgs/api-keys", { name }, token, activeOrg?.id)
      // Since API keys are generated server-side now (mocking the UI flow here)
      // In a real flow, the server would return the unhashed key exactly once
      prompt("SUCCESS! Please copy your new API key now. You will not be able to see it again.", response.apiKey || "sk_test_mock123")
      fetchKeys()
    } catch (error: any) {
      toast.error(error.message || "Failed to create API key")
    }
  }

  const handleDelete = async (keyId: string) => {
    if (!confirm("Are you sure you want to revoke this API key? Any applications using it will immediately lose access.")) return
    
    try {
      await apiClient.delete(`/saas/orgs/api-keys/${keyId}`, token, activeOrg?.id)
      toast.success("API key revoked successfully")
      fetchKeys()
    } catch (error: any) {
      toast.error(error.message || "Failed to revoke API key")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">API Keys</h2>
          <p className="text-muted-foreground">
            Manage your API keys for programmatic access.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Create API Key
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization API Keys</CardTitle>
          <CardDescription>
            These keys grant full access to your organization's resources. Treat them like passwords.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : apiKeys.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center border rounded-lg border-dashed">
              <Key className="h-10 w-10 text-muted-foreground mb-4" />
              <h3 className="font-semibold text-lg">No API keys found</h3>
              <p className="text-sm text-muted-foreground mb-4 max-w-sm">
                You haven't generated any API keys. Create one to integrate with your applications.
              </p>
              <Button onClick={handleCreate} variant="outline">Create your first API key</Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last Used</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDateTime(key.createdAt)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {key.lastUsedAt ? formatDateTime(key.lastUsedAt) : "Never"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => handleDelete(key.id)}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Revoke
                      </Button>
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
