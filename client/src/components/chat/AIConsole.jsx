import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Sparkles, Send, Mic, Paperclip, ArrowRight, RotateCcw, Building2, BookOpen, CalendarDays, Bus } from "lucide-react";
import { useCampusChat } from "../../lib/useCampusChat.js";
import ChatEvidence, { evidenceCard } from "./ChatEvidence.jsx";
import ServiceCard from "./ServiceCard.jsx";
import { default as ResultCard } from "./resultCards.jsx";
import AIOrb from "./AIOrb.jsx";
import chatbotLogo from "../../assets/chatbot-logo.png";
import { useToast } from "../../app/providers/ToastContext.jsx";

const SUGGESTIONS = [
  { label: "Academic Buildings", hint: "Locate blocks & labs", q: "List academic buildings", icon: Building2 },
  { label: "Central Library", hint: "Hours & location", q: "Where is the library?", icon: BookOpen },
  { label: "Today's Events", hint: "Campus schedule", q: "What events are happening today?", icon: CalendarDays },
  { label: "Bus Routes", hint: "Stops & timings", q: "Which bus routes are active?", icon: Bus },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function AIConsole({ data }) {
  const navigate = useNavigate();
  const { toast } = useToast() || {};
  const {
    messages: history,
    loading,
    send: sendRequest,
    reset,
  } = useCampusChat();
  const messages = history.map((message) => ({
    ...message,
    card: evidenceCard(message, data),
  }));
  const [input, setInput] = useState("");

  const inputRef = useRef(null);
  const convoRef = useRef(null);

  useEffect(() => {
    convoRef.current?.scrollTo?.({
      top: convoRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, loading]);

  async function send(text) {
    const trimmed = (text ?? input ?? "").trim();
    if (!trimmed || loading) return;
    setInput("");
    await sendRequest(trimmed);
  }

  const goToMap = (poi) => {
    const target = poi?._id || poi?.block || poi?.name;
    navigate(target ? `/map?route=${encodeURIComponent(String(target))}` : "/map");
  };
  const goToServiceMap = (dest) =>
    navigate(
      dest?.navigationPath ||
        (dest?.poiId ? `/map?route=${encodeURIComponent(dest.poiId)}` : "/map"),
    );
  const goToInfo = (poi) =>
    navigate(poi?.type === "shop" ? "/canteen" : "/map");

  const showWelcome = messages.length === 0;

  return (
    <div className={`ai-hero ${showWelcome ? "" : "ai-hero-chatting"}`}>
      <div className="ai-hero-head">
        <span className="ai-avatar" style={{ width: 40, height: 40 }}>
          <img src={chatbotLogo} alt="AIKYA AI" className="chatbot-logo-img" />
        </span>
        <div>
          <div className="ai-hero-title">AIKYA AI</div>
          <div className="muted" style={{ fontSize: 11.5 }}>
            Campus Intelligence Assistant
          </div>
        </div>
        <div className="ai-hero-actions">
          <span className="live-pill">
            <span className="pulse-dot" />{" "}
            {loading ? "Checking records" : "Campus record search"}
          </span>
          {!showWelcome && (
            <button
              type="button"
              className="ai-head-btn"
              onClick={reset}
              title="New chat"
              aria-label="New chat"
            >
              <RotateCcw size={14} />
              <span>New chat</span>
            </button>
          )}
        </div>
      </div>

      <div className="ai-hero-body">
        {showWelcome && <AIOrb size={128} />}

        <AnimatePresence mode="wait">
          {showWelcome ? (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4 }}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div className="ai-greet">{greeting()}</div>
              <p className="ai-sub">Ask about campus buildings, bus routes, departments, or events.</p>
              <div className="pill-row">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    className="pill-chip"
                    onClick={() => send(s.q)}
                  >
                    <span className="pill-chip-ic"><s.icon size={15} /></span>
                    <span className="pill-chip-text">
                      <strong>{s.label}</strong>
                      <small>{s.hint}</small>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="convo"
              ref={convoRef}
              className="convo"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  className={`convo-item ${m.role === "user" ? "is-user" : "is-ai"}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  {m.role === "user" ? (
                    <div className="msg msg-user">{m.text}</div>
                  ) : (
                    <div className="msg-ai-row">
                      <span className="ai-mini-avatar" aria-hidden="true">
                        <Sparkles size={13} />
                      </span>
                      <div className="msg-ai-content">
                        <div className="msg msg-ai">{m.text}</div>
                        {m.service && (
                          <ServiceCard
                            message={m}
                            onStartNavigation={goToServiceMap}
                            onQuickReply={send}
                            loading={loading}
                          />
                        )}
                        <ChatEvidence
                          message={m}
                          onRetry={send}
                          onClarify={send}
                          loading={loading}
                        />
                        {m.card && (
                          <ResultCard
                            kind={m.card.kind}
                            item={m.card.item}
                            onNavigate={(item, info) =>
                              info ? goToInfo(item) : goToMap(item)
                            }
                          />
                        )}
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
              {loading && (
                <div className="ai-thinking" role="status" aria-live="polite">
                  <span className="ai-mini-avatar" aria-hidden="true">
                    <Sparkles size={13} />
                  </span>
                  <span className="ai-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  AIKYA is answering…
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="console">
        <form
          className="console-field"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask anything about your campus…"
            aria-label="Ask AIKYA AI"
            maxLength={1000}
          />
          <button
            type="button"
            className="console-btn"
            title="Voice input (coming soon)"
            onClick={() => toast?.("Voice input is coming soon.", "info")}
          >
            <Mic size={16} />
          </button>
          <button
            type="button"
            className="console-btn"
            title="Attach (coming soon)"
            onClick={() => toast?.("Attachments are coming soon.", "info")}
          >
            <Paperclip size={16} />
          </button>
          <button
            type="submit"
            className="console-send"
            disabled={loading || !input.trim()}
            aria-label="Send message"
          >
            {loading ? (
              <Sparkles size={18} />
            ) : (
              <Send size={17} style={{ marginLeft: 1 }} />
            )}
          </button>
        </form>
        <div className="console-meta">
          <span>Data source: Campus records</span>
          <span>·</span>
          <span>
            <ArrowRight size={11} /> Enter to send
          </span>
        </div>
      </div>
    </div>
  );
}
