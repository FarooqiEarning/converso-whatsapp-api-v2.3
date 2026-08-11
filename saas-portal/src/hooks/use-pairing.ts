import { useState, useEffect, useRef, useCallback } from "react"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/app/context/auth-context"
import { toast } from "sonner"

export type PairingState =
  | "IDLE"
  | "REQUESTING"
  | "GENERATING"
  | "QR_READY"
  | "WAITING_FOR_SCAN"
  | "PAIRING"
  | "CONNECTED"
  | "FAILED"
  | "EXPIRED"
  | "RETRY";

export interface NormalizedPairingData {
  qrText: string | null;
  base64: string | null;
  svg: string | null;
  imageUrl: string | null;
  pairingCode: string | null;
}

export function normalizePairingResponse(res: any): NormalizedPairingData {
  const model: NormalizedPairingData = {
    qrText: null,
    base64: null,
    svg: null,
    imageUrl: null,
    pairingCode: null,
  };

  if (!res) return model;

  // If response is a raw string
  if (typeof res === "string") {
    const trimmed = res.trim();
    if (trimmed.startsWith("<svg") || trimmed.includes("svg")) {
      model.svg = trimmed;
    } else if (trimmed.startsWith("data:image/") || /^[A-Za-z0-9+/=]{20,}$/.test(trimmed.replace(/[\n\r]/g, ""))) {
      model.base64 = trimmed;
    } else if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      model.imageUrl = trimmed;
    } else if (/^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i.test(trimmed) || /^[A-Z0-9]{8}$/i.test(trimmed)) {
      model.pairingCode = trimmed;
    } else {
      model.qrText = trimmed;
    }
    return model;
  }

  // Check nested data properties
  const data = res.data && typeof res.data === "object" ? res.data : res;

  const getString = (val: any): string | null => {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
    return null;
  };

  const rawQr = getString(data.qr) || getString(data.code) || getString(data.qrcode?.code) || getString(data.qrcode?.qr) || getString(data.qrText);
  const rawBase64 = getString(data.base64) || getString(data.qrcode?.base64) || getString(data.qrBase64);
  const rawSvg = getString(data.svg) || getString(data.qrcode?.svg);
  const rawImage = getString(data.image) || getString(data.imageUrl) || getString(data.qrcode?.image) || getString(data.qrcode?.imageUrl);
  const rawPairingCode = getString(data.pairingCode) || getString(data.qrcode?.pairingCode) || getString(data.pairing);

  if (rawQr) {
    model.qrText = rawQr;
  }
  if (rawBase64) {
    model.base64 = rawBase64;
  }
  if (rawSvg) {
    model.svg = rawSvg;
  }
  if (rawImage) {
    if (rawImage.startsWith("data:image/")) {
      model.base64 = rawImage;
    } else if (rawImage.startsWith("http://") || rawImage.startsWith("https://")) {
      model.imageUrl = rawImage;
    } else {
      model.base64 = rawImage;
    }
  }
  if (rawPairingCode) {
    model.pairingCode = rawPairingCode;
  }

  // Prepend base64 headers if raw base64 string is supplied
  if (model.base64 && !model.base64.startsWith("data:image/")) {
    if (model.base64.startsWith("data:image/svg+xml") || model.base64.includes("<svg")) {
      model.svg = model.base64;
      model.base64 = null;
    } else {
      model.base64 = `data:image/png;base64,${model.base64}`;
    }
  }

  return model;
}

