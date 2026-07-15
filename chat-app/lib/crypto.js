// lib/crypto.js
// Server-side encryption for messages stored in MongoDB.
// This is "encryption at rest" — the server holds the key, encrypts before
// saving, and decrypts before showing the message in the chat UI.
// (This is NOT end-to-end encryption — the server can always read the messages.)

const crypto = require("crypto");

const ALGORITHM = "aes-256-cbc";

// Must be exactly 32 bytes (64 hex chars) for AES-256.
// Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
const RAW_KEY = process.env.MESSAGE_ENCRYPTION_KEY;

if (!RAW_KEY || RAW_KEY.length !== 64) {
  throw new Error(
    "MESSAGE_ENCRYPTION_KEY must be set in .env.local as a 64-character hex string (32 bytes)."
  );
}

const KEY = Buffer.from(RAW_KEY, "hex");

function encrypt(plainText) {
  const iv = crypto.randomBytes(16); // unique IV per message
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  // Store iv alongside ciphertext (iv is not secret, just needs to be unique)
  return `${iv.toString("hex")}:${encrypted.toString("hex")}`;
}

function decrypt(encryptedText) {
  const [ivHex, dataHex] = encryptedText.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const encrypted = Buffer.from(dataHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

module.exports = { encrypt, decrypt };
