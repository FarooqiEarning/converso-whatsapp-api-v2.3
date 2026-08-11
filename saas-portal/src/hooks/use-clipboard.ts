import { useState } from "react";
import { copyToClipboard } from "@/lib/clipboard";

export function useClipboard() {
  const [isCopied, setIsCopied] = useState(false);

  const copy = async (text: string, label: string = "Content") => {
    const success = await copyToClipboard(text, label);
    if (success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
    return success;
  };

  return { copy, isCopied };
}
