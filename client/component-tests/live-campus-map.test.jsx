import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { api } from "../src/api/client.js";
import useLiveCampusMap from "../src/lib/useLiveCampusMap.js";
import { useLiveGeolocation } from "../src/lib/useLiveGeolocation.js";
import { campusLayout, prepareCampusLayout, withCampusCatalog, resolveMapPlaces } from "../src/lib/campusOsm.js";
jest.mock("../src/api/client.js", () => ({ api: { campusMap: jest.fn() } }));
afterEach(() => { cleanup(); jest.useRealTimers(); });

test("saved geometry is immediate and successful updates replace it", async () => {
  let resolve;
  api.campusMap.mockImplementation(() => new Promise(r => { resolve = r; }));
  const { result } = renderHook(() => useLiveCampusMap());
  expect(result.current.layout).toBe(campusLayout);
  const updated = { ...campusLayout, importedAt: "2026-12-13T01:00:00Z" };
  await act(async () => resolve({ layout: updated, status: "live" }));
  expect(result.current.status).toBe("updated");
  expect(result.current.layout.importedAt).toBe(updated.importedAt);
});

test("outages and corrupt geometry retain the last good map, then retry recovers", async () => {
  api.campusMap.mockRejectedValueOnce(new Error("offline"));
  const { result } = renderHook(() => useLiveCampusMap());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.layout).toBe(campusLayout);
  expect(result.current.error).toContain("saved layout");
  api.campusMap.mockResolvedValueOnce({ layout: { ...campusLayout, features: [{ id: "bad" }] } });
  await act(() => result.current.refresh());
  expect(result.current.layout).toBe(campusLayout);
  api.campusMap.mockResolvedValueOnce({ layout: campusLayout, status: "cached" });
  await act(() => result.current.refresh());
  expect(result.current.error).toBeNull();
  expect(result.current.status).toBe("updated");
});

test("overlapping refreshes are coalesced and unmount aborts the request", async () => {
  jest.useFakeTimers();
  let signal;
  api.campusMap.mockImplementation(s => { signal = s; return new Promise(() => {}); });
  const { result, unmount } = renderHook(() => useLiveCampusMap());
  await act(() => result.current.refresh());
  expect(api.campusMap).toHaveBeenCalledTimes(1);
  unmount();
  expect(signal.aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

test("invalid coordinates, duplicate IDs and open polygon rings cannot replace a valid layout", () => {
  const feature = { type: "Feature", id: "way/1", properties: {}, geometry: { type: "Polygon", coordinates: [[[82,17],[82.1,17],[82.1,17.1],[82,17.1]]] } };
  expect(() => prepareCampusLayout({ ...campusLayout, features: [feature] })).toThrow();
  expect(() => prepareCampusLayout({ ...campusLayout, features: [campusLayout.features[0], campusLayout.features[0]] })).toThrow();
  expect(() => prepareCampusLayout({ ...campusLayout, features: [{ ...feature, geometry: { type: "Point", coordinates: [82,NaN] } }] })).toThrow();
});

test("master-list canteens remain searchable without guessed locations or duplicate directory records", () => {
  const entries = withCampusCatalog([{ _id: "db-pencil", name: "Pencil Canteen", type: "shop" }]);
  expect(entries.filter(place => place.name === "Pencil Canteen")).toHaveLength(1);
  const resolved = resolveMapPlaces(entries);
  expect(resolved.find(place => place._id === "db-pencil").mappedOsmId).toBeTruthy();
  expect(resolved.find(place => place.name === "P2 Canteen").latitude).toBeNull();
  expect(resolved.find(place => place.name === "Satya Canteen").latitude).toBeNull();
});

test("live GPS requires opt-in, updates movement, and stops on request and unmount", () => {
  let success;
  const watchPosition = jest.fn(fn => { success = fn; return 7; });
  const clearWatch = jest.fn();
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition, clearWatch } });
  const { result, unmount } = renderHook(() => useLiveGeolocation());
  expect(watchPosition).not.toHaveBeenCalled();
  act(() => result.current.locate());
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.09, longitude: 82.067, accuracy: 10 } }));
  expect(result.current.tracking).toBe(true);
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.091, longitude: 82.068, accuracy: 12 } }));
  expect(result.current.location.latitude).toBe(17.091);
  act(() => result.current.stop());
  expect(clearWatch).toHaveBeenCalledWith(7);
  expect(result.current.location).toBeNull();
  act(() => success({ timestamp: Date.now(), coords: { latitude: 1, longitude: 2 } }));
  expect(result.current.location).toBeNull();
  act(() => result.current.locate());
  unmount();
  expect(clearWatch).toHaveBeenCalledTimes(2);
});

test("GPS permission errors and expired positions clear tracking and location", () => {
  jest.useFakeTimers();
  let success, failure;
  const clearWatch = jest.fn();
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition: (ok, fail) => { success = ok; failure = fail; return 9; }, clearWatch } });
  const { result } = renderHook(() => useLiveGeolocation());
  act(() => result.current.locate());
  act(() => failure({ code: 1 }));
  expect(result.current.error).toContain("permission was denied");
  act(() => result.current.locate());
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.09, longitude: 82.067, accuracy: 10 } }));
  act(() => jest.advanceTimersByTime(120000));
  expect(result.current.location).toBeNull();
  expect(result.current.tracking).toBe(false);
  expect(result.current.error).toContain("out of date");
});

test("a temporary GPS signal loss hides the stale dot and recovers on the next fix", () => {
  let success, failure;
  const clearWatch = jest.fn();
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { watchPosition: (ok, fail) => { success = ok; failure = fail; return 4; }, clearWatch } });
  const { result } = renderHook(() => useLiveGeolocation());
  act(() => result.current.locate());
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.09, longitude: 82.067, accuracy: 10 } }));
  act(() => failure({ code: 2 }));
  expect(result.current.location).toBeNull();
  expect(result.current.tracking).toBe(true);
  expect(clearWatch).not.toHaveBeenCalled();
  act(() => success({ timestamp: Date.now(), coords: { latitude: 17.091, longitude: 82.068, accuracy: 12 } }));
  expect(result.current.location.latitude).toBe(17.091);
  expect(result.current.error).toBeNull();
});

test("temporary high accuracy failure falls back to a lower-power location fix and keeps the watch", () => {
  let watchSuccess, watchFailure, fallbackSuccess;
  const getCurrentPosition = jest.fn(ok => { fallbackSuccess = ok; });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
    watchPosition: (ok, fail) => { watchSuccess = ok; watchFailure = fail; return 11; },
    clearWatch: jest.fn(), getCurrentPosition,
  } });
  const { result } = renderHook(() => useLiveGeolocation());
  act(() => result.current.locate());
  act(() => watchFailure({ code: 3 }));
  expect(getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ enableHighAccuracy: false }));
  act(() => fallbackSuccess({ timestamp: Date.now(), coords: { latitude: 17.09, longitude: 82.067, accuracy: 100 } }));
  expect(result.current.location.accuracy).toBe(100);
  expect(result.current.tracking).toBe(true);
  act(() => watchSuccess({ timestamp: Date.now(), coords: { latitude: 17.091, longitude: 82.068, accuracy: 10 } }));
  expect(result.current.location.accuracy).toBe(10);
});
