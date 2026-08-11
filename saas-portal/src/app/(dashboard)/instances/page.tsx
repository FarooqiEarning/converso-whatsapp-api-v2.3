"use client"

import { useEffect, useState, useMemo } from "react"
import Link from "next/link"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { toast } from "sonner"
import { useClipboard } from "@/hooks/use-clipboard"
import { PairingDialog } from "@/components/pairing-dialog"
import { formatDateTime, maskToken } from "@/lib/utils"
import { 
  Copy, 
  Plus, 
  RefreshCw, 
  Trash2, 
  Smartphone, 
  QrCode, 
  Search, 
  ExternalLink,
  SlidersHorizontal,
  Info
} from "lucide-react"
import type { Instance } from "@/types"

export default function InstancesPage() {
  const { token, activeOrg } = useAuth()
  const [instances, setInstances] = useState<Instance[]>([])
  const [loading, setLoading] = useState(true)
  const { copy } = useClipboard()
  const [pairingInstance, setPairingInstance] = useState<string | null>(null)

  // Search, Filter & Sort States
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [sortBy, setSortBy] = useState("newest")

  const fetchInstances = async () => {
    if (!token || !activeOrg) return
    try {
      setLoading(true)
      const data = await apiClient.get<Instance[]>("/saas/instances", token, activeOrg.id)
      setInstances(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load instances")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchInstances()
  }, [token, activeOrg])

  const handleDelete = async (instanceName: string) => {
    if (!confirm(`Are you sure you want to delete instance "${instanceName}"? This cannot be undone.`)) return
    
    try {
      await apiClient.delete(`/saas/instances/${instanceName}/delete`, token, activeOrg?.id)
      toast.success("Instance deleted successfully")
      fetchInstances()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete instance")
    }
  }

  const handleCreate = async () => {
    const name = prompt("Enter a unique name for the new instance (letters, numbers, and hyphens only):")
    if (!name) return

    const sanitizedName = name.trim().toLowerCase()
    if (!/^[a-z0-9-]+$/.test(sanitizedName)) {
      toast.error("Name must contain only lowercase letters, numbers, and hyphens.")
      return
    }

    try {
      await apiClient.post("/saas/instances/create", { instanceName: sanitizedName, integration: "WHATSAPP-BAILEYS" }, token, activeOrg?.id)
      toast.success("Instance created successfully")
      fetchInstances()
    } catch (error: any) {
      toast.error(error.message || "Failed to create instance")
    }
  }

  // Filtered & Sorted Instances
  const processedInstances = useMemo(() => {
    let result = [...instances]

    // 1. Search filter
    if (searchTerm) {
      const lower = searchTerm.toLowerCase()
      result = result.filter(
        (inst) => 
          inst.name.toLowerCase().includes(lower) || 
          (inst.number && inst.number.toLowerCase().includes(lower)) ||
          (inst.ownerJid && inst.ownerJid.toLowerCase().includes(lower))
      )
    }

    // 2. Status filter
    if (statusFilter !== "all") {
      if (statusFilter === "suspended") {
        result = result.filter((inst) => inst.isSuspended)
      } else {
        result = result.filter(
          (inst) => !inst.isSuspended && inst.connectionStatus === statusFilter
        )
      }
    }

    // 3. Sorting
    result.sort((a, b) => {
      if (sortBy === "name_asc") {
        return a.name.localeCompare(b.name)
      }
      if (sortBy === "name_desc") {
        return b.name.localeCompare(a.name)
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
      }
      // default: newest
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    })

    return result
  }, [instances, searchTerm, statusFilter, sortBy])

  // Detect insecure origin
  const [isInsecure, setIsInsecure] = useState(false)
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsInsecure(window.location.protocol !== "https:" && window.location.hostname !== "localhost")
    }
  }, [])

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-primary to-emerald-500 bg-clip-text text-transparent">
            WhatsApp Instances
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Deploy, monitor, and scale your WhatsApp communication channels.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchInstances} disabled={loading} className="h-10">
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={handleCreate} size="sm" className="h-10 bg-primary hover:bg-primary/95 text-primary-foreground font-semibold">
            <Plus className="mr-2 h-4 w-4" />
            Create Instance
          </Button>
        </div>
      </div>

      {/* Insecure Origin Alert */}
      {isInsecure && (
        <Alert variant="warning" className="border-amber-500/35 bg-amber-500/10">
          <Info className="h-4 w-4" />
          <AlertTitle className="font-bold">Insecure Connection Context</AlertTitle>
          <AlertDescription className="text-xs">
            You are viewing this panel over an insecure HTTP connection. The secure Clipboard API is disabled by the browser. 
            Converso's fallback mechanism has been enabled to copy items safely.
          </AlertDescription>
        </Alert>
      )}

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 items-center justify-between bg-card p-4 rounded-xl border shadow-sm">
        <div className="relative w-full lg:max-w-md">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search instances by name or number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-10 w-full"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto items-center">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground hidden sm:block" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[160px] h-10">
                <SelectValue placeholder="Status Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="open">Connected</SelectItem>
                <SelectItem value="connecting">Connecting</SelectItem>
                <SelectItem value="close">Disconnected</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger className="w-full sm:w-[160px] h-10">
              <SelectValue placeholder="Sort Order" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest Created</SelectItem>
              <SelectItem value="oldest">Oldest Created</SelectItem>
              <SelectItem value="name_asc">Name (A-Z)</SelectItem>
              <SelectItem value="name_desc">Name (Z-A)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="border shadow-sm">
              <CardHeader className="space-y-2">
                <Skeleton className="h-6 w-1/3" />
                <Skeleton className="h-4 w-1/2" />
              </CardHeader>
              <CardContent className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : processedInstances.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed rounded-xl bg-card">
          <Smartphone className="h-12 w-12 text-muted-foreground mb-4 animate-pulse" />
          <h3 className="font-bold text-xl mb-1 text-card-foreground">No Instances Found</h3>
          <p className="text-sm text-muted-foreground max-w-sm mb-6">
            {searchTerm || statusFilter !== "all" 
              ? "Try adjusting your search query or removing status filters." 
              : "Deploy your first WhatsApp instance to start building workflows."}
          </p>
          {searchTerm || statusFilter !== "all" ? (
            <Button variant="outline" onClick={() => { setSearchTerm(""); setStatusFilter("all"); }}>
              Reset Filters
            </Button>
          ) : (
            <Button onClick={handleCreate} className="bg-primary hover:bg-primary/90 font-semibold">
              Deploy Instance
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {processedInstances.map((instance) => {
            const isSuspended = instance.isSuspended;
            const isOpen = instance.connectionStatus === "open" && !isSuspended;
            const isConnecting = instance.connectionStatus === "connecting" && !isSuspended;
            const isClosed = (instance.connectionStatus === "close" || !instance.connectionStatus) && !isSuspended;

            return (
              <Card 
                key={instance.id} 
                className={`relative group overflow-hidden border shadow-sm transition-all duration-300 hover:shadow-md hover:border-muted-foreground/35 bg-card/60 backdrop-blur-sm ${
                  isSuspended ? "opacity-75 bg-muted/10 border-destructive/20" : ""
                }`}
              >
                {/* Header Section */}
                <div className="p-6 pb-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="space-y-1">
                      <h3 className="font-bold text-lg tracking-tight group-hover:text-primary transition-colors truncate max-w-[180px]" title={instance.name}>
                        {instance.name}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {instance.integration || "Baileys API"}
                      </p>
                    </div>

                    {/* Status Badges */}
                    <div className="flex flex-col items-end gap-1">
                      {isSuspended ? (
                        <Badge variant="destructive" className="font-semibold uppercase tracking-wider text-[10px] px-2 py-0.5">
                          Suspended
                        </Badge>
                      ) : isOpen ? (
                        <Badge className="bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-600 border-emerald-500/20 font-semibold px-2 py-0.5 text-[10px] flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          Connected
                        </Badge>
                      ) : isConnecting ? (
                        <Badge className="bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 border-amber-500/20 font-semibold px-2 py-0.5 text-[10px] flex items-center gap-1.5">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                          </span>
                          Connecting
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="font-semibold px-2 py-0.5 text-[10px] text-muted-foreground border-border bg-muted/40">
                          Disconnected
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Metadata Row */}
                  <div className="grid grid-cols-2 gap-y-2 mt-4 text-xs">
                    <div>
                      <p className="text-muted-foreground">Phone Number</p>
                      <p className="font-semibold mt-0.5 text-card-foreground">
                        {instance.number || (instance.ownerJid ? instance.ownerJid.split('@')[0] : "Unpaired")}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Created Date</p>
                      <p className="font-semibold mt-0.5 text-card-foreground">
                        {formatDateTime(instance.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* API Key Box */}
                <div className="px-6 py-3 border-y bg-muted/30 flex items-center justify-between gap-3 text-xs">
                  <div className="font-mono text-muted-foreground truncate">
                    Token: <span className="text-card-foreground font-semibold">{maskToken(instance.token)}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    onClick={() => copy(instance.token, "API Token")}
                    title="Copy API Token"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Card Action Row */}
                <div className="p-4 flex items-center justify-between gap-2 bg-card/40">
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    className="h-8 w-8 px-0" 
                    onClick={() => handleDelete(instance.name)}
                    title="Delete Instance"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>

                  <div className="flex items-center gap-2">
                    {!isOpen && !isSuspended && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs font-semibold"
                        onClick={() => setPairingInstance(instance.name)}
                      >
                        <QrCode className="mr-1.5 h-3.5 w-3.5" />
                        Pair QR
                      </Button>
                    )}
                    <Link href={`/instances/manage?name=${instance.name}`}>
                      <Button size="sm" className="h-8 text-xs font-semibold bg-primary hover:bg-primary/90">
                        Manage
                        <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {pairingInstance && (
        <PairingDialog
          instanceName={pairingInstance}
          isOpen={!!pairingInstance}
          onOpenChange={(open) => {
            if (!open) setPairingInstance(null)
          }}
          onSuccess={() => {
            fetchInstances()
            setPairingInstance(null)
          }}
        />
      )}
    </div>
  )
}
