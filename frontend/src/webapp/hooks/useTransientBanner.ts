import { useCallback, useEffect, useRef, useState } from "react";

export function useTransientBanner(durationMs: number) {
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showTransientBanner = useCallback((message: string) => {
    setFeedbackBanner(message);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setFeedbackBanner(null);
    }, durationMs);
  }, [durationMs]);

  return { feedbackBanner, showTransientBanner };
}
