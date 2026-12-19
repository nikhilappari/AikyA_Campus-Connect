import { useCallback, useEffect, useRef, useState } from "react";
import { hasCoordinates } from "./campusInfo.js";
import { locationError } from "./useGeolocation.js";

// GPS stays in the browser. The caller starts location for navigation or an already granted permission.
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
    timer.current = setTimeout(() => fail("Location request timed out. Please retry."), 30000);
    let fallbackPending = false;
    let latestTimestamp = -Infinity;
    let latestAccuracy = Infinity;
    let hasCurrentFix = false;
    const continuous = typeof navigator.geolocation.watchPosition === "function";
    const success = (position, fromFallback = false) => {
      if (request !== generation.current) return;
      const timestamp = position.timestamp;
      const age = Date.now() - timestamp;
      const location = { latitude: position.coords?.latitude, longitude: position.coords?.longitude,
        accuracy: Number.isFinite(position.coords?.accuracy) && position.coords.accuracy >= 0 ? position.coords.accuracy : null, name: "Your location" };
      if (!hasCoordinates(location) || !Number.isFinite(timestamp) || age > 120000 || age < -60000) {
        fail("The location result is invalid or out of date. Please retry.");
        return;
      }
      const accuracy = location.accuracy ?? Infinity;
      if (timestamp < latestTimestamp || (fromFallback && hasCurrentFix && timestamp === latestTimestamp && accuracy > latestAccuracy)) return;
      latestTimestamp = timestamp;
      latestAccuracy = accuracy;
      hasCurrentFix = true;
      clearTimeout(timer.current);
      setState({ location: { ...location, measuredAt: new Date(timestamp).toISOString() }, error: null, locating: false, tracking: continuous });
      timer.current = setTimeout(() => fail("Live location is out of date. Please start location again."), Math.min(120000, 120000 - age));
    };
    const fallback = error => {
      if (request !== generation.current || fallbackPending) return;
      if (typeof navigator.geolocation.getCurrentPosition !== "function") {
        if (!continuous) fail(locationError(error));
        return;
      }
      fallbackPending = true;
      try {
        navigator.geolocation.getCurrentPosition(position => {
          fallbackPending = false;
          success(position, true);
        }, cause => {
          fallbackPending = false;
          if (request !== generation.current) return;
          if (cause?.code === 1 || !continuous) fail(locationError(cause));
        }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 20000 });
      } catch {
        fallbackPending = false;
        if (!continuous) fail(locationError(error));
      }
    };
    const failure = error => {
      if (request !== generation.current) return;
      if (error?.code === 2 || error?.code === 3) {
        // Keep the watch alive and try a network-assisted fix while high
        // accuracy is unavailable. The last fix is hidden until GPS recovers.
        hasCurrentFix = false;
        setState({ location: null, error: locationError(error), locating: false, tracking: continuous });
        fallback(error);
      } else fail(locationError(error));
    };
    try {
      const options = { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 };
      if (continuous) {
        const id = navigator.geolocation.watchPosition(success, failure, options);
        if (request === generation.current) watch.current = id;
        else navigator.geolocation.clearWatch?.(id);
      } else navigator.geolocation.getCurrentPosition(success, failure, options);
    } catch { fail(locationError()); }
  }, [clear]);
  return { ...state, locate, stop };
}
