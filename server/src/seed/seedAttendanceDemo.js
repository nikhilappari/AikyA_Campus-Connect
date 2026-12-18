require("dotenv").config();
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { assertSeedSafety } = require("./safety");

const Department = require("../models/Department");
const AcademicYear = require("../models/AcademicYear");
const Semester = require("../models/Semester");
const ClassSection = require("../models/ClassSection");
const Student = require("../models/Student");
const Faculty = require("../models/Faculty");
const DepartmentRollConfig = require("../models/DepartmentRollConfig");
const Hod = require("../models/Hod");
const ClassTimetableSlot = require("../models/ClassTimetableSlot");
const { DEFAULT_ROLL_DEPARTMENT_MAP } = require("../services/attendance/rollNumberParser");

const FIRST_NAMES = [
  "Aarav", "Ananya", "Aditya", "Bhavana", "Charan", "Divya", "Eshwar", "Gowri",
  "Harsha", "Ishita", "Jayanth", "Karthik", "Keerthana", "Lavanya", "Manoj", "Meghana",
  "Nikhil", "Niharika", "Pranav", "Pooja", "Rahul", "Roshni", "Sai Teja", "Sneha",
  "Surya", "Tanvi", "Uday", "Vaishnavi", "Varun", "Yamini", "Akshay", "Deepika",
  "Gautam", "Hema", "Kiran", "Lakshmi", "Naveen", "Pavani", "Rakesh", "Swathi",
];

const LAST_NAMES = [
  "Sharma", "Reddy", "Varma", "Nair", "Rao", "Kumar", "Devi", "Prasad",
  "Naidu", "Chaitanya", "Goud", "Kiran", "Raju", "Murthy", "Sastry", "Patel",
];

const DEPT_SUBJECT_BLUEPRINTS = {
  AI: [
    { code: "AI3101", name: "Database Management Systems" },
    { code: "AI3102", name: "Machine Learning" },
    { code: "AI3103", name: "Computer Networks" },
    { code: "AI3104", name: "Python Programming" },
    { code: "AI3105", name: "Engineering Mathematics" },
  ],
  DS: [
    { code: "DS3101", name: "Statistical Inference" },
    { code: "DS3102", name: "Data Mining & Warehousing" },
    { code: "DS3103", name: "Big Data Analytics" },
    { code: "DS3104", name: "Python for Data Science" },
    { code: "DS3105", name: "Linear Algebra" },
  ],
  IT: [
    { code: "IT3101", name: "Web Technologies" },
    { code: "IT3102", name: "Cloud Computing" },
    { code: "IT3103", name: "Information Security" },
    { code: "IT3104", name: "Software Engineering" },
    { code: "IT3105", name: "Automata Theory" },
  ],
  CS: [
    { code: "CS3101", name: "Operating Systems" },
    { code: "CS3102", name: "Design & Analysis of Algorithms" },
    { code: "CS3103", name: "Compiler Design" },
    { code: "CS3104", name: "Distributed Systems" },
    { code: "CS3105", name: "Computer Architecture" },
  ],
  EC: [
    { code: "EC3101", name: "Digital Signal Processing" },
    { code: "EC3102", name: "VLSI Design" },
    { code: "EC3103", name: "Microcontrollers & Interfacing" },
    { code: "EC3104", name: "Analog Communications" },
    { code: "EC3105", name: "Antennas & Wave Propagation" },
  ],
  EE: [
    { code: "EE3101", name: "Power Systems Analysis" },
    { code: "EE3102", name: "Control Systems" },
    { code: "EE3103", name: "Power Electronics" },
    { code: "EE3104", name: "Electrical Machines" },
    { code: "EE3105", name: "Renewable Energy Systems" },
  ],
  ME: [
    { code: "ME3101", name: "Thermodynamics" },
    { code: "ME3102", name: "Fluid Mechanics" },
    { code: "ME3103", name: "Design of Machine Elements" },
    { code: "ME3104", name: "Manufacturing Technology" },
    { code: "ME3105", name: "CAD / CAM Engineering" },
  ],
};

