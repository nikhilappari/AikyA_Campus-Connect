import { useCallback, useEffect, useRef, useState } from "react";

export default function useMapFullscreen(containerRef) {
  const [native, setNative] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const triggerRef = useRef(null);
  const mounted = useRef(true);
  const isFullscreen = native || expanded;

  useEffect(() => {
    mounted.current = true;
    const sync = () => setNative(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      mounted.current = false;
      document.removeEventListener("fullscreenchange", sync);
    };
  }, [containerRef]);

  const exitFullscreen = useCallback(async () => {
    if (document.fullscreenElement === containerRef.current) {
      try { await document.exitFullscreen(); } catch { return; }
    }
    if (mounted.current) { setNative(false); setExpanded(false); }
    triggerRef.current?.focus({ preventScroll: true });
  }, [containerRef]);

  const toggleFullscreen = useCallback(async (event) => {
    if (isFullscreen) { await exitFullscreen(); return; }
    const element = containerRef.current;
    if (!element) return;
    triggerRef.current = event?.currentTarget || document.activeElement;
    if (element.requestFullscreen) {
      try { await element.requestFullscreen(); return; } catch { /* Fill the viewport instead. */ }
    }
    if (mounted.current) setExpanded(true);
  }, [containerRef, isFullscreen, exitFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = event => {
      if (event.key === "Escape") { event.preventDefault(); void exitFullscreen(); }
      if (event.key !== "Tab" || !expanded) return;
      const controls = [...containerRef.current.querySelectorAll('button, a[href], input, select, [tabindex="0"]')]
        .filter(element => !element.disabled && element.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [containerRef, expanded, isFullscreen, exitFullscreen]);

  return { isFullscreen, expanded, toggleFullscreen };
}