export function usePairing(instanceName: string | null, onSuccess?: () => void) {
  const { token, activeOrg } = useAuth();
  const [state, setState] = useState<PairingState>("IDLE");
  const [pairingData, setPairingData] = useState<NormalizedPairingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(80);
  const [retryCount, setRetryCount] = useState(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const statusPollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const connectPollingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  const retryCountRef = useRef(0);
  const stateRef = useRef<PairingState>("IDLE");
  
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const cleanupTimers = useCallback(() => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (statusPollingIntervalRef.current) {
      clearInterval(statusPollingIntervalRef.current);
      statusPollingIntervalRef.current = null;
    }
    if (connectPollingIntervalRef.current) {
      clearInterval(connectPollingIntervalRef.current);
      connectPollingIntervalRef.current = null;
    }
  }, []);

  const cancelPairing = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    cleanupTimers();
    setState("IDLE");
    setPairingData(null);
    setError(null);
    setCountdown(80);
    setRetryCount(0);
    retryCountRef.current = 0;
  }, [cleanupTimers]);

  const pollConnectionState = useCallback(() => {
    if (!token || !activeOrg || !instanceName) return;

    if (statusPollingIntervalRef.current) clearInterval(statusPollingIntervalRef.current);

    statusPollingIntervalRef.current = setInterval(async () => {
      try {
        const res = await apiClient.get<any>(
          `/saas/instances/${instanceName}/connectionState`,
          token,
          activeOrg.id
        );
        const currentConnState = res?.instance?.state || res?.instance?.status;
        
        if (currentConnState === "open") {
          cleanupTimers();
          setState("CONNECTED");
          toast.success("WhatsApp paired and connected successfully!");
          if (onSuccess) onSuccess();
        } else if (currentConnState === "connecting" && stateRef.current !== "PAIRING") {
          setState("PAIRING");
        }
      } catch (err) {
        console.error("Error polling connection state:", err);
      }
    }, 3000);
  }, [token, activeOrg, instanceName, cleanupTimers, onSuccess]);

  const startPairingFlow = useCallback(async (isAutoRetry = false) => {
    if (!token || !activeOrg || !instanceName) return;

    cleanupTimers();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    if (isAutoRetry) {
      setState("RETRY");
      await new Promise((r) => setTimeout(r, 800));
    }
    
    setState("REQUESTING");
    setError(null);

    try {
      const res = await apiClient.get<any>(
        `/saas/instances/${instanceName}/connect`,
        token,
        activeOrg.id,
        { signal }
      );

      if (signal.aborted) return;

      // If backend reports instance state is open, mark connected
      const connStatus = res?.instance?.state || res?.instance?.status;
      if (connStatus === "open") {
        setState("CONNECTED");
        toast.success("WhatsApp is already connected!");
        if (onSuccess) onSuccess();
        return;
      }

      const normalized = normalizePairingResponse(res);
      const hasPairingData =
        normalized.qrText ||
        normalized.base64 ||
        normalized.svg ||
        normalized.imageUrl ||
        normalized.pairingCode;

      if (hasPairingData) {
        setPairingData(normalized);
        setState("QR_READY");
        setCountdown(80);
        
        countdownIntervalRef.current = setInterval(() => {
          setCountdown((prev) => {
            if (prev <= 1) {
              clearInterval(countdownIntervalRef.current!);
              countdownIntervalRef.current = null;
              handleQrExpiration();
              return 0;
            }
            return prev - 1;
          });
        }, 1000);

        pollConnectionState();
      } else {
        // Not generated yet, trigger connect polling
        setState("GENERATING");
        pollConnectEndpoint(signal);
      }
    } catch (err: any) {
      if (signal.aborted) return;
      console.error("Error starting pairing flow:", err);
      setState("FAILED");
      setError(err.message || "Failed to start pairing session.");
      toast.error(err.message || "Failed to link WhatsApp instance.");
    }
  }, [token, activeOrg, instanceName, cleanupTimers, pollConnectionState, onSuccess]);

  const pollConnectEndpoint = useCallback((signal: AbortSignal) => {
    if (!token || !activeOrg || !instanceName) return;

    if (connectPollingIntervalRef.current) clearInterval(connectPollingIntervalRef.current);

    let attempts = 0;
    connectPollingIntervalRef.current = setInterval(async () => {
      attempts++;
      if (attempts > 20) { // 20 attempts * 3s = 60s max wait for generation
        clearInterval(connectPollingIntervalRef.current!);
        connectPollingIntervalRef.current = null;
        if (!signal.aborted) {
          setState("FAILED");
          setError("QR code generation timed out. Please try again.");
        }
        return;
      }

      try {
        const res = await apiClient.get<any>(
          `/saas/instances/${instanceName}/connect`,
          token,
          activeOrg.id,
          { signal }
        );

        if (signal.aborted) return;

        const normalized = normalizePairingResponse(res);
        const hasPairingData =
          normalized.qrText ||
          normalized.base64 ||
          normalized.svg ||
          normalized.imageUrl ||
          normalized.pairingCode;

        if (hasPairingData) {
          clearInterval(connectPollingIntervalRef.current!);
          connectPollingIntervalRef.current = null;
          
          setPairingData(normalized);
          setState("QR_READY");
          setCountdown(80);

          countdownIntervalRef.current = setInterval(() => {
            setCountdown((prev) => {
              if (prev <= 1) {
                clearInterval(countdownIntervalRef.current!);
                countdownIntervalRef.current = null;
                handleQrExpiration();
                return 0;
              }
              return prev - 1;
            });
          }, 1000);

          pollConnectionState();
        }
      } catch (err) {
        console.error("Error polling connect endpoint:", err);
      }
    }, 3000);
  }, [token, activeOrg, instanceName, pollConnectionState]);

  const handleQrExpiration = useCallback(() => {
    cleanupTimers();
    if (retryCountRef.current < 7) {
      retryCountRef.current += 1;
      setRetryCount(retryCountRef.current);
      startPairingFlow(true);
    } else {
      setState("EXPIRED");
    }
  }, [cleanupTimers, startPairingFlow]);

  const refreshPairing = useCallback(() => {
    retryCountRef.current = 0;
    setRetryCount(0);
    startPairingFlow(false);
  }, [startPairingFlow]);

  // Handle active triggering on initialization / update
  useEffect(() => {
    if (instanceName) {
      startPairingFlow(false);
    }
    return () => {
      cleanupTimers();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [instanceName, startPairingFlow, cleanupTimers]);

  return {
    state,
    pairingData,
    countdown,
    error,
    retryCount,
    refreshPairing,
    cancelPairing,
    startPairing: () => startPairingFlow(false),
  };
}
