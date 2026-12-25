import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const REDIS_KEY = "cards";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// DATA_DIR lets a deployment point this at a persistent volume; defaults to
// the local data folder for development.
const DB_FILE = process.env.DATA_DIR
  ? path.join(process.env.DATA_DIR, "cards.json")
  : path.join(__dirname, "cards.json");

async function ensureFile() {
  await mkdir(path.dirname(DB_FILE), { recursive: true });
  try {
    await readFile(DB_FILE, "utf-8");
  } catch {
    await writeFile(DB_FILE, JSON.stringify({ cards: [] }, null, 2));
  }
}

async function readLocalCards() {
  await ensureFile();
  const raw = await readFile(DB_FILE, "utf-8");
  return JSON.parse(raw).cards;
}

async function writeLocalCards(cards) {
  await writeFile(DB_FILE, JSON.stringify({ cards }, null, 2));
}

async function readRedisCards() {
  const res = await fetch(`${REDIS_URL}/get/${REDIS_KEY}`, {
    headers: { Authorization: `Bearer ${REDIS_TOKEN}` },
  });
  if (!res.ok) throw new Error(`Upstash read failed: ${res.status} ${await res.text()}`);
  const { result } = await res.json();
  return result ? JSON.parse(result) : [];
}

async function writeRedisCards(cards) {
  const res = await fetch(`${REDIS_URL}/set/${REDIS_KEY}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cards),
  });
  if (!res.ok) throw new Error(`Upstash write failed: ${res.status} ${await res.text()}`);
}

// Cards only survive a redeploy/restart when Upstash is configured. Without
// it, this falls back to a local JSON file -- fine for local development,
// but a host with no persistent disk (e.g. Render's free tier) wipes that
// file on every restart.
const usingRedis = Boolean(REDIS_URL && REDIS_TOKEN);
const readCards = usingRedis ? readRedisCards : readLocalCards;
const writeCards = usingRedis ? writeRedisCards : writeLocalCards;

export async function getAllCards() {
  const cards = await readCards();
  return cards.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getCardById(id) {
  const cards = await readCards();
  return cards.find((c) => c.id === id) ?? null;
}

export async function addCard(card) {
  const cards = await readCards();
  cards.push(card);
  await writeCards(cards);
  return card;
}

export async function updateCard(id, updates) {
  const cards = await readCards();
  const idx = cards.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  cards[idx] = { ...cards[idx], ...updates };
  await writeCards(cards);
  return cards[idx];
}

export async function deleteCard(id) {
  const cards = await readCards();
  const before = cards.length;
  const filtered = cards.filter((c) => c.id !== id);
  await writeCards(filtered);
  return filtered.length < before;
}
