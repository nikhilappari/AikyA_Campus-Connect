const DEFAULT_ROLL_DEPARTMENT_MAP = {
  AI: {
    rollCode: "AI",
    departmentCode: "AIML",
    displayName: "Artificial Intelligence and Machine Learning (AIML)",
  },
  DS: {
    rollCode: "DS",
    departmentCode: "AI&DS",
    displayName: "Data Science",
  },
  IT: {
    rollCode: "IT",
    departmentCode: "IT",
    displayName: "Information Technology",
  },
  CS: {
    rollCode: "CS",
    departmentCode: "CSE",
    displayName: "Computer Science and Engineering (CSE)",
  },
  EC: {
    rollCode: "EC",
    departmentCode: "ECE",
    displayName: "Electronics and Communication Engineering (ECE)",
  },
  EE: {
    rollCode: "EE",
    departmentCode: "EEE",
    displayName: "Electrical and Electronics Engineering (EEE)",
  },
  ME: {
    rollCode: "ME",
    departmentCode: "ME",
    displayName: "Mechanical Engineering (MECH)",
  },
};

const DEGREE_MAP = {
  B: "B.Tech",
  M: "M.Tech",
  D: "Diploma",
};

const ROLL_REGEX = /^(\d{2})([A-Z])(\d{2})([A-Z]{2})(\d{3})$/;

/**
 * Computes current academic year (1..4) from admission year and active academic calendar start year.
 * Example: activeAcademicStartYear = 2026 (2026-27 academic year), admissionYear = 2024 => Year 3.
 */
function computeAcademicYear(admissionYear, activeAcademicStartYear = 2026) {
  const diff = Number(activeAcademicStartYear) - Number(admissionYear) + 1;
  if (!Number.isFinite(diff) || diff < 1) return 1;
  if (diff > 4) return 4;
  return diff;
}

/**
 * Parses a structured college roll number (e.g. 24B11AI016, 25B11CS023).
 * Optionally accepts DB-configured roll code mappings (`configs`) to override defaults.
 */
function parseRollNumber(rawRoll, { configs = null, activeAcademicStartYear = 2026, emailDomain = "adityauniversity.in" } = {}) {
  const normalized = String(rawRoll || "").trim().toUpperCase();
  const match = ROLL_REGEX.exec(normalized);
  if (!match) {
    return {
      valid: false,
      error: "Roll number must match format YYB11DDNNN (e.g., 24B11AI016)",
    };
  }

  const [, yy, degreeCode, collegeCode, rollDeptCode, studentNumber] = match;
  const admissionYear = 2000 + Number(yy);

  let deptInfo = null;
  if (Array.isArray(configs) && configs.length > 0) {
    const found = configs.find((c) => String(c.rollCode || "").toUpperCase() === rollDeptCode && c.status !== "archived");
    if (found) {
      deptInfo = {
        rollCode: rollDeptCode,
        departmentId: found.departmentId ? String(found.departmentId) : undefined,
        departmentCode: found.departmentCode || found.rollCode,
        displayName: found.displayName,
      };
    }
  }
  if (!deptInfo) {
    deptInfo = DEFAULT_ROLL_DEPARTMENT_MAP[rollDeptCode] || null;
  }

  if (!deptInfo) {
    return {
      valid: false,
      error: `Unrecognized department code "${rollDeptCode}" in roll number`,
    };
  }

  const degree = DEGREE_MAP[degreeCode] || degreeCode;
  const currentAcademicYear = computeAcademicYear(admissionYear, activeAcademicStartYear);
  const expectedEmail = `${normalized.toLowerCase()}@${emailDomain}`;

  return {
    valid: true,
    rollNumber: normalized,
    admissionYear,
    degreeCode,
    degree,
    collegeCode,
    rollDeptCode,
    departmentCode: deptInfo.departmentCode,
    departmentName: deptInfo.displayName,
    departmentId: deptInfo.departmentId,
    studentNumber,
    currentAcademicYear,
    expectedEmail,
  };
}

module.exports = {
  DEFAULT_ROLL_DEPARTMENT_MAP,
  DEGREE_MAP,
  ROLL_REGEX,
  computeAcademicYear,
  parseRollNumber,
};
