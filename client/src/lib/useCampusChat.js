import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
export function useCampusChat(initial = []) {
  const initialRef = useRef(initial);
  const [messages, setMessages] = useState(initial),
    [loading, setLoading] = useState(false);
  const request = useRef(null),
    mounted = useRef(true),
    busy = useRef(false),
    previousSource = useRef(null),
    serviceContext = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
      request.current = null;
      busy.current = false;
    };
  }, []);
  const send = useCallback(
    async (question) => {
      const text = question.trim();
      if (!text || text.length > 1000 || busy.current) return;
      const source = previousSource.current;
      const pronoun = /\b(?:it|its|that place|this place|them|their)\b/;
      const followUp = pronoun.test(text) ||
        /\b(?:get|go) there\b/i.test(text) ||
        /^(?:(?:and )?(?:what (?:are|is) (?:the )?)?(?:hours|timings?|opening hours|closing time|location|price|schedule|address|directions))[?.! ]*$/i.test(text);
      const subject = source && {
        Faculty: "faculty",
        Department: "department",
        BusRoute: "bus route",
        Event: "event",
        PointOfInterest: source.path === "/hostels" ? "hostel" : source.path === "/canteen" ? "shop" : "",
      }[source.type];
      const message = followUp && source && !text.toLowerCase().includes(source.label.toLowerCase())
        ? `${text} — ${subject || ""} ${source.label}`.trim()
        : text;
      const requestText = message.length <= 1000 ? message : text;
      previousSource.current = null;
      const activeServiceContext = serviceContext.current;
      serviceContext.current = null;
      busy.current = true;
      setLoading(true);
      setMessages((previous) => [...previous, { role: "user", text }]);
      const controller = new AbortController();
      request.current = controller;
      const timeout = setTimeout(() => controller.abort(), 18000);
      try {
        const result = await api.sendChatMessage(
          requestText,
          true,
          controller.signal,
          activeServiceContext || undefined,
        );
        if (!mounted.current || request.current !== controller) return;
        if (result.service) {
          serviceContext.current = {
            activeService: result.service,
            ...(result.awaitingStep ? { awaitingStep: result.awaitingStep } : {}),
          };
        } else if (result.status === "answered") {
          serviceContext.current = null;
        }
        if (result.status === "answered" && result.sources?.length === 1)
          previousSource.current = result.sources[0];
        if (mounted.current)
          setMessages((previous) => [
            ...previous,
            {
              role: "answer",
              text: result.answer,
              status: result.status,
              providerStatus: result.providerStatus,
              notices: result.notices || [],
              sources: result.sources || [],
              plan: result.plan || null,
              service: result.service || null,
              serviceName: result.serviceName || null,
              steps: result.steps || [],
              destination: result.destination || null,
              awaitingStep: result.awaitingStep || null,
              followUpPrompt: result.followUpPrompt || null,
              clarificationOptions: result.clarificationOptions || [],
              retryable: result.retryable,
              question: requestText,
              escalated: result.escalated,
            },
          ]);
      } catch (error) {
        if (mounted.current && request.current === controller)
          setMessages((previous) => [
            ...previous,
            {
              role: "answer",
              text:
                error.status === 429
                  ? "The campus assistant is busy. Wait a moment, then retry."
                  : controller.signal.aborted
                    ? "The campus assistant timed out. Please retry."
                    : "The campus service is unavailable. Please retry or browse the directories.",
              status: "unavailable",
              sources: [],
              retryable:
                !error.status || error.status === 429 || error.status >= 500,
              question: requestText,
            },
          ]);
      } finally {
        clearTimeout(timeout);
        if (request.current === controller) {
          request.current = null;
          busy.current = false;
          if (mounted.current) setLoading(false);
        }
      }
    },
    [],
  );
  const reset = useCallback(() => {
    request.current?.abort();
    request.current = null;
    previousSource.current = null;
    serviceContext.current = null;
    busy.current = false;
    setLoading(false);
    setMessages(initialRef.current);
  }, []);
  return { messages, loading, send, reset };
}
