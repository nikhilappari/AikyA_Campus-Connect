const { safeText } = require("./chatPolicy");

const VERIFIED_SERVICES = {
  FEE_PAYMENT: {
    id: "FEE_PAYMENT",
    name: "College Fee Payment",
    building: "Cotton Bhavan",
    floor: "Ground Floor",
    room: "Fee Room",
    answer:
      "For college fee payments, visit the Fee Room on the Ground Floor of Cotton Bhavan.",
    steps: [],
  },
  ACCOUNTING_LOAN_PAYMENT: {
    id: "ACCOUNTING_LOAN_PAYMENT",
    name: "Accounting & Loan Payments",
    building: "Cotton Bhavan",
    floor: "Ground Floor",
    room: "Accounting Room",
    answer:
      "For loan payments and accounting-related matters, visit the Accounting Room on the Ground Floor of Cotton Bhavan.",
    steps: [],
  },
  OFFICE_PHONE_AND_CERTIFICATES: {
    id: "OFFICE_PHONE_AND_CERTIFICATES",
    name: "Phone Number Change & Certificate Collection",
    building: "Cotton Bhavan",
    floor: "Ground Floor",
    room: "Office Room",
    answer:
      "For registered phone number changes and certificate collection, visit the Office Room on the Ground Floor of Cotton Bhavan.",
    steps: [],
  },
  STUDENT_ID_CARD: {
    id: "STUDENT_ID_CARD",
    name: "Student ID Card Application",
    building: "Visvesvaraya Bhavan",
    floor: "Ground Floor",
    room: "Transport Department Room",
    steps: [
      {
        stepNumber: 1,
        title: "Obtain HOD Signature",
        description:
          "First, obtain your HOD's signature from your respective Head of Department. Note: your HOD's office location is not currently available in the campus database.",
      },
      {
        stepNumber: 2,
        title: "Visit Transport Department Room",
        description:
          "After obtaining your HOD's signature, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
      },
    ],
  },
  TRANSPORT_DEPARTMENT: {
    id: "TRANSPORT_DEPARTMENT",
    name: "Transport Department",
    building: "Visvesvaraya Bhavan",
    floor: "Ground Floor",
    room: "Transport Department Room",
    answer:
      "The Transport Department Room is on the Ground Floor of Visveswaraya Bhavan. (Note: if you are applying for a student ID card, you must obtain your HOD's signature first.)",
    steps: [],
  },
};

function hasNegation(text) {
  return /\b(?:no|not|nope|haven't|have not|hasn't|has not|didn't|did not|don't|do not|never|without|yet)\b/i.test(
    text,
  );
}

function hasConfirmation(text) {
  return (
    !hasNegation(text) &&
    /\b(?:yes|yeah|yep|yup|already|got it|got my|obtained|signed|done|completed|finished|have it|i have|i did|took it)\b/i.test(
      text,
    )
  );
}

function isSimpleYes(text) {
  return /^(?:yes|yeah|yep|yup|sure|ok|okay|done|already|got it|i have|i did|signed)[.! ]*$/i.test(
    text.trim(),
  );
}

function isSimpleNo(text) {
  return /^(?:no|nope|not yet|not really|haven't|have not|i haven't|i have not)[.! ]*$/i.test(
    text.trim(),
  );
}

function isFeePaymentQuery(text) {
  const mentionsFee = /\b(?:fee|fees|tuition|semester fee|exam fee|college fee)\b/i.test(
    text,
  );
  const mentionsLoanOrAccounting = /\b(?:loan|loans|accounting|accountant|accounts)\b/i.test(
    text,
  );
  return mentionsFee && !mentionsLoanOrAccounting;
}

function isLoanOrAccountingQuery(text) {
  return /\b(?:loan|loans|accounting|accountant|accounts room|accounts section|accounts office|accounts department)\b/i.test(
    text,
  );
}

