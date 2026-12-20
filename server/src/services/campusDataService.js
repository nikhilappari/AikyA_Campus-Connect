const { serialize, fields } = require("./publicData");
const {
  safeText,
  sensitiveQuestion,
  MAX_FACTS,
  MAX_CONTEXT_BYTES,
  bounded,
} = require("./chatPolicy");
const MODELS = {
  Department: require("../models/Department"),
  Faculty: require("../models/Faculty"),
  PointOfInterest: require("../models/PointOfInterest"),
  BusRoute: require("../models/BusRoute"),
  Event: require("../models/Event"),
};
const GROUPS = {
  faculty: [
    "faculty",
    "faculties",
    "teachers",
    "teacher",
    "professor",
    "lecturer",
    "cabin",
    "prof",
    "mentor",
  ],
  food: [
    "food",
    "eat",
    "lunch",
    "breakfast",
    "dinner",
    "restaurant",
    "restaurants",
    "hungry",
    "canteen",
    "canteens",
    "shop",
    "shops",
    "menu",
    "price",
    "stock",
    "tea",
    "coffee",
    "xerox",
    "photocopy",
    "stationery",
    "notebook",
    "pen",
    "pencil",
    "paper",
    "printing",
    "print",
    "snack",
  ],
  hostel: ["hostel", "warden", "dorm", "vacancy", "vacant", "accommodation"],
  transport: ["bus", "buses", "route", "routes", "transport", "shuttle", "driver"],
  departments: [
    "department",
    "departments",
    "dept",
    "cse",
    "ece",
    "eee",
    "mechanical",
    "civil",
    "labs",
    "hod",
    "aiml",
    "bca",
    "mca",
    "mba",
    "pharmacy",
  ],
  library: ["library", "libraries", "reading", "study", "studying"],
  office: [
    "office",
    "admission",
    "administration",
    "examination",
    "fee",
    "medical",
    "bank",
    "placement",
    "accounts",
  ],
  events: ["event", "events", "hackathon", "fest", "workshop", "seminar"],
  places: ["where", "location", "building", "buildings", "block", "blocks", "directions", "classroom", "classrooms"],
  access: ["allowed", "restriction", "policy", "access"],
};
const tokenize = (value) =>
  String(value)
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];
const STOP = new Set([
  "where",
  "what",
  "when",
  "who",
  "how",
  "is",
  "are",
  "the",
  "a",
  "an",
  "at",
  "in",
  "on",
  "of",
  "to",
  "for",
  "please",
  "find",
  "check",
  "happening",
  "happen",
  "get",
  "go",
  "near",
  "nearby",
  "want",
  "need",
  "take",
  "there",
  "does",
  "from",
  "via",
  "i",
  "and",
  "which",
  "option",
  "options",
  "compare",
  "time",
  "cost",
  "head",
  "much",
  "many",
  "number",
  "count",
  "could",
  "would",
  "should",
  "am",
  "not",
  "join",
  "do",
  "did",
  "buy",
  "its",
  "it",
  "them",
  "this",
  "that",
  "their",
  "they",
  "aditya",
  "university",
  "college",
  "aikya",
  "close",
  "closing",
  "opening",
  "timing",
  "schedule",
  "schedules",
  "tell",
  "me",
  "about",
  "my",
  "can",
  "you",
  "any",
  "all",
  "list",
  "show",
  "today",
  "tomorrow",
  "yesterday",
  "pay",
  "help",
  "reach",
  "whats",
  "now",
  "available",
  "availability",
  "presence",
  "present",
  "open",
  "hours",
  "timings",
  "free",
  "room",
  "campus",
  "academic",
  ...Object.values(GROUPS).flat(),
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
]);
[
  "cse",
  "aiml",
  "bca",
  "mca",
  "mba",
  "pharmacy",
  "ece",
  "eee",
  "mechanical",
  "civil",
  "xerox",
  "photocopy",
  "stationery",
  "notebook",
  "pen",
  "pencil",
  "paper",
  "printing",
  "print",
  "tea",
  "coffee",
  "admission",
  "administration",
  "examination",
  "medical",
  "bank",
  "placement",
  "fee",
  "accounts",
].forEach((term) => STOP.delete(term));
const QUESTION_ALIASES = {
  admissions: "admission",
  admin: "administration",
  administrative: "administration",
  exam: "examination",
  exams: "examination",
  fees: "fee",
  photocopies: "photocopy",
  photocopying: "photocopy",
  printouts: "print",
  printing: "print",
  stationary: "stationery",
};
const questionTokens = (question) => tokenize(question).map((token) => QUESTION_ALIASES[token] || token);

