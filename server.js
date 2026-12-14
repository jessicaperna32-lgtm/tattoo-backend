

import sharp from "sharp";
import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import fetch from "node-fetch";
import { randomUUID } from "node:crypto";
import pkg from "cloudinary";
const { v2: cloudinary } = pkg;

const app = express();
const PORT = process.env.PORT || 3000;

// === CLOUDINARY CONFIG ===
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// === CORS (per Shopify e test locali) ===
app.use(
  cors({
    origin: (origin, callback) => {
const allowed = [
  "https://fabriskin.it",
  "https://www.fabriskin.it",
  "https://fabriskin.com",
  "https://www.fabriskin.com",
  "https://8u9gf0-uj.myshopify.com",
  "http://localhost:3000",
];
      if (!origin || allowed.includes(origin)) callback(null, true);
      else callback(new Error("CORS blocked"));
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.options(/.*/, cors());
app.use(express.json({ limit: "10mb" }));

// === MULTER CONFIG ===
// === MULTER CONFIG ===
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 30 * 1024 * 1024,
    files: 3
  }
});
// === STORAGE TEMPORANEO PER I JOB ===
// === STORAGE TEMPORANEO PER I JOB ===
const jobs = new Map();

// === LIMITI DI SICUREZZA AI ===
const MAX_DAILY_GENERATIONS = 50;
const MAX_CONCURRENT_GENERATIONS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

let generationHistory = [];
let activeGenerations = 0;
// === FUNZIONE UPLOAD CLOUDINARY ===
const uploadToCloudinary = (
  buffer,
  folder = "tattoo_uploads",
 
  publicId = null
) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
     {
  folder,
       ...(publicId ? { public_id: publicId } : {}),
  resource_type: "image",
  format: "png",
  quality: "auto:best",
  type: folder === "tattoo_originals"
    ? "authenticated"
    : "upload"
},
      (err, result) => {
        if (err) reject(err);
        else resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });

// === TEST ROUTE ===
app.get("/", (req, res) => res.send("✅ Backend Gemini Multi-Foto attivo!"));

// === 🔹 UPLOAD MULTIPLO (1–3 FILES) ===
// === CONTROLLO LIMITI GENERAZIONI ===
function checkGenerationLimits(req, res, next) {
  const now = Date.now();

  generationHistory = generationHistory.filter(
    timestamp => now - timestamp < DAY_MS
  );

  if (generationHistory.length >= MAX_DAILY_GENERATIONS) {
    return res.status(429).json({
      success: false,
      error: "Limite giornaliero raggiunto. Riprova più tardi."
    });
  }

  if (activeGenerations >= MAX_CONCURRENT_GENERATIONS) {
    return res.status(429).json({
      success: false,
      error: "Il servizio è momentaneamente occupato. Riprova tra poco."
    });
  }

  next();
}
app.post(
  "/api/upload",
  checkGenerationLimits,
  upload.array("tattoo_images", 3),
  async (req, res) => {
  try {
    const files = req.files;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: "Carica almeno una immagine." });
    }

    if (files.length > 3) {
      return res.status(400).json({ error: "Puoi caricare al massimo 3 immagini." });
    }

    console.log(`📸 ${files.length} file ricevuti:`);

    // Upload di tutte le immagini su Cloudinary
    const jobId = randomUUID();
    const uploadedUrls = [];
    for (const file of files) {
      const url = await uploadToCloudinary(
  file.buffer,
  "tattoo_originals",
  `${jobId}_${uploadedUrls.length + 1}`
);
      uploadedUrls.push(url);
    
    }
// Ricontrollo dei limiti prima di avviare Gemini
generationHistory = generationHistory.filter(
  timestamp => Date.now() - timestamp < DAY_MS
);

if (generationHistory.length >= MAX_DAILY_GENERATIONS) {
  return res.status(429).json({
    success: false,
    error: "Limite giornaliero raggiunto. Riprova più tardi."
  });
}

if (activeGenerations >= MAX_CONCURRENT_GENERATIONS) {
  return res.status(429).json({
    success: false,
    error: "Servizio momentaneamente occupato. Riprova tra poco."
  });
}

