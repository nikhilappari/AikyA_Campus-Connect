// Institutional procedures & direct Bhavan navigation lookup for the AIKYA Agent.
// Add new college procedures or bhavan aliases here as the institution provides them.

const BHAVANS = [
  {
    id: "cotton-bhavan",
    name: "Cotton Bhavan",
    aliases: ["cotton bhavan", "cotton block", "cotton"],
    indoorPath: "/map/indoor/cotton-bhavan",
    summary: "Cotton Bhavan houses Management, Accounts, Fee Room, and Office on the Ground Floor (U-shaped layout), with classrooms across upper levels.",
    highlights: ["Ground Floor: Fee Room (right wing)", "Ground Floor: Accounts & Office", "Ground Floor: Management"],
  },
  {
    id: "visveswaraya-bhavan",
    name: "Visveswaraya Bhavan",
    aliases: [
      "visveswaraya bhavan",
      "visvesvaraya bhavan",
      "visweshara bhavan",
      "visweswaraya",
      "visvesvaraya",
      "visweshara",
      "vishweshwara",
      "vishveshwaraya",
    ],
    indoorPath: "/map/indoor/visveswaraya-bhavan",
    summary: "Visveswaraya Bhavan houses the Transport Dept Room (ID card applications), Fee counter, and Pro VC Cabin on the Ground Floor.",
    highlights: ["Ground Floor: Transport Dept (ID card apply)", "Ground Floor: Fee counter", "Ground Floor: Pro VC Cabin"],
  },
  {
    id: "bhaskara-bhavan",
    name: "Bhaskara Bhavan",
    aliases: ["bhaskara bhavan", "bhaskara"],
    indoorPath: "/map/indoor/bhaskara-bhavan",
    summary: "Academic bhavan with classrooms, halls, and facilities across Ground + 3 floors.",
    highlights: ["Ground + 3 floors", "Indoor floor plan available"],
  },
  {
    id: "bill-gates-bhavan",
    name: "Bill Gates Bhavan",
    aliases: ["bill gates bhavan", "billgates bhavan", "bill gates", "billgates"],
    indoorPath: "/map/indoor/bill-gates-bhavan",
    summary: "Academic bhavan featuring classrooms, halls, and AZIVIKA Cabin.",
    highlights: ["Ground + 3 floors", "Indoor floor plan available"],
  },
  {
    id: "kl-rao-bhavan",
    name: "KL Rao Bhavan",
    aliases: ["kl rao bhavan", "kl roa bhavan", "kl rao", "kl roa", "klrao"],
    indoorPath: "/map/indoor/kl-rao-bhavan",
    summary: "Academic bhavan with classrooms, halls, and student facilities across Ground + 3 floors.",
    highlights: ["Ground + 3 floors", "Indoor floor plan available"],
  },
  {
    id: "ratan-tata-bhavan",
    name: "Ratan Tata Bhavan",
    aliases: ["ratan tata bhavan", "ratan tata", "ratantata"],
    indoorPath: "/map/indoor/ratan-tata-bhavan",
    summary: "Academic bhavan with Seminar Hall, Examination Center, Fee counter, Labs, and classrooms.",
    highlights: ["Ground Floor: Examination Center & Seminar Hall", "Ground Floor: Fee & Office", "Ground + 3 floors"],
  },
  {
    id: "dott",
    name: "DOTT",
    aliases: ["dott", "dott building", "dott block"],
    indoorPath: "/map/indoor/dott",
    summary: "Campus building with halls and facilities across floors.",
    highlights: ["Indoor floor plan available"],
  },
  {
    id: "ramanujan-bhavan",
    name: "Ramanujan Bhavan",
    aliases: ["ramanujan bhavan", "ramanujan"],
    indoorPath: "/map",
    summary: "Academic building on the Aditya University campus map.",
    highlights: ["View location on the campus map"],
  },
  {
    id: "newton-bhavan",
    name: "Newton Bhavan",
    aliases: ["newton bhavan", "newton"],
    indoorPath: "/map",
    summary: "Academic building on the Aditya University campus map.",
    highlights: ["View location on the campus map"],
  },
  {
    id: "james-watt-bhavan",
    name: "James Watt Bhavan",
    aliases: ["james watt bhavan", "james watt", "jameswatt"],
    indoorPath: "/map",
    summary: "Academic building on the Aditya University campus map.",
    highlights: ["View location on the campus map"],
  },
];

