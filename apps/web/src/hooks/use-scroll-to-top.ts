import { useCallback, useEffect, useState } from "react";

export function useScrollToTop(threshold = 100) {
  const [visible, setVisible] = useState(() => {
    const { scrollHeight, clientHeight } = document.documentElement;
    return scrollHeight > clientHeight && window.scrollY > threshold;
  });

  useEffect(() => {
    const update = () => {
      const { scrollHeight, clientHeight } = document.documentElement;
      const next = scrollHeight > clientHeight && window.scrollY > threshold;
      setVisible((prev) => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(document.documentElement);
    return () => {
      window.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [threshold]);

  const scrollToTop = useCallback((fromKeyboard: boolean) => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = fromKeyboard || reduceMotion ? "instant" : "smooth";

    window.scrollTo({ top: 0, behavior });
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, []);

  return { visible, scrollToTop };
}