function detectIntents(question) {
  const tokens = new Set(questionTokens(question));
  if (/\bhead of (?:the )?department\b/i.test(question)) tokens.add("hod");
  if (/\bIT\b/.test(question)) tokens.add("department");
  return Object.entries(GROUPS)
    .filter(([, words]) => words.some((word) => tokens.has(word)))
    .map(([name]) => name);
}
const SEARCH = {
  Department: ["name", "code", "block"],
  Faculty: ["name", "departmentName", "block", "cabin"],
  PointOfInterest: ["name", "block", "area", "items.name", "items.keywords", "allocation.branches", "description"],
  BusRoute: ["routeNumber", "routeDescription", "stops.name"],
  Event: ["title", "venue", "department"],
};
function searchableText(record, field) {
  const parts = field.split(".");
  return parts.reduce(
    (values, part) => values.flatMap((value) => value?.[part] ?? []),
    [record],
  ).join(" ");
}
const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
async function publicCollection(Model, { filter = {}, limit = 8 } = {}) {
  const projection = [
    ...fields[Model.modelName],
    ...(Model.modelName === "Faculty"
      ? ["timetable", "teachingWindows", "timetableUpdatedAt"]
      : []),
    ...(Model.modelName === "PointOfInterest"
      ? ["category", "shopVerification", "openingSchedule"]
      : []),
  ].filter(
    (field) =>
      ![
        "email",
        "driverName",
        "driverContact",
        "contact",
        "warden",
        "totalRooms",
        "vacantRooms",
      ].includes(field),
  );
  const records = await Model.find(filter)
    .select(projection.join(" "))
    .sort({ _id: 1 })
    .limit(Math.min(8, limit))
    .maxTimeMS(1200)
    .lean();
  const output = [];
  for (const record of records) {
    try {
      const result = serialize(Model.modelName, record);
      for (const key of [
        "email",
        "passwordHash",
        "timetable",
        "teachingWindows",
        "driverName",
        "driverContact",
        "contact",
        "warden",
        "totalRooms",
        "vacantRooms",
      ])
        delete result[key];
      output.push(result);
    } catch {
      /* Corrupt records are omitted, never inserted into a provider prompt. */
    }
  }
  return output;
}
function collectionsFor(intents) {
  const result = new Set();
  if (intents.includes("faculty")) result.add("Faculty");
  if (intents.includes("transport")) result.add("BusRoute");
  if (intents.includes("events")) result.add("Event");
  if (intents.includes("departments") && !intents.includes("faculty"))
    result.add("Department");
  if (
    intents.some((name) =>
      ["food", "hostel", "library", "office", "access"].includes(name),
    )
  )
    result.add("PointOfInterest");
  if (!result.size && intents.includes("places")) {
    result.add("PointOfInterest");
    result.add("Department");
  }
  return result.size ? [...result] : Object.keys(MODELS);
}
function sourceFor(type, record) {
  const recordId = String(record._id || "");
  const label = safeText(
    type === "BusRoute"
      ? `Route ${record.routeNumber}`
      : record.name || record.title,
    120,
  );
  if (!/^[a-f0-9]{24}$/.test(recordId) || !label) return null;
  const path =
    type === "Faculty"
      ? "/faculty"
      : type === "Department"
        ? "/departments"
        : type === "BusRoute"
          ? "/buses"
          : type === "Event"
            ? "/events"
            : record.type === "shop"
              ? "/canteen"
              : record.type === "hostel"
                ? "/hostels"
                : `/map?poi=${recordId}`;
  return { id: `${type}:${recordId}`, recordId, type, label, path };
}
function recordFacts(type, record, source, question) {
  const facts = [];
  function add(key, value, prefix = "Recorded", personal = false) {
    const text = safeText(value, 420);
    if (!text) return;
    const rendered = `${prefix}: ${text}`;
    facts.push({
      id: `${source.id}:${key}`,
      sourceId: source.id,
      label: source.label,
      text: rendered,
      externalAllowed:
        !personal &&
        !["Faculty"].includes(type) &&
        !(type === "PointOfInterest" && record.type === "hostel") &&
        !sensitiveQuestion(`${source.label} ${rendered}`),
    });
  }
  const location = [
    record.block,
    record.floor,
    type === "Faculty" ? record.cabin : null,
  ]
    .map((value) => safeText(value, 100))
    .filter(Boolean)
    .join(", ");
  add(
    "location",
    location,
    "Recorded location (unverified unless officially confirmed)",
    type === "Faculty",
  );
  if (type === "Faculty") {
    add("department", record.departmentName, "Department", true);
    add("designation", record.designation, "Directory designation", true);
    const days = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];
    const day =
      days.find((day) => tokenize(question).includes(day.toLowerCase())) ||
      record.availability?.day;
    const availability = record.availability?.byDay?.[day];
    if (availability)
      add(
        "timetable",
        `${day}: ${(availability.freeTime || []).slice(0, 5).join(", ") || "No published timetable gap"}. Calculated ${record.availability.calculatedAt}. Physical presence is not tracked.`,
        "Timetable only",
        true,
      );
  } else if (type === "Department") {
    add("code", record.code, "Department code");
    if (/\b(?:hod|head of (?:the )?department)\b/i.test(question)) {
      add("hod", record.hod, "Recorded head of department", true);
    }
    add(
      "hours",
      record.officeHours,
      "Recorded office hours (not live or independently verified)",
    );
    add(
      "labs",
      (record.labs || [])
        .slice(0, 5)
        .map((value) => safeText(value, 80))
        .filter(Boolean)
        .join(", "),
      "Recorded labs",
    );
  } else if (type === "BusRoute") {
    add("route", record.routeDescription, "Recorded route");
    add(
      "schedule",
      [
        record.departureTime && `Departs ${record.departureTime}`,
        record.returnTime && `Returns ${record.returnTime}`,
      ]
        .filter(Boolean)
        .join("; "),
      "Recorded schedule; not live tracking",
    );
    add(
      "stops",
      (record.stops || [])
        .slice(0, 6)
        .map((stop) =>
          [safeText(stop.name, 60), safeText(stop.time, 30)]
            .filter(Boolean)
            .join(" "),
        )
        .filter(Boolean)
        .join("; "),
      "Scheduled stops; not an ETA",
    );
  } else if (type === "Event") {
    add(
      "event",
      [record.date, record.startTime, record.endTime, record.venue]
        .map((value) => safeText(value, 100))
        .filter(Boolean)
        .join("; "),
      "Recorded event schedule (confirm changes)",
    );
  } else {
    add("type", record.type === "shop" && record.category && record.category !== "unclassified" ? record.category : record.type, "Place category");
    if (record.description) add("description", record.description, "Recorded description");
    if (record.type === "block") {
      add("branches", (record.allocation?.branches || []).join(", "), "Recorded branch allocation (confirm with campus)");
    }
    add(
      "hours",
      record.openHours,
      "Recorded hours (not verified open/closed status)",
    );
    if (record.type === "shop") {
      const query = questionTokens(question);
      const items = record.items || [];
      const productMatches = items.filter((item) =>
        tokenize([item.name, ...(item.keywords || [])].join(" ")).some(
          (token) => query.some((term) => !STOP.has(term) && token.startsWith(term)),
        ),
      );
      const relevantItems = (productMatches.length ? productMatches : items).slice(0, 3);
      for (const [index, item] of relevantItems.entries()) {
        const name = safeText(item.name, 80);
        if (!name) continue;
        const rawPrice = typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0
          ? String(item.price)
          : item.price;
        const displayPrice = safeText(rawPrice, 80);
        const price = displayPrice && /^\d+(\.\d+)?$/.test(displayPrice)
          ? `₹${displayPrice}`
          : displayPrice;
        const fresh =
          item.stock?.confirmation === "recent_report" &&
          new Date(item.stock.expiresAt) > new Date();
        add(
          `item${index}`,
          `${name}${price ? `; recorded price ${price}` : "; price unavailable"}; ${fresh ? `reported ${item.stock.reportedStatus}` : "availability unconfirmed"}; price updated ${item.pricing?.lastUpdatedAt || "unknown"}; stock updated ${item.stock?.lastUpdatedAt || "unknown"}. ${record.dataStatus === "verified_listing" ? "Listing verified" : "Demo / unverified listing"}; confirm price and stock with shop.`,
          "Listing report",
        );
      }
    }
  }
  if (!facts.length)
    add(
      "directory",
      source.label,
      "Directory record only; further details unavailable",
      type === "Faculty",
    );
  return facts;
}
function createCampusDataService({ models = MODELS } = {}) {
  async function retrieveCampusContext(question, { signal } = {}) {
    const intents = detectIntents(question),
      terms = [
        ...new Set(
          questionTokens(question).filter(
            (token) =>
              (token === "it" && /\bIT\b/.test(question)) ||
              (!STOP.has(token) && (token.length > 1 || /[0-9]/.test(token) || intents.includes("transport"))),
          ),
        ),
      ].slice(0, 6);
    if (!terms.length && intents.includes("departments") && /\b(?:how many|number of|count)\b/i.test(question)) {
      const count = await bounded(
        () => models.Department.countDocuments({}, { maxTimeMS: 1200 }),
        2500,
        signal,
        "RETRIEVAL_TIMEOUT",
      );
      return { intents, departmentCount: count, context: { facts: [], sources: [], clarification: false, notices: [] } };
    }
    const names = /\b(?:academic (?:buildings?|blocks?)|classrooms?)\b/i.test(question) && intents.every((intent) => intent === "places")
      ? ["PointOfInterest"]
      : collectionsFor(intents);
    const fetched = await bounded(
      () =>
        Promise.all(
          names.map(async (name) => {
            const filter = {};
            if (name === "Event" && /\b(?:today|tomorrow|yesterday)\b/i.test(question)) {
              const offset = /\btomorrow\b/i.test(question) ? 1 : /\byesterday\b/i.test(question) ? -1 : 0;
              filter.date = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date(Date.now() + offset * 86400000));
            }
            if (name === "PointOfInterest") {
              const types = [
                ...new Set([
                  ...(intents.includes("food") ? ["shop"] : []),
                  ...(intents.includes("hostel") ? ["hostel"] : []),
                  ...(intents.includes("library") ? ["library"] : []),
                  ...(intents.includes("office") ? ["office", "service", "block"] : []),
                  ...(/\b(?:academic|classroom|classrooms|buildings|blocks)\b/i.test(question) ? ["block"] : []),
                ]),
              ];
              if (types.length === 1) filter.type = types[0];
              else if (types.length)
                filter.$and = [{ $or: types.map((type) => ({ type })) }];
            }
            if (name === "PointOfInterest" && !terms.length && /\b(?:eat|food|lunch|breakfast|dinner|restaurant|restaurants|hungry|canteen|canteens)\b/i.test(question)) {
              filter.$or = [
                { category: "food" },
                { "items.category": { $in: ["food", "beverage"] } },
                { name: { $regex: "canteen|food|cafe|cafeteria|bakery|restaurant", $options: "i" } },
              ];
            }
            if (terms.length)
              filter.$or = terms.flatMap((term) =>
                SEARCH[name].map((field) => ({
                  [field]: { $regex: `\\b${escaped(term)}`, $options: "i" },
                })),
              );
            // Unknown questions never trigger an unfiltered complete snapshot.
            if (!terms.length && (!intents.length || (intents.length === 1 && intents[0] === "places" && !/\b(?:building|buildings|block|blocks|classroom|classrooms)\b/i.test(question)))) return [];
            return (
              await publicCollection(models[name], { filter, limit: 8 })
            ).map((record) => ({ type: name, record }));
          }),
        ),
      2500,
      signal,
      "RETRIEVAL_TIMEOUT",
    );
    const ranked = fetched
      .flat()
      .map(({ type, record }) => {
        const source = sourceFor(type, record);
        if (!source) return null;
        const haystack = tokenize(
          [
            source.label,
            ...SEARCH[type].map((field) => searchableText(record, field)),
          ]
            .filter(Boolean)
            .join(" "),
        );
        const score = terms.filter((term) =>
          haystack.some((token) => token.startsWith(term)),
        ).length;
        const exact =
          source.label.length > 2 &&
          question.toLowerCase().includes(source.label.toLowerCase());
        try {
          return {
            type,
            record,
            source,
            score: score + (exact ? 100 : 0),
            facts: recordFacts(type, record, source, question),
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .filter((item) => !terms.length || item.score > 0)
      .sort(
        (a, b) => b.score - a.score || a.source.id.localeCompare(b.source.id),
      );
    const best = ranked[0]?.score;
    const candidates = ranked.filter((item) => item.score === best).slice(0, 8);
    const listRequest = /\b(?:list|all|options|compare|any|events|buses|routes|buildings|departments|shops|canteens|hostels)\b/i.test(question) ||
      (!terms.length && intents.includes("food")) ||
      (!terms.length && intents.includes("transport")) ||
      (intents.includes("food") && /\b(?:price|cost|stock|much)\b/i.test(question));
    const clarification = candidates.length > 1 && !listRequest;
    const chosen = clarification
      ? candidates
      : best >= 100
        ? candidates
        : candidates.slice(0, listRequest ? 8 : 4);
    const context = { facts: [], sources: [], clarification, notices: [] };
    if (
      /\b(?:present|presence|vacancy|vacant|live|right now)\b/i.test(
        question,
      ) ||
      ((intents.includes("transport") || intents.includes("faculty")) && /\bnow\b/i.test(question))
    )
      context.notices.push(
        "Physical presence, private vacancy and live bus positions are not available through this assistant. Use the relevant directory or authorized Bus Live Tracking when enabled.",
      );
    const requestedFact = /\b(?:hod|head of (?:the )?department)\b/i.test(question)
      ? "hod"
      : intents.includes("faculty") && /\b(?:available|availability|free|timetable|schedule)\b/i.test(question)
        ? "timetable"
      : /\b(?:departure|depart|return|schedule|scheduled|time|timings?)\b/i.test(question) && intents.includes("transport")
        ? "schedule"
        : /\b(?:hours|timings?|opening|closing|open|close)\b/i.test(question)
          ? "hours"
          : /\b(?:price|cost|stock|much)\b/i.test(question)
            ? "item"
            : /\b(?:where|location|directions)\b/i.test(question)
              ? "location"
              : null;
    for (const item of chosen) {
      if (context.facts.length >= MAX_FACTS) break;
      context.sources.push(item.source);
      const focused = requestedFact && item.facts.filter((fact) => {
        const key = fact.id.split(":").at(-1);
        return key.startsWith(requestedFact) ||
          (requestedFact === "location" && key === "description" && intents.includes("office"));
      });
      const facts = listRequest && !terms.length
        ? (focused?.length ? focused : item.facts).slice(0, 1)
        : focused?.length && !clarification ? focused : item.facts;
      for (const fact of facts) {
        if (context.facts.length >= MAX_FACTS) break;
        context.facts.push(fact);
        if (Buffer.byteLength(JSON.stringify(context)) > MAX_CONTEXT_BYTES) {
          context.facts.pop();
          break;
        }
      }
      if (!context.facts.some((fact) => fact.sourceId === item.source.id))
        context.sources.pop();
    }
    if (intents.includes("events") && /\b(?:today|tomorrow|yesterday)\b/i.test(question) &&
        !context.sources.some((source) => source.type === "Event")) {
      const day = question.match(/\b(?:today|tomorrow|yesterday)\b/i)[0].toLowerCase();
      context.notices.push(`No events are listed for ${day} in the campus records. Check the events directory for other dates.`);
    }
    if (listRequest && chosen.length === 8)
      context.notices.push("Showing up to eight matching campus records. Open the directory for the complete list.");
    const requested = /\b(price|cost|fee)\b/i.test(question)
      ? "item"
      : /\b(timing|timings|hours)\b/i.test(question)
        ? "hours"
        : null;
    if (
      requested &&
      !context.facts.some((fact) => fact.id.includes(`:${requested}`))
    )
      context.notices.push(
        "The requested price or timing information is not currently available in the retrieved records.",
      );
    while (Buffer.byteLength(JSON.stringify(context)) > MAX_CONTEXT_BYTES) {
      context.facts.pop();
    }
    context.sources = context.sources.filter((source) =>
      context.facts.some((fact) => fact.sourceId === source.id),
    );
    context.clarification = context.clarification && context.sources.length > 1;
    if (listRequest && context.sources.length > 1) {
      const positions = new Map();
      context.facts = context.facts.map((fact) => {
        const position = positions.get(fact.sourceId) || 0;
        positions.set(fact.sourceId, position + 1);
        return { fact, position };
      }).sort((a, b) => a.position - b.position).map(({ fact }) => fact);
    }
    if (!context.facts.length && /\b(?:where|find|get|buy|pay)\b/i.test(question)) {
      const stationery = terms.some((term) => ["pen", "pencil", "paper"].includes(term));
      const fees = terms.includes("fee");
      if (stationery || fees) {
        const fallback = await retrieveCampusContext(
          stationery ? "Where is the stationery shop?" : "Where is the administration office?",
          { signal },
        );
        if (fallback.context.facts.length) {
          fallback.context.facts = fallback.context.facts.map((fact) => ({ ...fact, externalAllowed: false }));
          fallback.context.notices.push(stationery
            ? "The requested item is not listed in the campus records. Ask the stationery shop to confirm availability."
            : "The campus records do not confirm where fees are paid. Ask the administration office to confirm.");
          return fallback;
        }
      }
    }
    return { intents, context };
  }
  return { retrieveCampusContext };
}
module.exports = {
  ...createCampusDataService(),
  createCampusDataService,
  detectIntents,
  publicCollection,
};