function isAmbiguousPaymentQuery(text) {
  return (
    /\b(?:pay|payment|payments)\b/i.test(text) &&
    !/\b(?:fee|fees|tuition|loan|loans|accounting|accountant|accounts|bus|canteen|food|shop|hostel)\b/i.test(
      text,
    )
  );
}

function isPhoneChangeQuery(text) {
  const hasPhoneWord = /\b(?:phone|mobile|contact|registered)\b/i.test(text);
  const hasNumberWord = /\b(?:number|no|num)\b/i.test(text);
  const hasChangeIntent = /\b(?:change|update|modify|correct|edit|new|replace|wrong)\b/i.test(
    text,
  );
  return hasPhoneWord && hasNumberWord && hasChangeIntent;
}

function isCertificateCollectionQuery(text) {
  if (!/\bcertificate(?:s)?\b/i.test(text)) return false;
  return /\b(?:collect|collection|pick\s*up|pickup|ready|receive|take)\b/i.test(
    text,
  );
}

function isCertificateApplicationQuery(text) {
  if (!/\bcertificate(?:s)?\b/i.test(text)) return false;
  if (isCertificateCollectionQuery(text)) return false;
  return /\b(?:apply|application|request|issue|approve|approval|bonafide|transfer|study|new|get|need|want|obtain)\b/i.test(
    text,
  );
}

function isStudentIdCardQuery(text) {
  return (
    /\b(?:student\s+id|id\s+card|identity\s+card|replacement\s+id|lost\s+(?:my\s+)?id|new\s+id)\b/i.test(
      text,
    ) || /\b(?:hod\s+signature|signature\s+from\s+(?:my\s+)?hod)\b/i.test(text)
  );
}

function isTransportDepartmentQuery(text) {
  return (
    /\btransport\s+(?:department|dept|office|room)\b/i.test(text) &&
    !isStudentIdCardQuery(text)
  );
}

function normalizeBuildingKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bvisveswaraya\b/g, "visvesvaraya")
    .replace(/\bbhasakara\b/g, "bhaskara")
    .replace(/\bkl\s*rao\b/g, "kl rao")
    .replace(/\s+/g, "");
}

const BUILDING_ALIASES = [
  { canonical: "Cotton Bhavan", aliases: ["cotton bhavan", "cotton"] },
  { canonical: "Visvesvaraya Bhavan", aliases: ["visvesvaraya bhavan", "visveswaraya bhavan", "visvesvaraya", "visveswaraya"] },
  { canonical: "Bhaskara Bhavan", aliases: ["bhaskara bhavan", "bhasakara bhavan", "bhaskara", "bhasakara"] },
  { canonical: "James Watt Bhavan", aliases: ["james watt bhavan", "james watt"] },
  { canonical: "Ramanujan Bhavan", aliases: ["ramanujan bhavan", "ramanujan"] },
  { canonical: "K.L. Rao Bhavan", aliases: ["kl rao bhavan", "k.l. rao bhavan", "kl rao", "k.l. rao"] },
  { canonical: "Ratan Tata Bhavan", aliases: ["ratan tata bhavan", "ratan tata"] },
  { canonical: "Bill Gates Bhavan", aliases: ["bill gates bhavan", "bill gates"] },
  { canonical: "C.V. Raman Bhavan", aliases: ["cv raman bhavan", "c.v. raman bhavan", "cv raman"] },
  { canonical: "Newton Bhavan", aliases: ["newton bhavan", "newton"] },
];

