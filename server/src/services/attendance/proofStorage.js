const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Readable } = require("node:stream");
const { HttpError } = require("../../middleware/errors");

const PROOF_UPLOAD_ROOT = path.resolve(__dirname, "../../../uploads/attendance-proofs");
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".doc", ".docx"]);

function hasValidMagic(ext, buffer) {
  if (!buffer || buffer.length === 0) return false;
  if (ext === ".pdf") return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  if (ext === ".docx") return buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (ext === ".doc") return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  if (ext === ".png") return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if ([".jpg", ".jpeg"].includes(ext)) return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  return false;
}

function safeName(name) {
  return String(name || "proof")
    .replace(/[\r\n\0/\\]/g, "_")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .slice(0, 160) || "proof_document";
}

async function saveProofUpload(req) {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Proof upload must use multipart/form-data");
  }

  let received = 0;
  const chunks = [];
  await new Promise((resolve, reject) => {
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > MAX_FILE_BYTES + 65536) {
        req.destroy();
        reject(new HttpError(413, "Proof file exceeds 10 MB limit"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", resolve);
    req.on("error", () => reject(new HttpError(400, "Proof upload stream failed")));
  });

  const body = Buffer.concat(chunks);
  let formData;
  try {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: Readable.toWeb(Readable.from(body)),
      duplex: "half",
    });
    formData = await request.formData();
  } catch {
    throw new HttpError(400, "Invalid multipart proof upload payload");
  }

  const file = formData.get("proof") || [...formData.values()].find((v) => v && typeof v === "object" && typeof v.arrayBuffer === "function");
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new HttpError(400, "Please attach a valid proof file (PDF, PNG, JPG, DOC, DOCX)");
  }

  const originalName = safeName(file.name);
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new HttpError(400, `Unsupported proof file type "${ext}". Allowed: PDF, PNG, JPG, DOC, DOCX`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    throw new HttpError(400, "Proof file must be between 1 byte and 10 MB");
  }
  if (!hasValidMagic(ext, buffer)) {
    throw new HttpError(400, `Uploaded file "${originalName}" failed file signature validation`);
  }

  await fs.promises.mkdir(PROOF_UPLOAD_ROOT, { recursive: true });
  const fileId = crypto.randomUUID();
  const storedName = `${fileId}${ext}`;
  const fullPath = path.resolve(PROOF_UPLOAD_ROOT, storedName);
  if (!fullPath.startsWith(PROOF_UPLOAD_ROOT + path.sep)) {
    throw new HttpError(400, "Invalid proof storage path");
  }
  await fs.promises.writeFile(fullPath, buffer);

  return {
    fileId,
    originalName,
    storedName,
    mimeType: String(file.type || "application/octet-stream").slice(0, 120),
    sizeBytes: buffer.length,
  };
}

function resolveProofPath(storedName) {
  const safe = path.basename(String(storedName || ""));
  const fullPath = path.resolve(PROOF_UPLOAD_ROOT, safe);
  if (!fullPath.startsWith(PROOF_UPLOAD_ROOT + path.sep)) {
    throw new HttpError(400, "Invalid proof file path");
  }
  return fullPath;
}

module.exports = { saveProofUpload, resolveProofPath };
