import React, { useEffect, useRef, useState } from "react"
import { usePairing, PairingState, NormalizedPairingData } from "@/hooks/use-pairing"
import { useClipboard } from "@/hooks/use-clipboard"
import QRCode from "qrcode"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  QrCode as QrIcon,
  RefreshCw,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Smartphone,
  CheckCircle2,
  Wifi,
  Laptop,
  ArrowRight,
} from "lucide-react"

// Canvas QR Code Generator
interface LocalQRCodeProps {
  text: string
  size?: number
}

export function LocalQRCode({ text, size = 240 }: LocalQRCodeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!canvasRef.current) return
    setError(false)
    
    QRCode.toCanvas(
      canvasRef.current,
      text,
      {
        width: size,
        margin: 1,
        color: {
          dark: "#0f172a", // Slate 900
          light: "#ffffff",
        },
      },
      (err) => {
        if (err) {
          console.error("Local QR code generation failed:", err)
          setError(true)
        }
      }
    )
  }, [text, size])

  if (error) {
    // Fallback to QR server API
    return (
      <img
        src={`https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(text)}&size=${size}x${size}`}
        alt="WhatsApp Pairing QR Code"
        width={size}
        height={size}
        className="rounded-lg shadow-sm mx-auto"
      />
    )
  }

  return (
    <div className="flex items-center justify-center p-2 bg-white rounded-xl border shadow-sm">
      <canvas ref={canvasRef} className="rounded-lg" style={{ width: size, height: size }} />
    </div>
  )
}

// Connection Status Badge
interface ConnectionBadgeProps {
  state: PairingState
}

export function ConnectionBadge({ state }: ConnectionBadgeProps) {
  switch (state) {
    case "CONNECTED":
      return (
        <Badge className="bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-600 border-emerald-500/20 font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          Phone Connected
        </Badge>
      )
    case "PAIRING":
      return (
        <Badge className="bg-blue-500/10 hover:bg-blue-500/15 text-blue-600 border-blue-500/20 font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
          </span>
          Synchronizing...
        </Badge>
      )
    case "QR_READY":
    case "WAITING_FOR_SCAN":
      return (
        <Badge className="bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 border-amber-500/20 font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          Waiting for Scan
        </Badge>
      )
    case "REQUESTING":
    case "GENERATING":
    case "RETRY":
      return (
        <Badge className="bg-primary/10 hover:bg-primary/15 text-primary border-primary/20 font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <Loader2 className="h-3 w-3 animate-spin" />
          Generating Session
        </Badge>
      )
    case "EXPIRED":
      return (
        <Badge variant="destructive" className="font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <AlertCircle className="h-3 w-3" />
          Session Expired
        </Badge>
      )
    case "FAILED":
      return (
        <Badge variant="destructive" className="font-bold px-3 py-1 text-xs flex items-center gap-1.5 shadow-none">
          <Wifi className="h-3 w-3" />
          Connection Failed
        </Badge>
      )
    default:
      return (
        <Badge variant="secondary" className="font-bold px-3 py-1 text-xs shadow-none">
          Disconnected
        </Badge>
      )
  }
}

// Pairing Status Description
interface PairingStatusProps {
  state: PairingState
  retryCount: number
  error: string | null
}

export function PairingStatus({ state, retryCount, error }: PairingStatusProps) {
  switch (state) {
    case "REQUESTING":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-foreground">Initializing secure connection...</p>
          <p className="text-xs text-muted-foreground">Preparing credentials with Converso API gateway</p>
        </div>
      )
    case "GENERATING":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-foreground">Generating secure pairing session...</p>
          <p className="text-xs text-muted-foreground">Retrieving QR payload from WhatsApp socket server</p>
        </div>
      )
    case "RETRY":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-amber-600 flex items-center justify-center gap-1.5">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            Regenerating QR Code...
          </p>
          <p className="text-xs text-muted-foreground">Auto-regeneration attempt {retryCount} of 7</p>
        </div>
      )
    case "QR_READY":
    case "WAITING_FOR_SCAN":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-foreground">QR Code Ready</p>
          <p className="text-xs text-muted-foreground">Please point your phone's camera at the QR code</p>
        </div>
      )
    case "PAIRING":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-blue-600">Scan Detected!</p>
          <p className="text-xs text-muted-foreground animate-pulse">Syncing chat database & configuration profiles</p>
        </div>
      )
    case "CONNECTED":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-bold text-emerald-600">Linked Successfully!</p>
          <p className="text-xs text-muted-foreground">Closing portal pairing dialog and reloading details</p>
        </div>
      )
    case "EXPIRED":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-destructive">QR Code Expired</p>
          <p className="text-xs text-muted-foreground">The 80-second window has ended. Please request a new code</p>
        </div>
      )
    case "FAILED":
      return (
        <div className="space-y-1.5 text-center">
          <p className="text-sm font-semibold text-destructive">Connection Failed</p>
          <p className="text-xs text-red-500/80 max-w-sm mx-auto line-clamp-2">{error || "Gateway connection error"}</p>
        </div>
      )
    default:
      return null
  }
}

