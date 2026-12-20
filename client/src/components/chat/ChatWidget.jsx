import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Send, X, Sparkles, RotateCcw } from "lucide-react";
import chatbotLogo from "../../assets/chatbot-logo.png";
import { useCampusChat } from "../../lib/useCampusChat.js";
import ChatEvidence, { evidenceCard } from "./ChatEvidence.jsx";
import { useUniverse } from "../../lib/useUniverse.js";
import { default as SharedResultCard } from "./resultCards.jsx";

const STARTERS = [
  "📚 Find the library",
  "🍔 List food options",
  "👨‍🏫 Find faculty",
  "🚌 List bus routes",
];

export default function ChatWidget() {
  const navigate = useNavigate();
  const { data } = useUniverse();
  const [open, setOpen] = useState(false);
  const {
    messages: history,
    loading,
    send: sendRequest,
    reset,
  } = useCampusChat([
    {
      role: "assistant",
      text: "Hey! Where are you headed? Ask me anything about this campus — buildings, food, faculty, buses…",
    },
  ]);
  const [input, setInput] = useState("");
  const messages = history.map((message) => ({
    ...message,
    card: evidenceCard(message, data),
  }));
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo?.(0, scrollRef.current.scrollHeight);
  }, [messages, open, loading]);

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setInput("");
    await sendRequest(trimmed);
  }

  const goTo = (poi, info) => {
    if (info && poi?.type === "shop") return navigate("/canteen");
    const target = poi?._id || poi?.block || poi?.name;
    navigate(target ? `/map?route=${encodeURIComponent(String(target))}` : "/map");
  };

  return (
    <>
      <button
        className={`ai-fab ${open ? "is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-label="Open AIKYA AI"
      >
        {open ? <X size={22} /> : <img src={chatbotLogo} alt="AIKYA AI" className="chatbot-logo-fab" />}
        <span className="ai-status" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="ai-panel"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            <div className="ai-panel-head">
              <div className="ai-avatar">
                <img src={chatbotLogo} alt="AIKYA AI" className="chatbot-logo-img" />
              </div>
              <div className="ai-panel-head-text">
                <strong
                  style={{ fontFamily: "var(--font-display)", fontSize: 15 }}
                >
                  AIKYA AI
                </strong>
                <div className="ai-panel-subtitle">
                  <span className="pulse-dot" />
                  <span>{loading ? "Checking records…" : "Campus Intelligence"}</span>
                </div>
              </div>
              <div className="ai-panel-head-actions">
                {messages.length > 1 && (
                  <button
                    type="button"
                    className="ai-icon-btn"
                    onClick={reset}
                    title="New chat"
                    aria-label="New chat"
                  >
                    <RotateCcw size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="ai-icon-btn"
                  onClick={() => setOpen(false)}
                  title="Close chat"
                  aria-label="Close chat"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="ai-panel-messages" ref={scrollRef}>
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ai-bubble user">
                    {m.text}
                  </div>
                ) : (
                  <div key={i} className="ai-msg-row">
                    <span className="ai-mini-avatar" aria-hidden="true">
                      <Sparkles size={12} />
                    </span>
                    <div className="ai-msg-stack">
                      <div className="ai-bubble assistant">{m.text}</div>
                      {m.role !== "assistant" && (
                        <>
                          <ChatEvidence
                            message={m}
                            onRetry={sendMessage}
                            onClarify={sendMessage}
                            loading={loading}
                          />
                          {m.card && (
                            <SharedResultCard
                              kind={m.card.kind}
                              item={m.card.item}
                              onNavigate={(item, info) => goTo(item, info)}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ),
              )}
              {loading && (
                <div className="ai-thinking" role="status" aria-live="polite">
                  <span className="ai-mini-avatar" aria-hidden="true">
                    <Sparkles size={12} />
                  </span>
                  <span className="ai-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  AIKYA is thinking…
                </div>
              )}
            </div>

            {messages.length === 1 && (
              <div className="ai-suggestions">
                {STARTERS.map((q) => (
                  <button
                    key={q}
                    className="ai-suggestion"
                    onClick={() => sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div className="ai-panel-dock">
              <form
                className="ai-panel-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  aria-label="Ask campus assistant"
                  maxLength={1000}
                  placeholder="Ask anything about the campus…"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Send"
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