const DEPARTMENT_BUILDINGS = [
  { code: "AIML", name: "Artificial Intelligence & Machine Learning", building: "Bhaskara Bhavan", patterns: [/\baiml\b/i, /\bai\s*(?:&|and)\s*ml\b/i, /\bartificial intelligence (?:&|and) machine learning\b/i] },
  { code: "CSE", name: "Computer Science & Engineering", building: "James Watt Bhavan", patterns: [/\bcse\b/i, /\bcomputer science(?:\s*(?:&|and)\s*engineering)?\b/i] },
  { code: "PHA", name: "School of Pharmacy", building: "Ramanujan Bhavan", patterns: [/\bpharmacy\b/i, /\bschool of pharmacy\b/i] },
  { code: "MCA", name: "Computer Applications (MCA)", building: "K.L. Rao Bhavan", patterns: [/\bmca\b/i, /\bmaster of computer applications\b/i] },
  { code: "AG", name: "Agricultural Engineering", building: "Ratan Tata Bhavan", patterns: [/\bagricultural(?:\s+engineering)?\b/i, /\bagri\b/i] },
  { code: "PET", name: "Petroleum Technology", building: "K.L. Rao Bhavan", patterns: [/\bpetroleum(?:\s+technology)?\b/i] },
  { code: "MIN", name: "Mining Engineering", building: "K.L. Rao Bhavan", patterns: [/\bmining(?:\s+engineering)?\b/i] },
  { code: "CE", name: "Civil Engineering", building: "K.L. Rao Bhavan", patterns: [/\bcivil(?:\s+engineering)?\b/i] },
  { code: "ME", name: "Mechanical Engineering", building: "Bill Gates Bhavan", patterns: [/\bmechanical(?:\s+engineering)?\b/i] },
  { code: "ECE", name: "Electronics & Communication Engineering", building: "Cotton Bhavan", patterns: [/\bece\b/i, /\belectronics (?:&|and) communication\b/i] },
  { code: "AI&DS", name: "Artificial Intelligence & Data Science", building: "Bill Gates Bhavan", patterns: [/\baids\b/i, /\bai\s*(?:&|and)\s*ds\b/i, /\bartificial intelligence (?:&|and) data science\b/i] },
];

