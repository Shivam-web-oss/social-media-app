import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const RAW_KEY = process.env.MESSAGE_ENCRYPTION_KEY;

if (!RAW_KEY || RAW_KEY.length !== 64) {
  throw new Error(
    'MESSAGE_ENCRYPTION_KEY must be set in .env as a 64-character hex string (32 bytes).'
  );
}

const KEY = Buffer.from(RAW_KEY, 'hex');

export function encrypt(plainText: string): string {
  const iv = crypto.randomBytes(16); // unique IV per message
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  // Store iv alongside ciphertext (iv is not secret, just needs to be unique)
  return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decrypt(encryptedText: string): string {
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 2) {
      // If the message is not encrypted (e.g. legacy plain text), return it as is
      return encryptedText;
    }
    const [ivHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const encrypted = Buffer.from(dataHex, 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.error('Decryption failed, returning raw text:', err);
    return encryptedText;
  }
}
