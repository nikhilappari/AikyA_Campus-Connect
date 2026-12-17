import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { campusLayout, prepareCampusLayout } from "./campusOsm.js";

export default function useLiveCampusMap() {
  const [state, setState] = useState({ layout: campusLayout, status: "saved", loading: false, error: null });
  const requestRef = useRef(null);
  const timeoutRef = useRef(null);
  const refresh = useCallback(async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    timeoutRef.current = timeout;
    setState(previous => ({ ...previous, loading: true }));
    try {
      const result = await api.campusMap(controller.signal);
      if (controller.signal.aborted || !["live", "cached", "stale"].includes(result?.status)) throw new Error("Invalid map update");
      const layout = prepareCampusLayout(result.layout);
      if (requestRef.current !== controller) return;
      setState({ layout, status: result.status === "stale" ? "stale" : "updated", loading: false, error: result.message || null });
    } catch {
      if (requestRef.current !== controller) return;
      setState(previous => ({ ...previous, loading: false, status: previous.status === "saved" ? "saved" : "stale",
        error: "Live map updates are unavailable. Showing the saved layout." }));
    } finally {
      clearTimeout(timeout);
      if (timeoutRef.current === timeout) timeoutRef.current = null;
      if (requestRef.current === controller) requestRef.current = null;
    }
  }, []);
  useEffect(() => {
    refresh();
    const interval = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    const online = () => refresh();
    window.addEventListener("online", online);
    return () => {
      clearInterval(interval);
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      window.removeEventListener("online", online);
      const pending = requestRef.current;
      requestRef.current = null;
      pending?.abort();
    };
  }, [refresh]);
  return { ...state, refresh };
}
