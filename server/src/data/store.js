import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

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

async function readDb() {
  await ensureFile();
  const raw = await readFile(DB_FILE, "utf-8");
  return JSON.parse(raw);
}

async function writeDb(db) {
  await writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

export async function getAllCards() {
  const db = await readDb();
  return db.cards.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getCardById(id) {
  const db = await readDb();
  return db.cards.find((c) => c.id === id) ?? null;
}

export async function addCard(card) {
  const db = await readDb();
  db.cards.push(card);
  await writeDb(db);
  return card;
}

export async function updateCard(id, updates) {
  const db = await readDb();
  const idx = db.cards.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  db.cards[idx] = { ...db.cards[idx], ...updates };
  await writeDb(db);
  return db.cards[idx];
}

export async function deleteCard(id) {
  const db = await readDb();
  const before = db.cards.length;
  db.cards = db.cards.filter((c) => c.id !== id);
  await writeDb(db);
  return db.cards.length < before;
}
