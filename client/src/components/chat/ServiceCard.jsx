import { Building2, CheckCircle2, DoorOpen, Layers, Navigation } from "lucide-react";

export default function ServiceCard({
  message,
  onStartNavigation,
  onQuickReply,
  loading,
}) {
  if (!message?.service) return null;

  const {
    serviceName,
    steps = [],
    destination,
    awaitingStep,
    clarificationOptions = [],
  } = message;

  const hasCardBody =
    steps.length > 0 ||
    Boolean(destination) ||
    clarificationOptions.length > 0 ||
    awaitingStep === "HOD_SIGNATURE";

  if (!hasCardBody) return null;

  return (
    <div
      className="service-card"
      role="region"
      aria-label={serviceName || "Campus service details"}
    >
      <div className="service-card-head">
        <span className="service-card-badge">
          {steps.length > 1 ? `${steps.length}-Step Procedure` : "Campus Service"}
        </span>
        {serviceName && <strong className="service-card-title">{serviceName}</strong>}
      </div>

      {steps.length > 0 && (
        <ol className="service-steps" aria-label="Procedure steps">
          {steps.map((step) => (
            <li
              key={step.stepNumber}
              className={`service-step${step.completed ? " is-done" : ""}`}
            >
              <span className="service-step-num" aria-hidden="true">
                {step.completed ? <CheckCircle2 size={14} /> : step.stepNumber}
              </span>
              <div className="service-step-body">
                <div className="service-step-title">{step.title}</div>
                <div className="service-step-desc">{step.description}</div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {destination && (
        <div className="service-dest" aria-label="Destination details">
          <div className="service-dest-row">
            <Building2 size={14} aria-hidden="true" />
            <span>
              <strong>Building:</strong> {destination.building}
            </span>
          </div>
          {destination.floor && (
            <div className="service-dest-row">
              <Layers size={14} aria-hidden="true" />
              <span>
                <strong>Floor:</strong> {destination.floor}
              </span>
            </div>
          )}
          {destination.room && (
            <div className="service-dest-row">
              <DoorOpen size={14} aria-hidden="true" />
              <span>
                <strong>Room:</strong> {destination.room}
              </span>
            </div>
          )}
          {destination.buildingLevelOnly && (
            <p className="service-dest-note">
              Map navigation routes to {destination.building}; indoor room-level
              coordinates are not available.
            </p>
          )}
        </div>
      )}

      {awaitingStep === "HOD_SIGNATURE" && onQuickReply && (
        <div className="service-quick-actions">
          <button
            type="button"
            className="btn btn-soft service-quick-btn"
            disabled={loading}
            onClick={() => onQuickReply("Yes, I have already obtained my HOD signature.")}
          >
            Yes, I have my HOD signature
          </button>
          <button
            type="button"
            className="btn btn-soft service-quick-btn"
            disabled={loading}
            onClick={() => onQuickReply("No, I have not obtained it yet.")}
          >
            Not yet
          </button>
        </div>
      )}

      {clarificationOptions.length > 0 && onQuickReply && (
        <div className="service-quick-actions">
          {clarificationOptions.map((opt) => (
            <button
              key={opt.label}
              type="button"
              className="btn btn-soft service-quick-btn"
              disabled={loading}
              onClick={() => onQuickReply(opt.query)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {destination && (
        <div className="service-card-actions">
          {destination.navigationAvailable && destination.poiId ? (
            <button
              type="button"
              className="btn btn-primary service-nav-btn"
              onClick={() => onStartNavigation?.(destination)}
            >
              <Navigation size={15} />
              Start Navigation
            </button>
          ) : (
            <p className="service-dest-unavailable" role="status">
              Navigation is not currently available for this destination on the campus map.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
