"use client"

import { useEffect, useState, useMemo, Suspense } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/app/context/auth-context"
import { apiClient } from "@/lib/api-client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { toast } from "sonner"
import { useClipboard } from "@/hooks/use-clipboard"
import { formatDateTime, maskToken } from "@/lib/utils"
import { PairingDialog } from "@/components/pairing-dialog"
import {
  ArrowLeft,
  Smartphone,
  QrCode,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Power,
  Webhook,
  Code,
  FileText,
  LineChart,
  Settings,
  ShieldCheck,
  CheckCircle,
  RotateCw,
  Info
} from "lucide-react"
import type { Instance, AuditLog } from "@/types"

function InstanceDetailsContent() {
  const searchParams = useSearchParams()
  const instanceName = searchParams.get("name") || ""

  const { token, activeOrg } = useAuth()
  const router = useRouter()
  const { copy } = useClipboard()

  // Navigation state
  const [activeTab, setActiveTab] = useState("overview")

  // Instance data states
  const [instance, setInstance] = useState<Instance | null>(null)
  const [extendedInfo, setExtendedInfo] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [pairingInstance, setPairingInstance] = useState<string | null>(null)
  const [connStateLoading, setConnStateLoading] = useState(false)

  // Settings tab states
  const [settings, setSettings] = useState<any>({
    rejectCall: false,
    msgCall: "",
    groupsIgnore: false,
    alwaysOnline: false,
    readMessages: false,
    readStatus: false,
    syncFullHistory: false,
    wavoipToken: "",
  })
  const [savingSettings, setSavingSettings] = useState(false)

  // Webhooks tab states
  const [webhook, setWebhook] = useState<any>({
    enabled: false,
    url: "",
    headers: {},
    byEvents: false,
    base64: false,
    events: [],
  })
  const [customHeaderKey, setCustomHeaderKey] = useState("")
  const [customHeaderVal, setCustomHeaderVal] = useState("")
  const [savingWebhook, setSavingWebhook] = useState(false)

  // API secrets states
  const [revealApiKey, setRevealApiKey] = useState(false)
  const [apiExampleLang, setApiExampleLang] = useState("curl")

  // Logs & Analytics states
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  // Fetch standard saas instance & extend details via fetchInstances
  const loadInstanceData = async (showFullLoading = false) => {
    if (!token || !activeOrg || !instanceName) return
    try {
      if (showFullLoading) setLoading(true)
      // 1. Fetch organization instances
      const list = await apiClient.get<Instance[]>("/saas/instances", token, activeOrg.id)
      const found = list.find((i) => i.name === instanceName)
      if (!found) {
        toast.error("Instance not found")
        router.push("/instances")
        return
      }
      setInstance(found)

      // 2. Query dynamic connection detail info & counts
      try {
        const fullInfo = await apiClient.instanceRequest<any>(
          "GET",
          `/instance/fetchInstances?instanceName=${instanceName}`,
          found.token
        )
        if (fullInfo && fullInfo.length > 0) {
          setExtendedInfo(fullInfo[0])
        }
      } catch (err) {
        console.warn("Unable to fetch extended info. Session might not be initialized.", err)
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to load instance data")
    } finally {
      if (showFullLoading) setLoading(false)
    }
  };

  useEffect(() => {
    loadInstanceData(true)
  }, [token, activeOrg, instanceName])

  // Auto-open pairing dialog if in connecting state
  useEffect(() => {
    if (instance && instance.connectionStatus === "connecting" && !pairingInstance) {
      setPairingInstance(instance.name)
    }
  }, [instance?.connectionStatus, pairingInstance])

  // Poll connection status if connecting
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (instance && instance.connectionStatus === "connecting") {
      interval = setInterval(async () => {
        try {
          const res = await apiClient.get<any>(
            `/saas/instances/${instanceName}/connectionState`,
            token,
            activeOrg?.id
          )
          const state = res?.instance?.state || res?.instance?.status
          if (state === "open") {
            toast.success("WhatsApp connected successfully!")
            setPairingInstance(null)
            loadInstanceData()
          }
        } catch { }
      }, 5000)
    }
    return () => clearInterval(interval)
  }, [instance])

  // Load sub-tab resources
  useEffect(() => {
    if (!instance?.token) return

    if (activeTab === "settings") {
      fetchSettingsData()
    } else if (activeTab === "webhooks") {
      fetchWebhookData()
    } else if (activeTab === "logs" || activeTab === "analytics") {
      fetchLogsData()
    }
  }, [activeTab, instance?.token])

  // Settings Queries
  const fetchSettingsData = async () => {
    if (!instance?.token) return
    try {
      const res = await apiClient.instanceRequest<any>("GET", `/settings/find/${instanceName}`, instance.token)
      if (res) {
        setSettings({
          rejectCall: res.rejectCall ?? false,
          msgCall: res.msgCall ?? "",
          groupsIgnore: res.groupsIgnore ?? false,
          alwaysOnline: res.alwaysOnline ?? false,
          readMessages: res.readMessages ?? false,
          readStatus: res.readStatus ?? false,
          syncFullHistory: res.syncFullHistory ?? false,
          wavoipToken: res.wavoipToken ?? "",
        })
      }
    } catch {
      // Create empty settings record representation if not found
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!instance?.token) return
    try {
      setSavingSettings(true)
      await apiClient.instanceRequest("POST", `/settings/set/${instanceName}`, instance.token, settings)
      toast.success("Settings updated successfully")
      loadInstanceData()
    } catch (error: any) {
      toast.error(error.message || "Failed to save settings")
    } finally {
      setSavingSettings(false)
    }
  }

  // Webhooks Queries
  const fetchWebhookData = async () => {
    if (!instance?.token) return
    try {
      const res = await apiClient.instanceRequest<any>("GET", `/webhook/find/${instanceName}`, instance.token)
      if (res) {
        setWebhook({
          enabled: res.enabled ?? false,
          url: res.url ?? "",
          headers: res.headers ?? {},
          byEvents: res.webhookByEvents ?? false,
          base64: res.webhookBase64 ?? false,
          events: res.events ?? [],
        })
      }
    } catch {
      // Empty webhook
    }
  }

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!instance?.token) return
    try {
      setSavingWebhook(true)
      const payload = {
        webhook: {
          enabled: webhook.enabled,
          url: webhook.url,
          headers: webhook.headers,
          byEvents: webhook.byEvents,
          base64: webhook.base64,
          events: webhook.events,
        }
      }
      await apiClient.instanceRequest("POST", `/webhook/set/${instanceName}`, instance.token, payload)
      toast.success("Webhook saved successfully")
    } catch (error: any) {
      toast.error(error.message || "Failed to save webhook configuration")
    } finally {
      setSavingWebhook(false)
    }
  }

  // Logs Queries (filtered audit logs)
  const fetchLogsData = async () => {
    if (!token || !activeOrg) return
    try {
      setLogsLoading(true)
      const audit = await apiClient.get<AuditLog[]>("/saas/audit-logs", token, activeOrg.id)
      const filtered = audit.filter(
        (log) =>
          log.details.toLowerCase().includes(instanceName.toLowerCase()) ||
          log.action.toLowerCase().includes("instance")
      )
      setLogs(filtered)
    } catch {
      // Ignore logs loading failure
    } finally {
      setLogsLoading(false)
    }
  }

  const handleRestart = async () => {
    if (!token || !activeOrg) return
    try {
      setConnStateLoading(true)
      await apiClient.post(`/saas/instances/${instanceName}/restart`, {}, token, activeOrg.id)
      toast.success("Instance restart request sent")
      setTimeout(() => {
        loadInstanceData()
        setConnStateLoading(false)
      }, 3000)
    } catch (error: any) {
      toast.error(error.message || "Failed to restart instance")
      setConnStateLoading(false)
    }
  }

  const handleLogout = async () => {
    if (!confirm("Are you sure you want to disconnect this WhatsApp pairing? This logs out the device session.")) return
    if (!token || !activeOrg) return
    try {
      setConnStateLoading(true)
      await apiClient.delete(`/saas/instances/${instanceName}/logout`, token, activeOrg.id)
      toast.success("Device disconnected successfully")
      setPairingInstance(null)
      setTimeout(() => {
        loadInstanceData()
        setConnStateLoading(false)
      }, 3000)
    } catch (error: any) {
      toast.error(error.message || "Failed to log out device")
      setConnStateLoading(false)
    }
  }

  // Webhook custom headers add / remove
  const addCustomHeader = () => {
    if (!customHeaderKey || !customHeaderVal) return
    setWebhook({
      ...webhook,
      headers: {
        ...webhook.headers,
        [customHeaderKey.trim()]: customHeaderVal.trim(),
      }
    })
    setCustomHeaderKey("")
    setCustomHeaderVal("")
  }

  const removeCustomHeader = (key: string) => {
    const nextHeaders = { ...webhook.headers }
    delete nextHeaders[key]
    setWebhook({ ...webhook, headers: nextHeaders })
  }

  // Instance deletion
  const handleDeleteInstance = async () => {
    if (!confirm(`CRITICAL: Are you absolutely sure you want to permanently delete instance "${instanceName}"? All data will be lost!`)) return
    if (!token || !activeOrg) return
    try {
      await apiClient.delete(`/saas/instances/${instanceName}/delete`, token, activeOrg.id)
      toast.success("Instance deleted successfully")
      router.push("/instances")
    } catch (error: any) {
      toast.error(error.message || "Failed to delete instance")
    }
  }

  // API SDK Example generation
  const apiBaseUrl = "http://server-m.plumix.agency:8990"
  const sdkExampleContent = useMemo(() => {
    const key = instance?.token || "sk_instance_token_placeholder"
    if (apiExampleLang === "curl") {
      return `curl -X POST "${apiBaseUrl}/message/sendText" \\
  -H "Content-Type: application/json" \\
  -H "apikey: ${key}" \\
  -d '{
    "number": "5511999999999",
    "text": "Hello from Converso WhatsApp API!"
  }'`
    }
    return `// Send WhatsApp text message via Node.js
const axios = require('axios');

async function sendWhatsAppMessage() {
  try {
    const response = await axios.post('${apiBaseUrl}/message/sendText', {
      number: '5511999999999',
      text: 'Hello from Converso WhatsApp API!'
    }, {
      headers: {
        'Content-Type': 'application/json',
        'apikey': '${key}'
      }
    });

    console.log('Message Sent:', response.data);
  } catch (error) {
    console.error('Error sending message:', error.response?.data || error.message);
  }
}

sendWhatsAppMessage();`
  }, [apiExampleLang, instance?.token, apiBaseUrl])

  // Analytics helper metrics mapping
  const metricsData = useMemo(() => {
    return {
      messages: extendedInfo?._count?.Message || 0,
      chats: extendedInfo?._count?.Chat || 0,
      contacts: extendedInfo?._count?.Contact || 0,
      webhooksCount: logs.filter((l) => l.action.includes("webhook")).length || 0,
      apiRequests: logs.filter((l) => l.action.includes("api") || l.action.includes("control")).length || 0,
    }
  }, [extendedInfo, logs])

  // All supported webhook events list
  const webhookEventsList = [
    "APPLICATION_STARTUP",
    "QRCODE_UPDATED",
    "MESSAGES_SET",
    "MESSAGES_UPSERT",
    "MESSAGES_EDITED",
    "MESSAGES_UPDATE",
    "MESSAGES_DELETE",
    "SEND_MESSAGE",
    "SEND_MESSAGE_UPDATE",
    "CONTACTS_SET",
    "CONTACTS_UPSERT",
    "CONTACTS_UPDATE",
    "PRESENCE_UPDATE",
    "CHATS_SET",
    "CHATS_UPSERT",
    "CHATS_UPDATE",
    "CHATS_DELETE",
    "GROUPS_UPSERT",
    "GROUP_UPDATE",
    "GROUP_PARTICIPANTS_UPDATE",
    "CONNECTION_UPDATE",
    "LABELS_EDIT",
    "LABELS_ASSOCIATION",
    "CALL",
    "TYPEBOT_START",
    "TYPEBOT_CHANGE_STATUS",
    "REMOVE_INSTANCE"
  ]

  const handleToggleEvent = (eventName: string) => {
    const activeEvents = [...webhook.events]
    const idx = activeEvents.indexOf(eventName)
    if (idx === -1) {
      activeEvents.push(eventName)
    } else {
      activeEvents.splice(idx, 1)
    }
    setWebhook({ ...webhook, events: activeEvents })
  };

  const handleToggleAllEvents = () => {
    if (webhook.events.length === webhookEventsList.length) {
      setWebhook({ ...webhook, events: [] })
    } else {
      setWebhook({ ...webhook, events: [...webhookEventsList] })
    }
  }

  // Detect insecure origin
  const [isInsecure, setIsInsecure] = useState(false)
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsInsecure(window.location.protocol !== "https:" && window.location.hostname !== "localhost")
    }
  }, [])

  if (loading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <div className="space-y-4 text-center">
          <RefreshCw className="h-10 w-10 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground text-sm font-medium">Loading instance workspace...</p>
        </div>
      </div>
    )
  }

  if (!instance) return null

  const isSuspended = instance.isSuspended
  const isOpen = instance.connectionStatus === "open" && !isSuspended
  const isConnecting = instance.connectionStatus === "connecting" && !isSuspended

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header Row with Back Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div className="flex items-center gap-4">
          <Link href="/instances">
            <Button variant="outline" size="icon" className="h-9 w-9 rounded-lg">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-foreground">{instance.name}</h2>
              {isSuspended ? (
                <Badge variant="destructive">Suspended</Badge>
              ) : isOpen ? (
                <Badge className="bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-600 border-emerald-500/20 font-semibold flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </span>
                  Connected
                </Badge>
              ) : isConnecting ? (
                <Badge className="bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 border-amber-500/20 font-semibold flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                  </span>
                  Connecting
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-muted-foreground bg-muted/40">Disconnected</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 font-mono">
              ID: {instance.id} | Integration: {instance.integration}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => loadInstanceData(true)} className="h-9">
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Sync State
          </Button>
          {!isSuspended && (
            <Button
              variant={isOpen ? "destructive" : "default"}
              size="sm"
              onClick={isOpen ? handleLogout : () => setPairingInstance(instance.name)}
              disabled={connStateLoading}
              className="h-9"
            >
              <Power className="h-3.5 w-3.5 mr-1.5" />
              {isOpen ? "Disconnect" : "Connect"}
            </Button>
          )}
        </div>
      </div>

      {/* Main Workspace: Side Navigation Panel layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Navigation Sidebar */}
        <div className="lg:col-span-1 bg-card rounded-xl border p-2 shadow-sm space-y-1">
          <div className="px-3 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
            Instance Control
          </div>
          {[
            { id: "overview", label: "Overview", icon: Smartphone },
            { id: "whatsapp", label: "WhatsApp pairing", icon: QrCode },
            { id: "api", label: "API Configuration", icon: Code },
            { id: "webhooks", label: "Webhook Rules", icon: Webhook },
            { id: "logs", label: "Audit & Event Logs", icon: FileText },
            { id: "analytics", label: "Real Analytics", icon: LineChart },
            { id: "settings", label: "Instance Settings", icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors text-left ${activeTab === item.id
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </div>

        {/* Workspace Display Area */}
        <div className="lg:col-span-3 space-y-6">

          {/* Tab 1: Overview */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Basic status blocks */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wider">
                      Paired Number
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <h4 className="text-xl font-bold tracking-tight text-foreground">
                      {instance.number || (instance.ownerJid ? instance.ownerJid.split('@')[0] : "Not Paired")}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {extendedInfo?.profileName ? `Name: ${extendedInfo.profileName}` : "No profile name synchronized"}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wider">
                      Database Counts
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <h4 className="text-xl font-bold tracking-tight text-foreground">
                      {metricsData.messages} Messages
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Chats: {metricsData.chats} | Contacts: {metricsData.contacts}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wider">
                      Health Checks
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <Badge variant={isOpen ? "default" : "secondary"} className="h-6">
                      {isOpen ? "ONLINE" : "OFFLINE"}
                    </Badge>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      Uptime: {extendedInfo?.updatedAt ? `Synced ${formatDateTime(extendedInfo.updatedAt)}` : "Inactive"}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* General Overview Info Card */}
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Instance Workspace Summary</CardTitle>
                  <CardDescription>Key metadata settings loaded for {instance.name}.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">Profile Name</p>
                      <p className="font-semibold text-foreground mt-0.5">{extendedInfo?.profileName || "—"}</p>
                    </div>
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">Paired JID</p>
                      <p className="font-semibold text-foreground mt-0.5">{extendedInfo?.ownerJid || "—"}</p>
                    </div>
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">Integration Driver</p>
                      <p className="font-semibold text-foreground mt-0.5">{instance.integration}</p>
                    </div>
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">Creation Date</p>
                      <p className="font-semibold text-foreground mt-0.5">{formatDateTime(instance.createdAt)}</p>
                    </div>
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">API Token Status</p>
                      <p className="font-semibold text-foreground mt-0.5 flex items-center gap-2">
                        <span>{maskToken(instance.token)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5"
                          onClick={() => copy(instance.token, "API Token")}
                          title="Copy API Token"
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </p>
                    </div>
                    <div className="border-b pb-2">
                      <p className="text-muted-foreground font-medium">Suspended</p>
                      <p className={`font-semibold mt-0.5 ${instance.isSuspended ? "text-destructive" : "text-emerald-500"}`}>
                        {instance.isSuspended ? "Yes" : "No"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Tab 2: WhatsApp Connection pairing */}
          {activeTab === "whatsapp" && (
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>WhatsApp Pairing Console</CardTitle>
                <CardDescription>
                  Pair your mobile device using QR code connection to establish API control.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">

                {/* Visual pair statuses */}
                {isOpen ? (
                  <div className="flex flex-col items-center justify-center p-8 border rounded-lg bg-emerald-500/5 border-emerald-500/20 text-center">
                    <CheckCircle className="h-12 w-12 text-emerald-500 mb-3" />
                    <h3 className="font-bold text-lg text-emerald-600">WhatsApp paired and operational</h3>
                    <p className="text-sm text-muted-foreground mt-1 max-w-md">
                      Your number <span className="font-bold text-foreground">{instance.number || (instance.ownerJid ? instance.ownerJid.split('@')[0] : "")}</span> is successfully linked with Baileys.
                      You can send and monitor messages programmatically.
                    </p>
                    <div className="flex gap-2 mt-6">
                      <Button variant="outline" size="sm" onClick={handleRestart} disabled={connStateLoading}>
                        <RotateCw className="h-3.5 w-3.5 mr-1.5" /> Restart Pairing Session
                      </Button>
                      <Button variant="destructive" size="sm" onClick={handleLogout} disabled={connStateLoading}>
                        <Power className="h-3.5 w-3.5 mr-1.5" /> Logout Device Safely
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 border border-dashed rounded-lg text-center">
                    <Smartphone className="h-12 w-12 text-muted-foreground mb-3" />
                    <h3 className="font-bold text-lg">Disconnected / Not Paired</h3>
                    <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                      No active pairing session is established for this instance. Connect WhatsApp to start using APIs.
                    </p>
                    <div className="mt-6">
                      <Button onClick={() => setPairingInstance(instance.name)} disabled={connStateLoading} className="bg-primary hover:bg-primary/95 font-semibold">
                        Pair WhatsApp Instance
                      </Button>
                    </div>
                  </div>
                )}

                {/* Device Meta Info */}
                {extendedInfo && (
                  <div className="pt-4 border-t space-y-2 text-sm">
                    <h4 className="font-semibold text-foreground">Device Connection Details</h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-muted-foreground">Profile Pushname: </span>
                        <span className="font-semibold">{extendedInfo.profileName || "Unknown"}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Uptime Created: </span>
                        <span className="font-semibold">{formatDateTime(extendedInfo.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tab 3: API Key & Config */}
          {activeTab === "api" && (
            <div className="space-y-6">
              {/* Key Reveal Card */}
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Programmatic Credentials</CardTitle>
                  <CardDescription>
                    Authenticate external integrations using this specific instance API key.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Warning Box */}
                  <Alert variant="warning" className="border-amber-500/20 bg-amber-500/5">
                    <ShieldCheck className="h-4 w-4" />
                    <AlertTitle>Keep this key secret</AlertTitle>
                    <AlertDescription className="text-xs">
                      This key grants direct access to write, read, and delete resources of this WhatsApp instance. Do not share it in client-side code.
                    </AlertDescription>
                  </Alert>

                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Instance Token</label>
                    <div className="flex items-center gap-2">
                      <Input
                        type={revealApiKey ? "text" : "password"}
                        value={instance.token}
                        readOnly
                        className="font-mono text-sm bg-muted/30"
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setRevealApiKey(!revealApiKey)}
                        title={revealApiKey ? "Hide Key" : "Reveal Key"}
                      >
                        {revealApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => copy(instance.token, "Instance Token")}
                        title="Copy Key"
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t text-sm">
                    <div>
                      <p className="text-muted-foreground font-semibold">Base API URL</p>
                      <p className="font-mono text-xs text-foreground mt-1 bg-muted/40 p-2 rounded border truncate">
                        {apiBaseUrl}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground font-semibold">Authorization Header</p>
                      <p className="font-mono text-xs text-foreground mt-1 bg-muted/40 p-2 rounded border">
                        apikey: &lt;your_token&gt;
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* SDK Examples Code Blocks */}
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>SDK Implementation Snippet</CardTitle>
                  <CardDescription>
                    Quick-start code parameters to verify outgoing messages programmatically.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2 border-b pb-2">
                    <button
                      onClick={() => setApiExampleLang("curl")}
                      className={`px-3 py-1.5 text-xs font-semibold rounded ${apiExampleLang === "curl" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                        }`}
                    >
                      cURL Request
                    </button>
                    <button
                      onClick={() => setApiExampleLang("nodejs")}
                      className={`px-3 py-1.5 text-xs font-semibold rounded ${apiExampleLang === "nodejs" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                        }`}
                    >
                      Node.js (Axios)
                    </button>
                  </div>

                  <div className="relative">
                    <pre className="p-4 bg-muted text-muted-foreground rounded-lg border font-mono text-xs overflow-x-auto whitespace-pre leading-relaxed">
                      {sdkExampleContent}
                    </pre>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-2 top-2 h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => copy(sdkExampleContent, "Code snippet")}
                      title="Copy code snippet"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Tab 4: Webhook Configuration */}
          {activeTab === "webhooks" && (
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Webhook Delivery Manager</CardTitle>
                <CardDescription>
                  Configure a secure target URL to receive raw WhatsApp event notifications in real-time.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveWebhook} className="space-y-6">

                  {/* Webhook enable toggle */}
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="webhook_enabled"
                      checked={webhook.enabled}
                      onChange={(e) => setWebhook({ ...webhook, enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <label htmlFor="webhook_enabled" className="text-sm font-semibold select-none cursor-pointer">
                      Enable Webhook Notifications
                    </label>
                  </div>

                  {/* Target URL */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Target Destination URL
                    </label>
                    <Input
                      type="url"
                      placeholder="e.g. https://api.mycompany.com/whatsapp-webhook"
                      value={webhook.url}
                      onChange={(e) => setWebhook({ ...webhook, url: e.target.value })}
                      required={webhook.enabled}
                      disabled={!webhook.enabled}
                      className="h-10"
                    />
                  </div>

                  {/* Options base64 & byEvents */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex items-start gap-3 p-3 border rounded-lg bg-muted/20">
                      <input
                        type="checkbox"
                        id="webhook_by_events"
                        checked={webhook.byEvents}
                        onChange={(e) => setWebhook({ ...webhook, byEvents: e.target.checked })}
                        disabled={!webhook.enabled}
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <div>
                        <label htmlFor="webhook_by_events" className="text-sm font-semibold select-none cursor-pointer">
                          Filter Webhook by Events
                        </label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Only execute requests for explicitly ticked events instead of transmitting every WhatsApp change.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 border rounded-lg bg-muted/20">
                      <input
                        type="checkbox"
                        id="webhook_base64"
                        checked={webhook.base64}
                        onChange={(e) => setWebhook({ ...webhook, base64: e.target.checked })}
                        disabled={!webhook.enabled}
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <div>
                        <label htmlFor="webhook_base64" className="text-sm font-semibold select-none cursor-pointer">
                          Base64 Media Encoding
                        </label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Include complete files payload as Base64 strings in Webhook notifications rather than file URLs.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Webhook custom headers */}
                  <div className="space-y-4 pt-4 border-t">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Custom Delivery Headers</h4>
                      <p className="text-xs text-muted-foreground">Add custom headers (e.g. Authorization or tokens) for secure handshake.</p>
                    </div>

                    {/* Table of active headers */}
                    {Object.keys(webhook.headers || {}).length > 0 && (
                      <div className="border rounded-lg overflow-hidden text-xs">
                        <table className="w-full text-left">
                          <thead className="bg-muted text-muted-foreground font-semibold">
                            <tr>
                              <th className="p-2 border-b">Header Key</th>
                              <th className="p-2 border-b">Value</th>
                              <th className="p-2 border-b text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(webhook.headers).map(([key, val]: [string, any]) => (
                              <tr key={key} className="border-b bg-card">
                                <td className="p-2 font-mono">{key}</td>
                                <td className="p-2 font-mono truncate max-w-xs">{val}</td>
                                <td className="p-2 text-right">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 text-destructive"
                                    onClick={() => removeCustomHeader(key)}
                                  >
                                    Remove
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Input
                        placeholder="Header Key (e.g. Authorization)"
                        value={customHeaderKey}
                        onChange={(e) => setCustomHeaderKey(e.target.value)}
                        disabled={!webhook.enabled}
                        className="h-9 text-xs"
                      />
                      <Input
                        placeholder="Value (e.g. Bearer token)"
                        value={customHeaderVal}
                        onChange={(e) => setCustomHeaderVal(e.target.value)}
                        disabled={!webhook.enabled}
                        className="h-9 text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addCustomHeader}
                        disabled={!webhook.enabled}
                      >
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Subscribed Events Checklist */}
                  {webhook.byEvents && webhook.enabled && (
                    <div className="space-y-3 pt-4 border-t">
                      <div className="flex justify-between items-center">
                        <div>
                          <h4 className="text-sm font-bold text-foreground">Select Event Subscriptions</h4>
                          <p className="text-xs text-muted-foreground">Select what WhatsApp events trigger a POST callback.</p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleToggleAllEvents}
                          className="h-7 text-xs"
                        >
                          {webhook.events.length === webhookEventsList.length ? "Deselect All" : "Select All"}
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {webhookEventsList.map((evt) => {
                          const checked = webhook.events.includes(evt)
                          return (
                            <div
                              key={evt}
                              onClick={() => handleToggleEvent(evt)}
                              className={`flex items-center gap-2 p-2 border rounded-md cursor-pointer transition-colors text-xs ${checked ? "bg-primary/5 border-primary text-foreground" : "bg-card text-muted-foreground hover:bg-muted/30"
                                }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => { }} // handled by parent onClick
                                className="h-3.5 w-3.5 rounded text-primary focus:ring-primary pointer-events-none"
                              />
                              <span className="font-mono font-medium truncate">{evt}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Save Trigger Button */}
                  <div className="pt-4 border-t flex justify-end">
                    <Button type="submit" disabled={savingWebhook} className="bg-primary">
                      {savingWebhook ? "Saving..." : "Save Webhook Configuration"}
                    </Button>
                  </div>

                </form>
              </CardContent>
            </Card>
          )}

          {/* Tab 5: Logs */}
          {activeTab === "logs" && (
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Instance Event History</CardTitle>
                <CardDescription>
                  Review system actions and events registered for the {instance.name} channel.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {logsLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full" />)}
                  </div>
                ) : logs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-8 text-center border border-dashed rounded-lg">
                    <FileText className="h-10 w-10 text-muted-foreground mb-4" />
                    <h3 className="font-semibold text-sm">No specific log events found</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Actions or operations executed on this instance will render here.
                    </p>
                  </div>
                ) : (
                  <div className="border rounded-lg overflow-hidden text-xs">
                    <table className="w-full text-left">
                      <thead className="bg-muted text-muted-foreground font-semibold">
                        <tr>
                          <th className="p-3 border-b">Timestamp</th>
                          <th className="p-3 border-b">Action</th>
                          <th className="p-3 border-b">User</th>
                          <th className="p-3 border-b">Details</th>
                          <th className="p-3 border-b">Client IP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.map((log) => (
                          <tr key={log.id} className="border-b bg-card hover:bg-muted/10 transition-colors">
                            <td className="p-3 text-muted-foreground whitespace-nowrap">
                              {formatDateTime(log.createdAt)}
                            </td>
                            <td className="p-3">
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {log.action}
                              </Badge>
                            </td>
                            <td className="p-3 font-semibold">{log.user?.name || "System"}</td>
                            <td className="p-3 max-w-sm truncate" title={log.details}>
                              {log.details}
                            </td>
                            <td className="p-3 font-mono text-muted-foreground">{log.ipAddress || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tab 6: Real Analytics */}
          {activeTab === "analytics" && (
            <div className="space-y-6">

              {/* Highlight summary cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    Messages Sent & Recv
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <h3 className="text-2xl font-bold tracking-tight text-foreground">{metricsData.messages}</h3>
                    <span className="text-xs text-muted-foreground">total in DB</span>
                  </div>
                </Card>

                <Card className="p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    Active Chats
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <h3 className="text-2xl font-bold tracking-tight text-foreground">{metricsData.chats}</h3>
                    <span className="text-xs text-muted-foreground">chats</span>
                  </div>
                </Card>

                <Card className="p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    Paired Contacts
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <h3 className="text-2xl font-bold tracking-tight text-foreground">{metricsData.contacts}</h3>
                    <span className="text-xs text-muted-foreground">contacts</span>
                  </div>
                </Card>

                <Card className="p-4 flex flex-col justify-between">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                    API Commands Logs
                  </span>
                  <div className="mt-2 flex items-baseline gap-2">
                    <h3 className="text-2xl font-bold tracking-tight text-foreground">{metricsData.apiRequests}</h3>
                    <span className="text-xs text-muted-foreground">audits</span>
                  </div>
                </Card>
              </div>

              {/* Detailed metrics box */}
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Real Database Analytics Summary</CardTitle>
                  <CardDescription>
                    Real metrics counters fetched from Prisma repository for this channel.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">

                  {/* Detailed progress indicator elements representing backend metrics */}
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span>Database Messages Volume</span>
                        <span>{metricsData.messages} Records</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div className="bg-primary h-2 rounded-full" style={{ width: `${Math.min(100, (metricsData.messages / 50) * 100)}%` }}></div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span>Database Contacts Volume</span>
                        <span>{metricsData.contacts} Records</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${Math.min(100, (metricsData.contacts / 50) * 100)}%` }}></div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span>Database Active Chats</span>
                        <span>{metricsData.chats} Records</span>
                      </div>
                      <div className="w-full bg-muted rounded-full h-2">
                        <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, (metricsData.chats / 50) * 100)}%` }}></div>
                      </div>
                    </div>
                  </div>

                </CardContent>
              </Card>
            </div>
          )}

          {/* Tab 7: Settings */}
          {activeTab === "settings" && (
            <div className="space-y-6">

              {/* Instance behavior settings */}
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle>Configuration Settings</CardTitle>
                  <CardDescription>
                    Manage parameters dictating call rejection, status reading, and messaging behaviors.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveSettings} className="space-y-6">

                    {/* Toggle list */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_alwaysOnline"
                          checked={settings.alwaysOnline}
                          onChange={(e) => setSettings({ ...settings, alwaysOnline: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_alwaysOnline" className="text-sm font-semibold cursor-pointer">
                            Always Online status
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Keep connection state appearing online inside WhatsApp status indicators.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_rejectCall"
                          checked={settings.rejectCall}
                          onChange={(e) => setSettings({ ...settings, rejectCall: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_rejectCall" className="text-sm font-semibold cursor-pointer">
                            Reject Incoming Calls
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Automatically reject incoming audio and video calls.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_readMessages"
                          checked={settings.readMessages}
                          onChange={(e) => setSettings({ ...settings, readMessages: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_readMessages" className="text-sm font-semibold cursor-pointer">
                            Mark Messages as Read
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Send read receipt ticks immediately after receiving incoming messages.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_readStatus"
                          checked={settings.readStatus}
                          onChange={(e) => setSettings({ ...settings, readStatus: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_readStatus" className="text-sm font-semibold cursor-pointer">
                            Read WhatsApp Statuses
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Automatically mark contact status/stories notifications as read.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_groupsIgnore"
                          checked={settings.groupsIgnore}
                          onChange={(e) => setSettings({ ...settings, groupsIgnore: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_groupsIgnore" className="text-sm font-semibold cursor-pointer">
                            Ignore Groups Messages
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Ignore webhooks triggers and auto-replies for group conversations.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 border rounded-lg bg-card hover:bg-muted/15 transition-colors">
                        <input
                          type="checkbox"
                          id="setting_syncFullHistory"
                          checked={settings.syncFullHistory}
                          onChange={(e) => setSettings({ ...settings, syncFullHistory: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                        />
                        <div>
                          <label htmlFor="setting_syncFullHistory" className="text-sm font-semibold cursor-pointer">
                            Sync Full History
                          </label>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Download complete chat history details during initial connection pairing.
                          </p>
                        </div>
                      </div>

                    </div>

                    {/* Inputs reject msgCall */}
                    {settings.rejectCall && (
                      <div className="space-y-2 p-3 bg-muted/20 border rounded-lg">
                        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Call Rejection Message
                        </label>
                        <Input
                          placeholder="e.g. Sorry, this number does not accept incoming calls."
                          value={settings.msgCall}
                          onChange={(e) => setSettings({ ...settings, msgCall: e.target.value })}
                          className="h-10 text-xs"
                        />
                      </div>
                    )}

                    {/* Submit settings button */}
                    <div className="flex justify-end pt-4 border-t">
                      <Button type="submit" disabled={savingSettings} className="bg-primary">
                        {savingSettings ? "Saving Settings..." : "Save Settings"}
                      </Button>
                    </div>

                  </form>
                </CardContent>
              </Card>

              {/* Danger Zone */}
              <Card className="border-destructive/30 bg-destructive/5 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-destructive font-bold">Danger Zone</CardTitle>
                  <CardDescription className="text-destructive/80">
                    Irreversible actions that completely delete database schemas and pairing configurations.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Permanently Delete Instance</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        This terminates Baileys sessions, revokes the token, and deletes message log histories.
                      </p>
                    </div>
                    <Button variant="destructive" onClick={handleDeleteInstance} className="bg-destructive hover:bg-destructive/95">
                      Delete Instance
                    </Button>
                  </div>
                </CardContent>
              </Card>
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
                loadInstanceData()
                setPairingInstance(null)
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}

export default function InstanceDetailsPage() {
  return (
    <Suspense fallback={
      <div className="flex h-[80vh] items-center justify-center">
        <div className="space-y-4 text-center">
          <RefreshCw className="h-10 w-10 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground text-sm font-medium">Loading instance workspace...</p>
        </div>
      </div>
    }>
      <InstanceDetailsContent />
    </Suspense>
  )
}
