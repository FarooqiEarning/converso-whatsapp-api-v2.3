import { toast } from "sonner";

/**
 * Copies the given text to the clipboard with a fallback to legacy copy command
 * if navigator.clipboard is blocked or unavailable (e.g. in insecure HTTP contexts).
 *
 * @param text The text content to copy.
 * @param label A user-friendly name for toast feedback.
 * @returns A promise resolving to true if successful, false otherwise.
 */
export async function copyToClipboard(text: string, label: string = "Content"): Promise<boolean> {
  // Ensure we are executing in a client-side browser context
  if (typeof window === "undefined") {
    toast.error("Clipboard actions can only be initiated in the browser.");
    return false;
  }

  // Legacy fallback implementation using a temporary textarea
  const fallbackCopy = (val: string): boolean => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = val;
      
      // Prevent scrolling & layout shifts while executing selection
      textArea.style.top = "0";
      textArea.style.left = "0";
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      
      const successful = document.execCommand("copy");
      document.body.removeChild(textArea);
      
      if (successful) {
        toast.success(`${label} copied to clipboard`);
        return true;
      } else {
        toast.error(`Failed to copy ${label.toLowerCase()}`);
        return false;
      }
    } catch (err: any) {
      toast.error(`Copy failed: ${err.message || err}`);
      return false;
    }
  };

  // 1. Feature detection: check if modern clipboard API exists and is secure context
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      // 2. Query permissions if permissions API is available (optional safety layer)
      if (navigator.permissions && typeof navigator.permissions.query === "function") {
        try {
          const status = await navigator.permissions.query({
            name: "clipboard-write" as PermissionName,
          });
          if (status.state === "denied") {
            // Permission denied, run legacy copy fallback
            return fallbackCopy(text);
          }
        } catch {
          // Some browsers do not support querying "clipboard-write", proceed directly
        }
      }

      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard`);
      return true;
    } catch (err) {
      console.warn("Modern clipboard writeText failed. Triggering legacy copy fallback.", err);
      return fallbackCopy(text);
    }
  }

  // 3. Fallback when navigator.clipboard is unavailable (such as insecure HTTP connections)
  return fallbackCopy(text);
}
