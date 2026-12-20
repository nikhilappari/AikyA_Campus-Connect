require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Department = require("../src/models/Department");

const DEPARTMENT_BUILDING_MAP = [
  { code: "AIML", block: "Bhaskara Bhavan" },
  { code: "CSE", block: "James Watt Bhavan" },
  { code: "PHA", block: "Ramanujan Bhavan" },
  { code: "MCA", block: "KL Rao Bhavan" },
  { code: "AG", block: "Ratan Tata Bhavan" },
  { code: "PET", block: "KL Rao Bhavan" },
  { code: "MIN", block: "KL Rao Bhavan" },
  { code: "CE", block: "KL Rao Bhavan" },
  { code: "ME", block: "Bill Gates Bhavan" },
  { code: "ECE", block: "Cotton Bhavan" },
  { code: "AI&DS", block: "Bill Gates Bhavan" },
];

async function updateDepartmentBuildings() {
  await connectDB({ directConnection: true });
  const results = [];
  for (const { code, block } of DEPARTMENT_BUILDING_MAP) {
    const res = await Department.updateOne(
      { code },
      { $set: { block } },
    );
    results.push({ code, block, matched: res.matchedCount, modified: res.modifiedCount });
  }
  console.log(JSON.stringify(results, null, 2));
  await mongoose.disconnect();
}

if (require.main === module) {
  updateDepartmentBuildings().catch(async (err) => {
    console.error(err.message);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { DEPARTMENT_BUILDING_MAP, updateDepartmentBuildings };
