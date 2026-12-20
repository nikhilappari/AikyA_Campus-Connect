import { Link } from "react-router-dom";
export function evidenceCard(message, data = {}) {
  if (message.status !== "answered" || message.sources?.length !== 1)
    return null;
  const source = message.sources[0];
  const key = {
    Faculty: "faculty",
    Department: "departments",
    PointOfInterest: "pois",
    BusRoute: "buses",
    Event: "events",
  }[source.type];
  const item = (data[key] || []).find(
    (record) => record._id === source.recordId,
  );
  if (!item) return null;
  const kind =
    source.type === "Faculty"
      ? "faculty"
      : source.type === "BusRoute"
        ? "bus"
        : source.type === "Event"
          ? "event"
          : source.type === "Department"
            ? "location"
            : item.type === "shop"
              ? "food"
              : item.type === "hostel"
                ? "hostel"
                : "location";
  return { kind, item };
}
export function ExternalAIConsent({ checked, onChange, disabled }) {
  return (
    <label className={`chat-consent ${checked ? "is-checked" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
      />
      <span>
        Use optional external AI for this question and public records. Personal
        faculty/hostel questions stay local. Do not include private information.
      </span>
    </label>
  );
}
const SAFE_PATH = /^\/(?:faculty|departments|buses|events|canteen|hostels|map(?:\/indoor\/[a-z0-9-]+|\?poi=[a-f0-9]{24}|\?route=[a-zA-Z0-9%:._-]+)?)$/;

export default function ChatEvidence({ message, onRetry, onClarify, loading }) {
  const safeSources = (message.sources || []).filter((source) =>
    SAFE_PATH.test(source.path || ""),
  );
  const plan = message.plan && Array.isArray(message.plan.steps) ? message.plan : null;
  const planDestination =
    plan?.destination && SAFE_PATH.test(plan.destination.path || "")
      ? plan.destination
      : null;
  const hasContent =
    Boolean(plan) ||
    message.providerStatus === "used" ||
    message.status === "unavailable" ||
    (message.notices && message.notices.length > 0) ||
    safeSources.length > 0 ||
    message.retryable ||
    message.escalated;
  if (!hasContent) return null;
  return (
    <div className="chat-evidence">
      {plan && (
        <div className="agent-plan" aria-label={plan.title || "Action plan"}>
          {plan.title && <div className="agent-plan-title">{plan.title}</div>}
          <ol className="agent-plan-steps">
            {plan.steps.map((item, idx) => {
              const stepPath = item.path && SAFE_PATH.test(item.path) ? item.path : null;
              return (
                <li key={item.step || idx}>
                  <span className="agent-step-num">{item.step || idx + 1}</span>
                  <span className="agent-step-body">
                    <span>{item.text}</span>
                    {stepPath && (
                      <Link className="agent-step-link" to={stepPath}>
                        {item.actionLabel || "Open"} →
                      </Link>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          {planDestination && (
            <Link className="agent-nav-btn" to={planDestination.path}>
              <span>Navigate: {planDestination.label}</span>
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      )}
      {message.providerStatus === "used" && (
        <p className="chat-evidence-notice">AI-assisted campus answer</p>
      )}
      {message.status === "unavailable" && (
        <p className="chat-evidence-status" role="status">
          Requested information or service is unavailable.
        </p>
      )}
      {(message.notices || []).map((notice, index) => (
        <p className="chat-evidence-notice" key={index}>
          {notice}
        </p>
      ))}
      {!!safeSources.length && (
        <div className="chat-sources" aria-label="Campus answer sources">
          <strong className="chat-sources-title">
            {message.status === "clarification"
              ? "Choose a matching record"
              : "Campus record sources"}
          </strong>
          <ul className="chat-source-list">
            {safeSources.map((source) => (
              <li key={source.id} className="chat-source-item">
                <Link className="chat-source-chip" to={source.path}>
                  {source.label}
                </Link>
                {message.status === "clarification" && (
                  <button
                    className="btn btn-soft chat-clarify-btn"
                    disabled={loading}
                    onClick={() => onClarify(`Tell me about ${source.label}`)}
                  >
                    Ask about {source.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {message.retryable && (
        <button
          className="btn btn-soft chat-retry-btn"
          onClick={() => onRetry(message.question)}
          disabled={loading}
        >
          Retry question
        </button>
      )}
      {message.escalated && (
        <p className="chat-evidence-notice">
          No automatic referral was sent. Check the relevant campus directory
          for confirmed contact information.
        </p>
      )}
    </div>
  );
}
