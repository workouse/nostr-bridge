import { useState, useEffect, useCallback } from "react";
import { hasNip07Extension } from "../lib/nostr-auth";

export interface UseNip07ExtensionResult {
  isAvailable: boolean;
  isChecking: boolean;
  checkExtension: () => boolean;
}

/**
 * Hook to detect NIP-07 Nostr browser extensions (Alby, nos2x, Amber, etc.).
 *
 * Extension content scripts (especially nos2x in Brave) are often injected asynchronously
 * after initial React DOM mount. This hook polls during page initialization and listens
 * for window readiness events to seamlessly detect late-injected extensions.
 */
export function useNip07Extension(): UseNip07ExtensionResult {
  const [isAvailable, setIsAvailable] = useState<boolean>(() =>
    hasNip07Extension(),
  );
  const [isChecking, setIsChecking] = useState<boolean>(true);

  const checkExtension = useCallback((): boolean => {
    const available = hasNip07Extension();
    setIsAvailable(available);
    return available;
  }, []);

  useEffect(() => {
    // 1. Initial check
    if (checkExtension()) {
      setIsChecking(false);
      return;
    }

    // 2. Poll aggressively for late extension injection (e.g. Brave/nos2x content scripts)
    const startTime = Date.now();
    const maxPollDurationMs = 10000; // Poll for up to 10 seconds
    const fastPollIntervalMs = 150;

    const timer = setInterval(() => {
      const detected = checkExtension();
      const elapsed = Date.now() - startTime;

      if (detected || elapsed >= maxPollDurationMs) {
        clearInterval(timer);
        setIsChecking(false);
      }
    }, fastPollIntervalMs);

    // 3. Event listeners for window/DOM ready states & custom extension events
    const handleEvent = (): void => {
      if (checkExtension()) {
        clearInterval(timer);
        setIsChecking(false);
      }
    };

    window.addEventListener("load", handleEvent);
    window.addEventListener("DOMContentLoaded", handleEvent);
    window.addEventListener("nostr:ready", handleEvent);

    return () => {
      clearInterval(timer);
      window.removeEventListener("load", handleEvent);
      window.removeEventListener("DOMContentLoaded", handleEvent);
      window.removeEventListener("nostr:ready", handleEvent);
    };
  }, [checkExtension]);

  return {
    isAvailable,
    isChecking,
    checkExtension,
  };
}