// QR Code Display Card
interface QRCodeCardProps {
  state: PairingState
  pairingData: NormalizedPairingData | null
  countdown: number
  retryCount: number
  onRefresh: () => void
}

export function QRCodeCard({ state, pairingData, countdown, retryCount, onRefresh }: QRCodeCardProps) {
  const { copy, isCopied } = useClipboard()

  const isLoading =
    state === "REQUESTING" ||
    state === "GENERATING" ||
    state === "RETRY" ||
    !pairingData

  // Rendering Helper for QR display
  const renderQRCodeImage = () => {
    if (!pairingData) return null

    // 1. Render Base64 Data URL
    if (pairingData.base64) {
      return (
        <div className="p-3 bg-white rounded-xl border shadow-sm">
          <img
            src={pairingData.base64}
            alt="WhatsApp Pairing QR Code"
            width={240}
            height={240}
            className="rounded-lg mx-auto"
          />
        </div>
      )
    }

    // 2. Render SVG Raw Markup
    if (pairingData.svg) {
      return (
        <div 
          className="p-3 bg-white rounded-xl border shadow-sm flex items-center justify-center"
          style={{ width: 256, height: 256 }}
          dangerouslySetInnerHTML={{ __html: pairingData.svg }}
        />
      )
    }

    // 3. Render Image URL
    if (pairingData.imageUrl) {
      return (
        <div className="p-3 bg-white rounded-xl border shadow-sm">
          <img
            src={pairingData.imageUrl}
            alt="WhatsApp Pairing QR Code"
            width={240}
            height={240}
            className="rounded-lg mx-auto"
          />
        </div>
      )
    }

    // 4. Render Raw QR Text (local generation)
    if (pairingData.qrText) {
      return <LocalQRCode text={pairingData.qrText} size={240} />
    }

    return (
      <div className="flex flex-col items-center justify-center w-[256px] h-[256px] border border-dashed rounded-xl bg-muted/30">
        <AlertCircle className="h-8 w-8 text-muted-foreground mb-2" />
        <p className="text-xs text-muted-foreground">Pairing format mismatch</p>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col items-center justify-center py-4 w-full">
      {/* 1. Loading Skeletons */}
      {isLoading ? (
        <div className="relative w-[256px] h-[256px] bg-muted/40 border rounded-2xl flex flex-col items-center justify-center p-6 space-y-4">
          <Skeleton className="w-[200px] h-[200px] rounded-lg" />
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/50 backdrop-blur-[1px] rounded-2xl">
            <Loader2 className="h-10 w-10 text-primary animate-spin mb-2" />
            <span className="text-xs font-semibold text-muted-foreground tracking-wide">
              {state === "RETRY" ? "Regenerating..." : "Connecting server..."}
            </span>
          </div>
        </div>
      ) : (
        <div className="w-full flex flex-col items-center">
          {/* Tabs for QR Code scan or Pairing Code typing */}
          <Tabs defaultValue="qr" className="w-full max-w-sm flex flex-col items-center">
            <TabsList className="grid grid-cols-2 w-full max-w-[280px] mb-4 bg-muted/50 p-1 rounded-lg">
              <TabsTrigger value="qr" className="text-xs font-semibold flex items-center gap-1">
                <QrIcon className="h-3 w-3" />
                Scan QR Code
              </TabsTrigger>
              <TabsTrigger 
                value="code" 
                className="text-xs font-semibold flex items-center gap-1"
                disabled={!pairingData.pairingCode}
              >
                <Smartphone className="h-3 w-3" />
                Pairing Code
              </TabsTrigger>
            </TabsList>

            {/* A. QR CODE TAB */}
            <TabsContent value="qr" className="relative flex flex-col items-center outline-none">
              <div className="relative">
                {renderQRCodeImage()}
                
                {/* Expired Overlay */}
                {state === "EXPIRED" && (
                  <div className="absolute inset-0 bg-background/90 backdrop-blur-[2px] rounded-xl flex flex-col items-center justify-center p-4 text-center">
                    <AlertCircle className="h-10 w-10 text-destructive mb-3" />
                    <p className="text-sm font-bold text-foreground">QR Code Expired</p>
                    <p className="text-xs text-muted-foreground mb-4 max-w-[180px]">
                      The 80-second session timed out. Click below to refresh.
                    </p>
                    <Button size="sm" onClick={onRefresh} className="shadow-sm">
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      Refresh QR Code
                    </Button>
                  </div>
                )}
              </div>

              {/* Countdown Circular indicator or Text */}
              {state !== "EXPIRED" && state !== "CONNECTED" && (
                <div className="mt-4 flex items-center gap-2">
                  <div className="h-2 w-32 bg-secondary rounded-full overflow-hidden relative">
                    <div
                      className={`h-full transition-all duration-1000 ${
                        countdown > 20 ? "bg-primary" : "bg-destructive animate-pulse"
                      }`}
                      style={{ width: `${(countdown / 80) * 100}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-muted-foreground w-12 text-right">
                    {countdown}s left
                  </span>
                </div>
              )}

              {/* Automatic retry message */}
              {retryCount > 0 && state !== "EXPIRED" && state !== "CONNECTED" && (
                <p className="text-[10px] text-amber-600 font-semibold mt-2">
                  Auto-regeneration active (Attempt {retryCount}/7)
                </p>
              )}
            </TabsContent>

            {/* B. PAIRING CODE TAB */}
            <TabsContent value="code" className="w-full flex flex-col items-center outline-none">
              {pairingData.pairingCode ? (
                <div className="w-full flex flex-col items-center py-4 space-y-5">
                  <div className="text-center">
                    <p className="text-xs text-muted-foreground mb-2">Enter this code on your WhatsApp mobile device:</p>
                    <div className="flex items-center justify-center gap-3 bg-muted/40 px-6 py-4 rounded-xl border font-mono text-3xl font-extrabold tracking-wider text-card-foreground select-all">
                      {pairingData.pairingCode.replace("-", " - ")}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => copy(pairingData.pairingCode || "", "Pairing Code")}
                      className="text-xs"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-500" />
                          Copied Code
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 mr-1.5" />
                          Copy Code
                        </>
                      )}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={onRefresh} className="text-xs">
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      Regenerate
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Pairing code not generated by this instance.
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  )
}

// Main Dialog Component
interface PairingDialogProps {
  instanceName: string
  isOpen: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

export function PairingDialog({ instanceName, isOpen, onOpenChange, onSuccess }: PairingDialogProps) {
  const {
    state,
    pairingData,
    countdown,
    error,
    retryCount,
    refreshPairing,
    cancelPairing,
  } = usePairing(isOpen ? instanceName : null, onSuccess)

  // Call cancel if closing the dialog
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      cancelPairing()
    }
    onOpenChange(open)
  }

  // Auto-close on success
  useEffect(() => {
    if (state === "CONNECTED") {
      const timer = setTimeout(() => {
        handleOpenChange(false)
      }, 2500)
      return () => clearTimeout(timer)
    }
  }, [state])

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[450px] p-0 overflow-hidden border shadow-xl rounded-2xl bg-card/90 backdrop-blur-md">
        {/* Connection status header bar */}
        <div className="px-6 pt-6 pb-4 border-b flex items-center justify-between bg-muted/20">
          <div className="space-y-0.5">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Laptop className="h-5 w-5 text-primary" />
              Link WhatsApp
            </DialogTitle>
            <DialogDescription className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">
              Instance: {instanceName}
            </DialogDescription>
          </div>
          <ConnectionBadge state={state} />
        </div>

        <div className="p-6 space-y-6">
          {/* Alert messages for failure */}
          {state === "FAILED" && (
            <Alert variant="destructive" className="border-red-500/20 bg-red-500/5">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle className="font-bold">Pairing Failed</AlertTitle>
              <AlertDescription className="text-xs">
                {error || "An error occurred while establishing connection to WhatsApp. Please verify server online status."}
              </AlertDescription>
            </Alert>
          )}

          {/* Large QR/Code Display Card */}
          <QRCodeCard
            state={state}
            pairingData={pairingData}
            countdown={countdown}
            retryCount={retryCount}
            onRefresh={refreshPairing}
          />

          {/* State descriptions */}
          <PairingStatus state={state} retryCount={retryCount} error={error} />

          {/* WhatsApp standard instructions */}
          {state !== "CONNECTED" && (
            <div className="p-4 bg-muted/30 border rounded-xl space-y-2.5 text-xs text-muted-foreground leading-relaxed shadow-inner">
              <h4 className="font-bold text-foreground flex items-center gap-1.5">
                Instructions
              </h4>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Open <strong>WhatsApp</strong> on your phone.</li>
                <li>Tap <strong>Menu</strong> (on Android) or <strong>Settings</strong> (on iOS).</li>
                <li>Select <strong>Linked Devices</strong>, then tap <strong>Link a Device</strong>.</li>
                <li>
                  Point your phone to scan the QR code, or select <strong>Link with phone number instead</strong> to type the Pairing Code.
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Dialog footer buttons */}
        <div className="px-6 py-4 border-t flex justify-end gap-2 bg-muted/10">
          <DialogClose asChild>
            <Button variant="outline" size="sm" onClick={cancelPairing} className="text-xs">
              {state === "CONNECTED" ? "Close" : "Cancel Pairing"}
            </Button>
          </DialogClose>
          {state === "FAILED" && (
            <Button size="sm" onClick={refreshPairing} className="text-xs bg-primary">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Retry Connection
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
