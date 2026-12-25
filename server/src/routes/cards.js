import { Router } from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import { identifyCardFromImage, isIdentifierConfigured, getActiveIdentifierProviderName } from "../services/cardIdentifier.js";
import { getPriceEstimate, getActivePricingProviderName } from "../services/pricing/index.js";
import { getAllCards, getCardById, addCard, updateCard, deleteCard } from "../data/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, "..", "..", "uploads");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `${nanoid()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads are allowed."));
    }
    cb(null, true);
  },
});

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

      // The photos are already saved to disk at this point. Even if identification
      // below fails, we still return the filenames so the client can fall back
      // to manual entry instead of losing the upload.
      try {
        const fs = await import("fs/promises");
        const images = await Promise.all(
          [front, back].filter(Boolean).map(async (file) => ({
            base64: (await fs.readFile(file.path)).toString("base64"),
            mediaType: file.mimetype,
          }))
        );
        const identified = await identifyCardFromImage({ images });
        res.json({ identified, photoFilename: front.filename, photoBackFilename: back?.filename ?? null });
      } catch (identifyErr) {
        res.json({
          identified: null,
          photoFilename: front.filename,
          photoBackFilename: back?.filename ?? null,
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
