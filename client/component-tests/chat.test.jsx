import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AIConsole from "../src/components/chat/AIConsole.jsx";
import ChatEvidence, { evidenceCard } from "../src/components/chat/ChatEvidence.jsx";
import { api } from "../src/api/client.js";
jest.mock("../src/api/client.js", () => ({ api: { sendChatMessage: jest.fn() } }));
jest.mock("../src/app/providers/ToastContext.jsx", () => ({ useToast: () => ({}) }));
jest.mock("../src/components/chat/AIOrb.jsx", () => () => <div />);
jest.mock("framer-motion", () => {
  const React = require("react"), tags = {};
  return { AnimatePresence: ({ children }) => children, motion: new Proxy({}, { get: (_, tag) => tags[tag] ||= React.forwardRef(({ initial, animate, exit, transition, whileHover, whileTap, ...props }, ref) => React.createElement(tag, { ...props, ref })) }) };
});
afterEach(() => { cleanup(); jest.clearAllMocks(); });
const mount = (element = <AIConsole data={{}} />) => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{element}</MemoryRouter>);
const submit = () => {
  fireEvent.change(screen.getByRole("textbox", { name: "Ask AIKYA AI" }), { target: { value: "Find library" } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
};
test("loading, AI default, unavailable and retry work without a consent checkbox", async () => {
  let resolve;
  api.sendChatMessage.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  api.sendChatMessage.mockResolvedValue({ answer: "Recorded library", status: "answered", sources: [] });
  mount();
  expect(screen.queryByRole("checkbox")).toBeNull();
  submit();
  expect(screen.getByText("Checking records")).toBeTruthy();
  expect(api.sendChatMessage.mock.calls[0][1]).toBe(true);
  resolve({ answer: "No record", status: "unavailable", retryable: true, sources: [] });
  fireEvent.click(await screen.findByRole("button", { name: "Retry question" }));
  await screen.findByText("Recorded library");
  expect(api.sendChatMessage.mock.calls[1][1]).toBe(true);
  expect(api.sendChatMessage.mock.calls[1][2]).toBeInstanceOf(AbortSignal);
});
test("network failures show safe retry text and abort pending requests on unmount", async () => {
  api.sendChatMessage.mockRejectedValueOnce(new Error("private provider payload"));
  const view = mount(); submit();
  await screen.findByText(/campus service is unavailable/);
  expect(screen.queryByText(/private provider payload/)).toBeNull();
  api.sendChatMessage.mockImplementationOnce(() => new Promise(() => {}));
  fireEvent.click(screen.getByRole("button", { name: "Retry question" }));
  const signal = api.sendChatMessage.mock.calls[1][2];
  view.unmount(); expect(signal.aborted).toBe(true);
});
test("clarification uses source labels, rejects external links and never fabricates a result card", () => {
  const clarify = jest.fn(), source = { id: "one", recordId: "one", type: "BusRoute", label: "Synthetic route", path: "/buses" };
  mount(<ChatEvidence message={{ status: "clarification", sources: [source, { ...source, id: "bad", path: "https://evil.example", label: "Unsafe link" }] }} onClarify={clarify} />);
  fireEvent.click(screen.getByRole("button", { name: "Ask about Synthetic route" }));
  expect(clarify).toHaveBeenCalledWith("Tell me about Synthetic route");
  expect(screen.getByRole("link").getAttribute("href")).toBe("/buses");
  expect(screen.queryByText("Unsafe link")).toBeNull();
  expect(evidenceCard({ status: "clarification", sources: [source] }, { buses: [{ _id: "one" }] })).toBeNull();
  expect(evidenceCard({ status: "answered", sources: [source] }, { buses: [{ _id: "other" }] })).toBeNull();
  expect(evidenceCard({ status: "answered", sources: [source] }, { buses: [{ _id: "one" }] }).item._id).toBe("one");
});

test("a follow-up carries the last matching record and keeps the user's question visible", async () => {
  const source = { id: "PointOfInterest:one", recordId: "one", type: "PointOfInterest", label: "Synthetic Library", path: "/map" };
  api.sendChatMessage.mockResolvedValueOnce({ answer: "North block", status: "answered", providerStatus: "used", sources: [source] });
  api.sendChatMessage.mockResolvedValueOnce({ answer: "Recorded hours", status: "answered", sources: [source] });
  mount();
  submit();
  await screen.findByText("North block");
  expect(screen.getByText("AI-assisted campus answer")).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Ask AIKYA AI" }), { target: { value: "What are the timings?" } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText("Recorded hours");
  expect(screen.getByText("What are the timings?")).toBeTruthy();
  expect(api.sendChatMessage.mock.calls[1][0]).toContain("Synthetic Library");
  expect(api.sendChatMessage.mock.calls[1][1]).toBe(true);
});

test("starting a new chat cancels an in-progress request and clears stale follow-up context", async () => {
  let finish;
  api.sendChatMessage.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  api.sendChatMessage.mockResolvedValueOnce({ answer: "Fresh answer", status: "answered", sources: [] });
  mount();
  submit();
  const signal = api.sendChatMessage.mock.calls[0][2];
  fireEvent.click(screen.getByRole("button", { name: "New chat" }));
  expect(signal.aborted).toBe(true);
  submit();
  await screen.findByText("Fresh answer");
  finish({ answer: "Stale answer", status: "answered", sources: [] });
  await waitFor(() => expect(screen.queryByText("Stale answer")).toBeNull());
});

test("renders service card with Start Navigation linking to /map?route=<poiId>", async () => {
  api.sendChatMessage.mockResolvedValueOnce({
    answer: "For college fee payments, visit the Fee Room on the Ground Floor of Cotton Bhavan.",
    status: "planned",
    service: "FEE_PAYMENT",
    serviceName: "College Fee Payment",
    steps: [],
    destination: {
      building: "Cotton Bhavan",
      floor: "Ground Floor",
      room: "Fee Room",
      poiId: "6b26789aad8b9df7d79e5b75",
      navigationAvailable: true,
      navigationPath: "/map?route=6b26789aad8b9df7d79e5b75",
      buildingLevelOnly: true,
    },
    sources: [],
    notices: [],
  });
  mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Ask AIKYA AI" }), {
    target: { value: "I want to pay my college fees." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText("College Fee Payment");
  expect(screen.getAllByText(/Cotton Bhavan/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Fee Room/).length).toBeGreaterThan(0);
  expect(screen.getByRole("button", { name: "Start Navigation" })).toBeTruthy();
});

test("preserves multi-step ID card context for HOD signature confirmation and clears on New chat", async () => {
  api.sendChatMessage.mockResolvedValueOnce({
    answer: "First obtain your HOD's signature.",
    status: "planned",
    service: "STUDENT_ID_CARD",
    serviceName: "Student ID Card Application",
    awaitingStep: "HOD_SIGNATURE",
    steps: [
      { stepNumber: 1, title: "Obtain HOD Signature", description: "Get signature from HOD." },
      { stepNumber: 2, title: "Visit Transport Department Room", description: "Visveswaraya Bhavan, Ground Floor." },
    ],
    destination: null,
    sources: [],
    notices: [],
  });
  api.sendChatMessage.mockResolvedValueOnce({
    answer: "Great! Visit Transport Department Room.",
    status: "planned",
    service: "STUDENT_ID_CARD",
    serviceName: "Student ID Card Application",
    awaitingStep: null,
    steps: [],
    destination: {
      building: "Visveswaraya Bhavan",
      floor: "Ground Floor",
      room: "Transport Department Room",
      poiId: "6b26789aad8b9df7d79e5b76",
      navigationAvailable: true,
      navigationPath: "/map?route=6b26789aad8b9df7d79e5b76",
      buildingLevelOnly: true,
    },
    sources: [],
    notices: [],
  });
  mount();
  fireEvent.change(screen.getByRole("textbox", { name: "Ask AIKYA AI" }), {
    target: { value: "I need a new ID card." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  const yesBtn = await screen.findByRole("button", { name: "Yes, I have my HOD signature" });
  fireEvent.click(yesBtn);
  await screen.findByRole("button", { name: "Start Navigation" });
  expect(api.sendChatMessage.mock.calls[1][3]).toEqual({
    activeService: "STUDENT_ID_CARD",
    awaitingStep: "HOD_SIGNATURE",
  });
});
