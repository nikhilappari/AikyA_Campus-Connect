import { useCallback, useEffect, useRef, useState } from "react";
import { hasCoordinates } from "./campusInfo.js";
import { locationError } from "./useGeolocation.js";

// GPS stays in the browser. Start only after an explicit user action.
export function useLiveGeolocation() {
  const [state, setState] = useState({ location: null, error: null, locating: false, tracking: false });
  const watch = useRef(null), timer = useRef(null), generation = useRef(0);
  const clear = useCallback(() => {
    generation.current++;
    if (watch.current !== null) navigator.geolocation?.clearWatch?.(watch.current);
    watch.current = null;
    clearTimeout(timer.current);
  }, []);
  useEffect(() => clear, [clear]);
  const stop = useCallback(() => {
    clear();
    setState({ location: null, error: null, locating: false, tracking: false });
  }, [clear]);
  const locate = useCallback(() => {
    clear();
    const request = generation.current;
    const fail = message => {
      if (request !== generation.current) return;
      clear();
      setState({ location: null, error: message, locating: false, tracking: false });
    };
    if (!navigator.geolocation || window.isSecureContext === false) {
      fail("Location requires a supported browser on HTTPS or localhost.");
      return;
    }
    setState({ location: null, error: null, locating: true, tracking: false });
    timer.current = setTimeout(() => fail("Location request timed out. Please retry."), 10000);
    const success = position => {
      if (request !== generation.current) return;
      const timestamp = position.timestamp;
      const age = Date.now() - timestamp;
      const location = { latitude: position.coords?.latitude, longitude: position.coords?.longitude,
        accuracy: Number.isFinite(position.coords?.accuracy) && position.coords.accuracy >= 0 ? position.coords.accuracy : null, name: "Your location" };
      if (!hasCoordinates(location) || !Number.isFinite(timestamp) || age > 120000 || age < -60000) {
        fail("The location result is invalid or out of date. Please retry.");
        return;
      }
      clearTimeout(timer.current);
      const continuous = typeof navigator.geolocation.watchPosition === "function";
      setState({ location: { ...location, measuredAt: new Date(timestamp).toISOString() }, error: null, locating: false, tracking: continuous });
      timer.current = setTimeout(() => fail("Live location is out of date. Please start location again."), Math.min(120000, 120000 - age));
    };
    try {
      const options = { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 };
      if (typeof navigator.geolocation.watchPosition === "function") {
        const id = navigator.geolocation.watchPosition(success, error => {
          if (request !== generation.current) return;
          if (error?.code === 2 || error?.code === 3) {
            // A watch can report a temporary signal loss before its next fix.
            // Hide the old dot but keep listening until the freshness deadline.
            setState({ location: null, error: locationError(error), locating: false, tracking: true });
          } else fail(locationError(error));
        }, options);
        if (request === generation.current) watch.current = id;
        else navigator.geolocation.clearWatch(id);
      } else navigator.geolocation.getCurrentPosition(success, error => fail(locationError(error)), options);
    } catch { fail(locationError()); }
  }, [clear]);
  return { ...state, locate, stop };
}
