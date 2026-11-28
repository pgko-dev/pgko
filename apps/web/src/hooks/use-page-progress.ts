import { createContext, useContext, useEffect } from "react";

export const PageProgressContext = createContext<(() => () => void) | null>(null);

export function usePageProgress(pending: boolean) {
  const startProgress = useContext(PageProgressContext);

  useEffect(() => {
    if (pending) return startProgress?.();
  }, [pending, startProgress]);
}
