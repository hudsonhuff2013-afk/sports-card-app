import { Router } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { writeFile } from "fs/promises";
import { nanoid } from "nanoid";
import { identifyCardFromImage, isIdentifierConfigured, getActiveIdentifierProviderName } from "../services/cardIdentifier.js";
import { getPriceEstimate, getActivePricingProviderName } from "../services/pricing/index.js";
import { getAllCards, getCardById, addCard, updateCard, deleteCard } from "../data/store.js";
import { isImageStoreConfigured, uploadImage } from "../services/imageStore.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, "..", "..", "uploads");

// Keep uploads in memory -- when Cloudinary is configured, each file is
// uploaded straight there and never touches local disk. Only the local-dev
// fallback (no Cloudinary) writes it to UPLOADS_DIR.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads are allowed."));
    }
    cb(null, true);
  },
});

// Returns a permanent, directly-usable image URL/path. Cloudinary survives a
// redeploy/restart; the local-disk fallback does not (fine for dev only).
async function storeImage(file) {
  if (isImageStoreConfigured()) {
    return uploadImage(file.buffer, file.mimetype);
  }
  const ext = path.extname(file.originalname) || ".jpg";
  const filename = `${nanoid()}${ext}`;
  await writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
  return `/uploads/${filename}`;
}

const router = Router();

router.get("/status", (_req, res) => {
  res.json({
    identifierConfigured: isIdentifierConfigured(),
    identifierProvider: getActiveIdentifierProviderName(),
    pricingProvider: getActivePricingProviderName(),
  });
});

// Upload front/back photos and get back the identifier's best-guess details.
// Does NOT save anything yet -- the client confirms/edits, then POSTs /api/cards.
router.post(
  "/cards/identify",
  upload.fields([
    { name: "photoFront", maxCount: 1 },
    { name: "photoBack", maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const front = req.files?.photoFront?.[0];
      const back = req.files?.photoBack?.[0];
      if (!front) return res.status(400).json({ error: "No front photo uploaded." });

      // Store photos first so even if identification below fails, we still
      // return the URLs/paths and the client can fall back to manual entry
      // instead of losing the upload.
      const photoFilename = await storeImage(front);
      const photoBackFilename = back ? await storeImage(back) : null;

      try {
        const images = [front, back]
          .filter(Boolean)
          .map((file) => ({ base64: file.buffer.toString("base64"), mediaType: file.mimetype }));
        const identified = await identifyCardFromImage({ images });
        res.json({ identified, photoFilename, photoBackFilename });
      } catch (identifyErr) {
        res.json({
          identified: null,
          photoFilename,
          photoBackFilename,
          identifyError: identifyErr.message,
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

// Save a confirmed card and fetch an initial price estimate for it.
router.post("/cards", async (req, res, next) => {
  try {
    const { photoFilename, photoBackFilename, ...fields } = req.body;
    if (!photoFilename) return res.status(400).json({ error: "photoFilename is required." });

    const card = {
      id: nanoid(),
      photoFilename,
      photoBackFilename: photoBackFilename || null,
      sport: fields.sport ?? "",
      playerName: fields.playerName ?? "",
      year: fields.year ?? "",
      brand: fields.brand ?? "",
      setName: fields.setName ?? "",
      cardNumber: fields.cardNumber ?? "",
      parallel: fields.parallel ?? "",
      isRookie: Boolean(fields.isRookie),
      isAutograph: Boolean(fields.isAutograph),
      isRelic: Boolean(fields.isRelic),
      isGraded: Boolean(fields.isGraded),
      gradingCompany: fields.gradingCompany ?? "",
      grade: fields.grade ?? "",
      notes: fields.notes ?? "",
      createdAt: new Date().toISOString(),
      priceEstimate: null,
    };

    try {
      card.priceEstimate = await getPriceEstimate(card);
    } catch (priceErr) {
      card.priceEstimate = { error: priceErr.message };
    }

    await addCard(card);
    res.status(201).json(card);
  } catch (err) {
    next(err);
  }
});

router.get("/cards", async (_req, res, next) => {
  try {
    res.json(await getAllCards());
  } catch (err) {
    next(err);
  }
});

router.get("/cards/:id", async (req, res, next) => {
  try {
    const card = await getCardById(req.params.id);
    if (!card) return res.status(404).json({ error: "Card not found." });
    res.json(card);
  } catch (err) {
    next(err);
  }
});

router.post("/cards/:id/refresh-price", async (req, res, next) => {
  try {
    const card = await getCardById(req.params.id);
    if (!card) return res.status(404).json({ error: "Card not found." });

    let priceEstimate;
    try {
      priceEstimate = await getPriceEstimate(card);
    } catch (priceErr) {
      priceEstimate = { error: priceErr.message };
    }
    const updated = await updateCard(card.id, { priceEstimate });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete("/cards/:id", async (req, res, next) => {
  try {
    const ok = await deleteCard(req.params.id);
    if (!ok) return res.status(404).json({ error: "Card not found." });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
