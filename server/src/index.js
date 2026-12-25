import "dotenv/config";
import dns from "dns";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { mkdir } from "fs/promises";
import cardsRouter from "./routes/cards.js";

// Some hosts (e.g. Render's free tier) advertise IPv6 but can't actually
// route it, so outbound requests to IPv6-enabled hosts like api.anthropic.com
// fail instantly. Prefer IPv4 so those connections actually go through.
dns.setDefaultResultOrder("ipv4first");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// DATA_DIR lets a deployment point this at a persistent volume; defaults to
// the local uploads folder for development.
const UPLOADS_DIR = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, "uploads")
  : path.join(__dirname, "..", "uploads");
await mkdir(UPLOADS_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(UPLOADS_DIR));
app.use("/api", cardsRouter);

// In production this server also serves the built client (one deployable
// service, one URL -- no separate frontend host or CORS setup needed).
const CLIENT_DIST = path.join(__dirname, "..", "..", "client", "dist");
app.use(express.static(CLIENT_DIST));
app.get(/^(?!\/api|\/uploads).*/, (_req, res, next) => {
  res.sendFile(path.join(CLIENT_DIST, "index.html"), (err) => {
    if (err) next();
  });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.statusCode ?? 500).json({ error: err.message ?? "Internal server error." });
});

const PORT = process.env.PORT ?? 4000;
app.listen(PORT, () => {
  console.log(`Sports card server listening on http://localhost:${PORT}`);
});
