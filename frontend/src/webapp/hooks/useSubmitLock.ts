"use client";

import { useRef } from "react";

export function useSubmitLock() {
  const submitting = useRef(false);

  return function acquire(): (() => void) | undefined {
    if (submitting.current) {
      return undefined;
    }
    submitting.current = true;
    return () => {
      submitting.current = false;
    };
  };
}