const PROCEDURES = [
  {
    id: "fee-payment",
    title: "Fee Payment Plan",
    keywords: [
      /\bfee\s*(?:pay(?:ment)?|counter|room|office|desk|receipt|challan|structure|submit|submission)\b/i,
      /\bpay\s+(?:my\s+|the\s+|college\s+|tuition\s+|semester\s+|exam\s+|hostel\s+)?fees?\b/i,
      /\bwhere\s+(?:to|can\s+i|do\s+i)\s+pay\s+fees?\b/i,
    ],
    answer: "To complete your fee payment, head directly to the Fee Room on the Ground Floor of Cotton Bhavan (right wing).",
    facts: [
      "Fee payments are processed at the Fee Room located on the Ground Floor (right wing) of Cotton Bhavan.",
      "Carry your student roll number and payment details/receipt before visiting the counter.",
    ],
    steps: [
      { step: 1, text: "Keep your roll number and required payment details/receipt ready." },
      { step: 2, text: "Head to Cotton Bhavan — Ground Floor.", actionLabel: "Open floor map", path: "/map/indoor/cotton-bhavan" },
      { step: 3, text: "Visit the Fee Room on the right wing of the ground floor to complete your fee payment and collect your receipt." },
    ],
    destination: {
      label: "Cotton Bhavan · Fee Room (Ground Floor)",
      path: "/map?route=Cotton%20Bhavan",
      indoorPath: "/map/indoor/cotton-bhavan",
    },
  },
  {
    id: "id-card-apply",
    title: "ID Card Application Plan",
    keywords: [
      /\bid\s*card\b/i,
      /\bidentity\s*card\b/i,
      /\b(?:apply|request|get|new|lost|duplicate|replace)\b.*\bid\b/i,
    ],
    answer: "To apply for a student ID card, first get your respective Department HOD's signature, then go to the Transport Dept Room on the Ground Floor of Visveswaraya Bhavan.",
    facts: [
      "ID card applications are submitted at the Transport Dept Room on the Ground Floor of Visveswaraya Bhavan.",
      "Prerequisite: the student must first obtain the signature of their respective Department HOD before visiting the Transport Dept Room.",
    ],
    steps: [
      { step: 1, text: "Fill out your student ID card application with your roll number and details." },
      { step: 2, text: "First, visit your Department HOD and get their signature on the application form.", actionLabel: "View Departments", path: "/departments" },
      { step: 3, text: "After getting the HOD signature, go to Visveswaraya Bhavan — Ground Floor.", actionLabel: "Open floor map", path: "/map/indoor/visveswaraya-bhavan" },
      { step: 4, text: "Submit the signed application at the Transport Dept Room on the ground floor." },
    ],
    destination: {
      label: "Visveswaraya Bhavan · Transport Dept (Ground Floor)",
      path: "/map?route=Visveswaraya%20Bhavan",
      indoorPath: "/map/indoor/visveswaraya-bhavan",
    },
  },
];

function normalize(text) {
  return String(text || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findBhavan(message) {
  const norm = normalize(message);
  if (!norm) return null;
  for (const bhavan of BHAVANS) {
    for (const alias of bhavan.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(norm)) {
        return bhavan;
      }
    }
  }
  return null;
}

function findProcedure(message) {
  const text = String(message || "").trim();
  if (!text) return null;
  return PROCEDURES.find((proc) => proc.keywords.some((rx) => rx.test(text))) || null;
}

function matchAgentKnowledge(message) {
  const proc = findProcedure(message);
  if (proc) {
    return {
      kind: "procedure",
      id: proc.id,
      answer: proc.answer,
      facts: proc.facts,
      plan: {
        title: proc.title,
        steps: proc.steps,
        destination: proc.destination,
      },
    };
  }
  const bhavan = findBhavan(message);
  if (bhavan) {
    return {
      kind: "bhavan",
      id: bhavan.id,
      answer: bhavan.summary,
      facts: [bhavan.summary, ...bhavan.highlights],
      plan: {
        title: bhavan.name,
        steps: bhavan.highlights.map((text, index) => ({ step: index + 1, text })),
        destination: {
          label: `Navigate to ${bhavan.name}`,
          path: `/map?route=${encodeURIComponent(bhavan.name)}`,
          indoorPath: bhavan.indoorPath,
        },
      },
    };
  }
  return null;
}

module.exports = {
  BHAVANS,
  PROCEDURES,
  findBhavan,
  findProcedure,
  matchAgentKnowledge,
};