const TIME_SLOTS = [
  { startTime: "09:00", endTime: "10:00" },
  { startTime: "10:00", endTime: "11:00" },
  { startTime: "11:00", endTime: "12:00" },
  { startTime: "12:00", endTime: "13:00" },
  { startTime: "13:00", endTime: "14:00" },
];

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function syntheticName(deptIndex, studentIdx) {
  const idx = deptIndex * 53 + studentIdx;
  const f = FIRST_NAMES[idx % FIRST_NAMES.length];
  const l = LAST_NAMES[Math.floor(idx / FIRST_NAMES.length) % LAST_NAMES.length];
  return `${f} ${l} (Demo)`;
}

function demoStudentPassword(rollNumber) {
  // Unique per-student password for local development/testing only (never shared across students).
  return `Aikya#${rollNumber}`;
}

function demoHodPassword(rollCode) {
  return `Hod@${rollCode}#2026!`;
}

function demoFacultyPassword(rollCode, slotIdx) {
  return `Fac@${rollCode}${slotIdx + 1}#2026!`;
}

async function upsertInsertOnly(Model, filter, doc) {
  await Model.updateOne(filter, { $setOnInsert: doc }, { upsert: true, runValidators: true });
  return Model.findOne(filter);
}

async function seedAttendanceDemo() {
  assertSeedSafety();
  await connectDB({ directConnection: true });

  const academicYearDoc = await upsertInsertOnly(
    AcademicYear,
    { code: "2026-27" },
    { name: "2026-27", code: "2026-27", startDate: "2026-06-01", endDate: "2027-05-31", isCurrent: true, status: "active" }
  );

  const semesterDoc = await upsertInsertOnly(
    Semester,
    { academicYearId: academicYearDoc._id, number: 5 },
    { academicYearId: academicYearDoc._id, name: "Semester 5", number: 5, isCurrent: true, status: "active" }
  );

  const rollEntries = Object.values(DEFAULT_ROLL_DEPARTMENT_MAP);
  let createdStudents = 0;
  let createdHods = 0;
  let createdTimetableSlots = 0;

  for (let dIdx = 0; dIdx < rollEntries.length; dIdx += 1) {
    const entry = rollEntries[dIdx];
    const department = await upsertInsertOnly(
      Department,
      { code: entry.departmentCode },
      {
        name: entry.displayName,
        code: entry.departmentCode,
        block: `${entry.departmentCode} Academic Block`,
        floor: "1st Floor",
        hod: `${entry.departmentCode} HOD (Demo)`,
        contactEmail: `${entry.departmentCode.toLowerCase().replace(/[^a-z0-9]/g, "")}@adityauniversity.in`,
        officeHours: "9:00 AM - 5:00 PM",
      }
    );

    await upsertInsertOnly(
      DepartmentRollConfig,
      { rollCode: entry.rollCode },
      {
        rollCode: entry.rollCode,
        departmentId: department._id,
        departmentCode: department.code,
        displayName: entry.displayName,
        activeAcademicStartYear: 2026,
        countApprovedPermissionAsPresent: true,
        status: "active",
      }
    );

    const hodEmail = `hod.${entry.rollCode.toLowerCase()}@adityauniversity.in`;
    const hodRes = await Hod.updateOne(
      { hodCode: `HOD-${entry.rollCode}` },
      {
        $setOnInsert: {
          hodCode: `HOD-${entry.rollCode}`,
          name: `${entry.departmentCode === "AI&DS" ? "DS" : entry.departmentCode} HOD (Demo)`,
          email: hodEmail,
          departmentId: department._id,
          designation: `Head of Department — ${entry.displayName}`,
          status: "active",
          passwordHash: await bcrypt.hash(demoHodPassword(entry.rollCode), 10),
        },
      },
      { upsert: true, runValidators: true }
    );
    if (hodRes.upsertedCount > 0) createdHods += 1;

    // Sections A (001-025) and B (026-050) for Year 3 (24B11...)
    const sectionDocs = {};
    for (const sec of ["A", "B"]) {
      sectionDocs[sec] = await upsertInsertOnly(
        ClassSection,
        { departmentId: department._id, academicYearId: academicYearDoc._id, program: "B.Tech", yearOfStudy: 3, section: sec },
        {
          departmentId: department._id,
          academicYearId: academicYearDoc._id,
          semesterId: semesterDoc._id,
          program: "B.Tech",
          yearOfStudy: 3,
          section: sec,
          label: `3rd Year – ${entry.departmentCode} – Section ${sec}`,
          maxStudents: 60,
          status: "active",
        }
      );
    }

    // Seed 50 demo students for this department (24B11<CODE>001..050)
    for (let num = 1; num <= 50; num += 1) {
      const rollNumber = `24B11${entry.rollCode}${String(num).padStart(3, "0")}`;
      const sec = num <= 25 ? "A" : "B";
      const email = `${rollNumber.toLowerCase()}@adityauniversity.in`;
      const existing = await Student.findOne({ rollNumber }).select("_id");
      if (!existing) {
        const passwordHash = await bcrypt.hash(demoStudentPassword(rollNumber), 10);
        await Student.create({
          rollNumber,
          name: syntheticName(dIdx, num),
          email,
          passwordHash,
          departmentId: department._id,
          classSectionId: sectionDocs[sec]._id,
          academicYearId: academicYearDoc._id,
          semesterId: semesterDoc._id,
          status: "active",
        });
        createdStudents += 1;
      }
    }

    // Seed 5 distinct demo faculty members for this department and timetable slots for Year 3 A & B
    const subjects = DEPT_SUBJECT_BLUEPRINTS[entry.rollCode] || [];
    const facultyDocs = [];
    for (let sIdx = 0; sIdx < subjects.length; sIdx += 1) {
      const subj = subjects[sIdx];
      const facEmail = `demo.faculty.${entry.rollCode.toLowerCase()}${sIdx + 1}@adityauniversity.in`;
      const fac = await upsertInsertOnly(
        Faculty,
        { email: facEmail },
        {
          name: `Prof. ${entry.departmentCode} Faculty ${sIdx + 1} (Demo)`,
          departmentId: department._id,
          departmentName: department.code,
          designation: "Assistant Professor (Demo)",
          cabin: `${entry.rollCode}-C${sIdx + 1}01`,
          block: department.block,
          floor: department.floor,
          email: facEmail,
          subjects: [subj.name],
          passwordHash: await bcrypt.hash(demoFacultyPassword(entry.rollCode, sIdx), 10),
        }
      );
      facultyDocs.push({ faculty: fac, subject: subj });
    }

    for (const sec of ["A", "B"]) {
      for (let dayIdx = 0; dayIdx < WEEKDAYS.length; dayIdx += 1) {
        const dayOfWeek = WEEKDAYS[dayIdx];
        for (let slotIdx = 0; slotIdx < TIME_SLOTS.length; slotIdx += 1) {
          const timeSlot = TIME_SLOTS[slotIdx];
          const assigned = facultyDocs[(slotIdx + (sec === "B" ? 1 : 0)) % facultyDocs.length];
          const slotRes = await ClassTimetableSlot.updateOne(
            {
              departmentId: department._id,
              academicYear: 3,
              section: sec,
              dayOfWeek,
              startTime: timeSlot.startTime,
              endTime: timeSlot.endTime,
            },
            {
              $setOnInsert: {
                departmentId: department._id,
                academicYear: 3,
                section: sec,
                classSectionId: sectionDocs[sec]._id,
                dayOfWeek,
                startTime: timeSlot.startTime,
                endTime: timeSlot.endTime,
                subjectCode: assigned.subject.code,
                subjectName: assigned.subject.name,
                facultyId: assigned.faculty._id,
                facultyName: assigned.faculty.name,
                room: `${entry.rollCode}-R${sec === "A" ? "301" : "302"}`,
                isDemoData: true,
                status: "active",
              },
            },
            { upsert: true, runValidators: true }
          );
          if (slotRes.upsertedCount > 0) createdTimetableSlots += 1;
        }
      }
    }
  }

  console.log(
    `Attendance demo seed complete: ${createdHods} new HODs, ${createdStudents} new students (350 total target), ${createdTimetableSlots} new timetable slots.`
  );
  await mongoose.disconnect();
}

seedAttendanceDemo().catch((err) => {
  console.error("Attendance demo seed failed:", err);
  process.exit(1);
});