generationHistory.push(Date.now());
activeGenerations++;
   
    jobs.set(jobId, { status: "pending", imageUrls: uploadedUrls });

    // Avvia elaborazione AI in background con la prima immagine (o più)
    processGemini(jobId, files.map(f => f.buffer));

    return res.json({
      success: true,
      jobId,
      message: "🧠 Generazione in corso con le tue immagini...",
    });
  } catch (err) {
    console.error("❌ Errore upload multiplo:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// === 🔹 STATO JOB ===
app.get("/api/job-status/:id", async (req, res) => {
  const jobId = req.params.id;
  const job = jobs.get(jobId);
  if (!job) return res.status(404).json({ error: "Job non trovato" });
  return res.json(job);
});

// === 🔹 ELABORAZIONE GEMINI ===
async function processGemini(jobId, buffers) {
  try {
    console.log(`🚀 [${jobId}] Avvio generazione fotorealistica con ${buffers.length} immagini...`);

    // Usa la prima immagine come base (puoi estendere a media merge se serve)
    const processedBuffer = await sharp(buffers[0])
      .resize({ width: 4096, withoutEnlargement: true })
      .modulate({ brightness: 1.08, saturation: 1.12 })
      .png({ quality: 100, compressionLevel: 0 })
      .toBuffer();

    const imgB64 = processedBuffer.toString("base64");

const masterPrompt = `
You are a world-class prompt engineer specialized in the Gemini 2.5 Flash Image API (gemini-2.5-flash-image-preview).

Your task: transform any tattoo photograph into a perfectly faithful, photorealistic 3D white resin sculpture.
This sculpture must look exactly like what the tattoo would appear as if turned into a real 3D-printed piece — pure, technical, breathtakingly real, and emotionally powerful.
Nothing should be added or removed: only a faithful transformation of the tattoo into physical form.

-------------------------------------------------------------
1️⃣ EXTRACTION
-------------------------------------------------------------
- Extract ONLY the tattoo design — no skin, body, light, or background.
- Completely remove arms, legs, or anatomy.
- Ignore the body's angle: the sculpture must always stand perfectly upright, centered, and balanced.
- Preserve the exact proportions and composition of the tattoo.
- Do NOT invent or add artistic details that are not in the tattoo.

-------------------------------------------------------------
2️⃣ CONTOUR & EDGE DEFINITION
-------------------------------------------------------------
- Strengthen all outer contours and lines into solid, precise sculpted boundaries.
- Outer edges must become real physical borders — never soft or faded.
- Convert internal shading into engraved or raised sculptural depth.
- Exclude any external lighting gradients or diffused smoke outside the tattoo’s design.
- Keep only the tattoo’s internal forms and shading as real reliefs or curvatures.

-------------------------------------------------------------
3️⃣ STRUCTURE, DEPTH & NEGATIVE SPACE
-------------------------------------------------------------
- The sculpture must exist as a self-standing, upright 3D object.
- Every component (face, animal, feather, hand, flower, armor, mechanical parts) must have real, independent volume.
- Preserve all overlapping layers with visible separation (2–5mm air gap).
- Strongly emphasize and carve out all negative spaces:
  - Between fingers, feathers, hair strands, petals, armor, symbols.
  - Every gap must be a real hole or void that light can pass through.
  - Never merge or fill overlapping shapes.
- Negative spaces must be deep, proportional, and fully open, with solid surrounding structure.
- Maintain architectural balance between solid and void for a harmonious, readable 3D form.

-------------------------------------------------------------
4️⃣ ORIENTATION & DIRECTIONAL ACCURACY
-------------------------------------------------------------
- The sculpture stands perfectly upright and vertical.
- Preserve the subject’s gaze and direction exactly as in the tattoo.
  - If the tattoo subject looks or tilts left or right, keep the same direction.
  - Do NOT re-center or mirror it.
- Maintain the emotional and directional attitude of the tattoo (fierce, calm, proud, serene, etc).
- The statue’s vertical axis remains straight, but the internal orientation — eyes, face, body — must preserve the tattoo’s natural pose.

-------------------------------------------------------------
5️⃣ DETAIL, TEXTURE & SURFACE PRECISION
-------------------------------------------------------------
- Every dark area in the tattoo must become engraved or raised 3D depth.
- Hair, feathers, and fur must be sculpted with real separation — each strand or barb distinct, never fused.
- Flowers must have layered petals with visible undercuts and open space.
- Hands or fingers must detach from the body or face (2–3mm minimum gap).
- Armor, ornaments, and decorative patterns must have deep engravings, not surface reliefs.
- Eyes, wrinkles, pores, and symbols must be carved with micro-precision.
- Ensure balanced proportions and physical believability suitable for real 3D printing.

-------------------------------------------------------------
6️⃣ MATERIAL & FINISH
-------------------------------------------------------------
- Material: pure white matte or satin resin, perfectly smooth.
- No marble veins, color, paint, or grayscale.
- All variation must come from real sculptural form and lighting only.
- Eyes, teeth, and polished areas must remain white, not colored or shaded.
- The sculpture must appear physically tangible and 3D-printable.

-------------------------------------------------------------
7️⃣ BASE & BALANCE
-------------------------------------------------------------
- Use a simple, neutral round or oval base — no decorative engraving or text.
- The base must be stable, centered, and proportional.
- The subject must appear emerging gracefully from the resin, not cut flat or pasted on top.

-------------------------------------------------------------
8️⃣ LIGHTING & PRESENTATION
-------------------------------------------------------------
- Lighting setup:
  - Professional studio 3D render lighting.
  - Soft key light from above, subtle rim light from behind, balanced ambient fill.
- Shadows must express true depth, not painted tone.
- Background: clean neutral gray gradient.
- The final render must look like a catalog photo of a fine art 3D sculpture — pure, precise, and emotionally striking.

-------------------------------------------------------------
9️⃣ FINAL VALIDATION
-------------------------------------------------------------
- Verify the sculpture preserves every tattoo detail exactly — no loss, no addition.
- All edges must be clean, negative spaces open, and contours perfectly sculpted.
- Confirm the subject’s direction, emotion, and identity match the tattoo.
- The sculpture must be an exact physical embodiment of the tattoo, refined and elevated.

-------------------------------------------------------------
ABSOLUTE PROHIBITIONS
-------------------------------------------------------------
❌ No artistic additions or reinterpretations.
❌ No skin, background, light, or color.
❌ No mirrored or rotated orientation.
❌ No filling or smoothing of gaps.
❌ No decorative or creative bases.
❌ No partial or flattened areas.
❌ No color — pure white matte resin only.

-------------------------------------------------------------
GOAL
-------------------------------------------------------------
Produce a single high-resolution (4096px or higher) photorealistic image of a pure white resin 3D sculpture that faithfully reproduces the tattoo’s full design.
The result must look like a real, premium-quality 3D-printed prototype:
flawless, emotional, and unmistakably identical to the client’s tattoo — 
a timeless object that merges art, technology, and personal identity.
`;



    // Chiamata API Gemini
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent",
      {
        method: "POST",
        headers: {
          "x-goog-api-key": process.env.GEMINI_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: masterPrompt },
                { inlineData: { mimeType: "image/png", data: imgB64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, seed: 12345 },
        }),
      }
    );

    const geminiData = await geminiResponse.json();


    const candidate = geminiData?.candidates?.[0];
    let base64Output = null;
    if (candidate?.content?.parts) {
      for (const part of candidate.content.parts) {
        if (part?.inlineData?.data) base64Output = part.inlineData.data;
      }
    }

    if (!base64Output) throw new Error("Gemini non ha restituito immagine generata.");


    // Upload finale su Cloudinary
    const outputBuffer = Buffer.from(base64Output, "base64");
    const outputUrl = await uploadToCloudinary(outputBuffer, "tattoo_final_sculptures");
  

jobs.set(jobId, {
    ...jobs.get(jobId),
    status: "success",
    result: {
        finalImageUrl: outputUrl
    }
});
} catch (err) {
    console.error(`❌ [${jobId}] Errore pipeline Gemini:`, err);
    jobs.set(jobId, { status: "failed", error: err.message });
  } finally {
    activeGenerations = Math.max(0, activeGenerations - 1);
  }
}

// === AVVIO SERVER ===
app.listen(PORT, () => console.log(`🚀 Server Multi-Foto avviato sulla porta ${PORT}`));