async function resolveBuildingPoi(PointOfInterest, buildingName) {
  if (!PointOfInterest || !buildingName) return null;
  try {
    const targetKey = normalizeBuildingKey(buildingName);
    const docs = await PointOfInterest.find({})
      .select("_id name type block floor latitude longitude")
      .limit(100);
    const poi = Array.isArray(docs)
      ? docs.find((d) => normalizeBuildingKey(d.name) === targetKey)
      : null;
    if (!poi || !poi._id) return null;
    const recordId = String(poi._id);
    if (!/^[a-f0-9]{24}$/i.test(recordId)) return null;
    return {
      poiId: recordId,
      source: {
        id: `PointOfInterest:${recordId}`,
        recordId,
        type: "PointOfInterest",
        label: safeText(poi.name, 120) || buildingName,
        path: `/map?poi=${recordId}`,
      },
      navigationPath: `/map?route=${recordId}`,
    };
  } catch {
    // 10. Direct department-to-building navigation (e.g. "Where is AIML?", "CSE department")
    if (!/\b(?:faculty|teacher|professor|hod|head|lab|labs|timetable|schedule)\b/i.test(text)) {
      const deptMatch = DEPARTMENT_BUILDINGS.find((dept) =>
        dept.patterns.some((pattern) => pattern.test(text)),
      );
      if (deptMatch) {
        return buildDestinationResponse(
          {
            id: `DEPARTMENT_${deptMatch.code}`,
            name: `${deptMatch.name} (${deptMatch.code})`,
            building: deptMatch.building,
            floor: null,
            room: null,
          },
          PointOfInterest,
          {
            answer: `The ${deptMatch.name} (${deptMatch.code}) department is located in ${deptMatch.building}.`,
          },
        );
      }
    }

    // 11. Direct building name / alias navigation (e.g. "Cotton Bhavan", "bhasakara bhavan", "KL rao")
    const normalizedInput = text
      .toLowerCase()
      .replace(/[?!.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const buildingMatch = BUILDING_ALIASES.find((entry) =>
      entry.aliases.some(
        (alias) =>
          normalizedInput === alias ||
          new RegExp(`^(?:where is|navigate to|go to|take me to|find|locate|directions to)?\\s*${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?:building|block)?$`, "i").test(normalizedInput),
      ),
    );
    if (buildingMatch) {
      return buildDestinationResponse(
        {
          id: "BUILDING_NAVIGATION",
          name: buildingMatch.canonical,
          building: buildingMatch.canonical,
          floor: null,
          room: null,
        },
        PointOfInterest,
        {
          answer: `${buildingMatch.canonical} is a campus building. Click Start Navigation below to route to ${buildingMatch.canonical}.`,
        },
      );
    }

    return null;
  }
}

async function buildDestinationResponse(
  service,
  PointOfInterest,
  { answer, steps = [], awaitingStep = null, followUpPrompt = null } = {},
) {
  const resolved = await resolveBuildingPoi(PointOfInterest, service.building);
  const destination = {
    building: service.building,
    floor: service.floor,
    room: service.room,
    poiId: resolved ? resolved.poiId : null,
    navigationAvailable: Boolean(resolved),
    navigationPath: resolved ? resolved.navigationPath : null,
    buildingLevelOnly: true,
  };
  const notices = [
    resolved
      ? `Map navigation routes to ${service.building}; indoor room-level coordinates are not available.`
      : `Navigation is not currently available on the campus map for ${service.building}.`,
  ];
  return {
    answer: answer || service.answer,
    status: "planned",
    providerStatus: "local",
    service: service.id,
    serviceName: service.name,
    awaitingStep,
    followUpPrompt,
    steps,
    destination,
    retryable: false,
    escalated: false,
    sources: resolved ? [resolved.source] : [],
    notices,
  };
}

function createCampusServiceAgent({ PointOfInterest } = {}) {
  async function handleServiceQuery(message, { serviceContext } = {}) {
    const text = String(message || "").trim();
    if (!text) return null;

    // 1. Follow-up handling when awaiting HOD signature confirmation for Student ID Card
    if (
      serviceContext?.activeService === "STUDENT_ID_CARD" &&
      serviceContext?.awaitingStep === "HOD_SIGNATURE"
    ) {
      const mentionsHodOrId =
        /\b(?:hod|signature|signed|id\s*card)\b/i.test(text) ||
        isSimpleYes(text) ||
        isSimpleNo(text);
      if (mentionsHodOrId && !isFeePaymentQuery(text) && !isLoanOrAccountingQuery(text) && !isPhoneChangeQuery(text) && !isCertificateCollectionQuery(text)) {
        if (hasConfirmation(text) || isSimpleYes(text)) {
          return buildDestinationResponse(
            VERIFIED_SERVICES.STUDENT_ID_CARD,
            PointOfInterest,
            {
              answer:
                "Great! Now that you have your HOD's signature, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
              steps: [
                {
                  stepNumber: 1,
                  title: "Obtain HOD Signature",
                  description: "Completed — HOD signature obtained.",
                  completed: true,
                },
                {
                  stepNumber: 2,
                  title: "Visit Transport Department Room",
                  description:
                    "Visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
                  completed: false,
                },
              ],
            },
          );
        }
        return {
          answer:
            "Please complete Step 1 first: obtain your HOD's signature from your respective Head of Department. Note that your HOD's office location is not currently available in the campus database—please check with your department.\n\nOnce you have the signature, you can proceed to the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
          status: "planned",
          providerStatus: "local",
          service: VERIFIED_SERVICES.STUDENT_ID_CARD.id,
          serviceName: VERIFIED_SERVICES.STUDENT_ID_CARD.name,
          awaitingStep: "HOD_SIGNATURE",
          followUpPrompt: "Have you already obtained your HOD's signature?",
          steps: VERIFIED_SERVICES.STUDENT_ID_CARD.steps.map((s) => ({
            ...s,
            completed: false,
          })),
          destination: null,
          retryable: false,
          escalated: false,
          sources: [],
          notices: [
            "HOD office locations are not currently available in the campus database.",
          ],
        };
      }
    }

    // 2. Follow-up clarification for certificate collection vs application
    if (
      serviceContext?.activeService === "CERTIFICATE_CLARIFICATION" &&
      /\b(?:collect|collection|ready|pick\s*up|pickup)\b/i.test(text)
    ) {
      return buildDestinationResponse(
        VERIFIED_SERVICES.OFFICE_PHONE_AND_CERTIFICATES,
        PointOfInterest,
      );
    }

    // 3. Student ID Card Application (two-step procedure)
    if (isStudentIdCardQuery(text)) {
      const alreadyHasSignature =
        /\b(?:hod|signature)\b/i.test(text) && hasConfirmation(text);
      if (alreadyHasSignature) {
        return buildDestinationResponse(
          VERIFIED_SERVICES.STUDENT_ID_CARD,
          PointOfInterest,
          {
            answer:
              "Great! Since you have already obtained your HOD's signature, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
            steps: [
              {
                stepNumber: 1,
                title: "Obtain HOD Signature",
                description: "Completed — HOD signature obtained.",
                completed: true,
              },
              {
                stepNumber: 2,
                title: "Visit Transport Department Room",
                description:
                  "Visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
                completed: false,
              },
            ],
          },
        );
      }

      return {
        answer:
          "To apply for a student ID card, first obtain your HOD's signature. After that, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.\n\nHave you already obtained your HOD's signature?",
        status: "planned",
        providerStatus: "local",
        service: VERIFIED_SERVICES.STUDENT_ID_CARD.id,
        serviceName: VERIFIED_SERVICES.STUDENT_ID_CARD.name,
        awaitingStep: "HOD_SIGNATURE",
        followUpPrompt: "Have you already obtained your HOD's signature?",
        steps: VERIFIED_SERVICES.STUDENT_ID_CARD.steps.map((s) => ({
          ...s,
          completed: false,
        })),
        destination: null,
        retryable: false,
        escalated: false,
        sources: [],
        notices: [
          "HOD office locations are not currently available in the campus database.",
        ],
      };
    }

    // 4. Direct Transport Department location inquiry
    if (isTransportDepartmentQuery(text)) {
      return buildDestinationResponse(
        VERIFIED_SERVICES.TRANSPORT_DEPARTMENT,
        PointOfInterest,
      );
    }

    // 5. Accounting & Loan Payments (must be checked before Fee Payment)
    if (isLoanOrAccountingQuery(text)) {
      return buildDestinationResponse(
        VERIFIED_SERVICES.ACCOUNTING_LOAN_PAYMENT,
        PointOfInterest,
      );
    }

    // 6. College Fee Payment
    if (isFeePaymentQuery(text)) {
      return buildDestinationResponse(
        VERIFIED_SERVICES.FEE_PAYMENT,
        PointOfInterest,
      );
    }

    // 7. Ambiguous payment query
    if (isAmbiguousPaymentQuery(text)) {
      return {
        answer:
          "I can help with two payment offices in Cotton Bhavan. Are you looking to pay college/tuition fees, or make a loan/accounting payment?",
        status: "clarification",
        providerStatus: "local",
        service: "PAYMENT_CLARIFICATION",
        serviceName: "Payment Office Clarification",
        awaitingStep: null,
        clarificationOptions: [
          {
            label: "College / Tuition Fee (Fee Room)",
            query: "I want to pay my college fees",
          },
          {
            label: "Loan / Accounting Payment (Accounting Room)",
            query: "Where can I pay my loan?",
          },
        ],
        steps: [],
        destination: null,
        retryable: false,
        escalated: false,
        sources: [],
        notices: [],
      };
    }

    // 8. Phone Number Change & Certificate Collection
    if (isPhoneChangeQuery(text) || isCertificateCollectionQuery(text)) {
      return buildDestinationResponse(
        VERIFIED_SERVICES.OFFICE_PHONE_AND_CERTIFICATES,
        PointOfInterest,
      );
    }

    // 9. Certificate Application (do NOT conflate with certificate collection)
    if (isCertificateApplicationQuery(text)) {
      return {
        answer:
          "The campus database does not currently confirm where to apply for or approve a new certificate. Note that once a certificate is ready, certificate collection is handled at the Office Room on the Ground Floor of Cotton Bhavan. Are you looking to collect a ready certificate?",
        status: "unavailable",
        providerStatus: "local",
        service: "CERTIFICATE_CLARIFICATION",
        serviceName: "Certificate Inquiry",
        awaitingStep: null,
        clarificationOptions: [
          {
            label: "Yes, collect a ready certificate",
            query: "Where can I collect my certificate?",
          },
        ],
        steps: [],
        destination: null,
        retryable: false,
        escalated: true,
        sources: [],
        notices: [
          "Certificate application and approval offices are not confirmed in the campus database.",
        ],
      };
    }

    // 10. Direct department-to-building navigation (e.g. "Where is AIML?", "CSE department")
    if (!/\b(?:faculty|teacher|professor|hod|head|lab|labs|timetable|schedule)\b/i.test(text)) {
      const deptMatch = DEPARTMENT_BUILDINGS.find((dept) =>
        dept.patterns.some((pattern) => pattern.test(text)),
      );
      if (deptMatch) {
        return buildDestinationResponse(
          {
            id: `DEPARTMENT_${deptMatch.code}`,
            name: `${deptMatch.name} (${deptMatch.code})`,
            building: deptMatch.building,
            floor: null,
            room: null,
          },
          PointOfInterest,
          {
            answer: `The ${deptMatch.name} (${deptMatch.code}) department is located in ${deptMatch.building}.`,
          },
        );
      }
    }

    // 11. Direct building name / alias navigation (e.g. "Cotton Bhavan", "bhasakara bhavan", "KL rao")
    const normalizedInput = text
      .toLowerCase()
      .replace(/[?!.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const buildingMatch = BUILDING_ALIASES.find((entry) =>
      entry.aliases.some(
        (alias) =>
          normalizedInput === alias ||
          new RegExp(`^(?:where is|navigate to|go to|take me to|find|locate|directions to)?\\s*${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?:building|block)?$`, "i").test(normalizedInput),
      ),
    );
    if (buildingMatch) {
      return buildDestinationResponse(
        {
          id: "BUILDING_NAVIGATION",
          name: buildingMatch.canonical,
          building: buildingMatch.canonical,
          floor: null,
          room: null,
        },
        PointOfInterest,
        {
          answer: `${buildingMatch.canonical} is a campus building. Click Start Navigation below to route to ${buildingMatch.canonical}.`,
        },
      );
    }

    return null;
  }

  async function resolveServiceById(serviceId, { hodConfirmed } = {}) {
    switch (serviceId) {
      case "FEE_PAYMENT":
        return buildDestinationResponse(VERIFIED_SERVICES.FEE_PAYMENT, PointOfInterest);
      case "ACCOUNTING_LOAN_PAYMENT":
        return buildDestinationResponse(VERIFIED_SERVICES.ACCOUNTING_LOAN_PAYMENT, PointOfInterest);
      case "OFFICE_PHONE_AND_CERTIFICATES":
        return buildDestinationResponse(VERIFIED_SERVICES.OFFICE_PHONE_AND_CERTIFICATES, PointOfInterest);
      case "TRANSPORT_DEPARTMENT":
        return buildDestinationResponse(VERIFIED_SERVICES.TRANSPORT_DEPARTMENT, PointOfInterest);
      case "STUDENT_ID_CARD":
        if (hodConfirmed === true) {
          return buildDestinationResponse(VERIFIED_SERVICES.STUDENT_ID_CARD, PointOfInterest, {
            answer:
              "Great! Now that you have your HOD's signature, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.",
            steps: [
              { stepNumber: 1, title: "Obtain HOD Signature", description: "Completed — HOD signature obtained.", completed: true },
              { stepNumber: 2, title: "Visit Transport Department Room", description: "Visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.", completed: false },
            ],
          });
        }
        return {
          answer:
            "To apply for a student ID card, first obtain your HOD's signature. After that, visit the Transport Department Room on the Ground Floor of Visveswaraya Bhavan.\n\nHave you already obtained your HOD's signature?",
          status: "planned",
          providerStatus: "local",
          service: VERIFIED_SERVICES.STUDENT_ID_CARD.id,
          serviceName: VERIFIED_SERVICES.STUDENT_ID_CARD.name,
          awaitingStep: "HOD_SIGNATURE",
          followUpPrompt: "Have you already obtained your HOD's signature?",
          steps: VERIFIED_SERVICES.STUDENT_ID_CARD.steps.map((s) => ({ ...s, completed: false })),
          destination: null,
          retryable: false,
          escalated: false,
          sources: [],
          notices: ["HOD office locations are not currently available in the campus database."],
        };
      case "PAYMENT_CLARIFICATION":
        return {
          answer:
            "I can help with two payment offices in Cotton Bhavan. Are you looking to pay college/tuition fees, or make a loan/accounting payment?",
          status: "clarification",
          providerStatus: "local",
          service: "PAYMENT_CLARIFICATION",
          serviceName: "Payment Office Clarification",
          awaitingStep: null,
          clarificationOptions: [
            { label: "College / Tuition Fee (Fee Room)", query: "I want to pay my college fees" },
            { label: "Loan / Accounting Payment (Accounting Room)", query: "Where can I pay my loan?" },
          ],
          steps: [],
          destination: null,
          retryable: false,
          escalated: false,
          sources: [],
          notices: [],
        };
      case "CERTIFICATE_APPLICATION":
        return {
          answer:
            "The campus database does not currently confirm where to apply for or approve a new certificate. Note that once a certificate is ready, certificate collection is handled at the Office Room on the Ground Floor of Cotton Bhavan. Are you looking to collect a ready certificate?",
          status: "unavailable",
          providerStatus: "local",
          service: "CERTIFICATE_CLARIFICATION",
          serviceName: "Certificate Inquiry",
          awaitingStep: null,
          clarificationOptions: [
            { label: "Yes, collect a ready certificate", query: "Where can I collect my certificate?" },
          ],
          steps: [],
          destination: null,
          retryable: false,
          escalated: true,
          sources: [],
          notices: ["Certificate application and approval offices are not confirmed in the campus database."],
        };
      default:
        // 10. Direct department-to-building navigation (e.g. "Where is AIML?", "CSE department")
    if (!/\b(?:faculty|teacher|professor|hod|head|lab|labs|timetable|schedule)\b/i.test(text)) {
      const deptMatch = DEPARTMENT_BUILDINGS.find((dept) =>
        dept.patterns.some((pattern) => pattern.test(text)),
      );
      if (deptMatch) {
        return buildDestinationResponse(
          {
            id: `DEPARTMENT_${deptMatch.code}`,
            name: `${deptMatch.name} (${deptMatch.code})`,
            building: deptMatch.building,
            floor: null,
            room: null,
          },
          PointOfInterest,
          {
            answer: `The ${deptMatch.name} (${deptMatch.code}) department is located in ${deptMatch.building}.`,
          },
        );
      }
    }

    // 11. Direct building name / alias navigation (e.g. "Cotton Bhavan", "bhasakara bhavan", "KL rao")
    const normalizedInput = text
      .toLowerCase()
      .replace(/[?!.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const buildingMatch = BUILDING_ALIASES.find((entry) =>
      entry.aliases.some(
        (alias) =>
          normalizedInput === alias ||
          new RegExp(`^(?:where is|navigate to|go to|take me to|find|locate|directions to)?\\s*${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?:building|block)?$`, "i").test(normalizedInput),
      ),
    );
    if (buildingMatch) {
      return buildDestinationResponse(
        {
          id: "BUILDING_NAVIGATION",
          name: buildingMatch.canonical,
          building: buildingMatch.canonical,
          floor: null,
          room: null,
        },
        PointOfInterest,
        {
          answer: `${buildingMatch.canonical} is a campus building. Click Start Navigation below to route to ${buildingMatch.canonical}.`,
        },
      );
    }

    return null;
    }
  }

  return { handleServiceQuery, resolveServiceById };
}

module.exports = {
  VERIFIED_SERVICES,
  createCampusServiceAgent,
};
