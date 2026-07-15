// server.js
// Custom Node.js server integrating Next.js and Socket.IO on a shared HTTP server.
// Runs on port 3000. Handles authenticated WebSockets for real-time secure messaging.

require("dotenv").config();
const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const { PrismaClient } = require("@prisma/client");
const crypto = require("crypto");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();
const PORT = process.env.PORT || 3000;

// Initialize Prisma Client
const prisma = new PrismaClient();

// Crypto helpers for message encryption/decryption at rest
const ALGORITHM = "aes-256-cbc";
const RAW_KEY = process.env.MESSAGE_ENCRYPTION_KEY;

if (!RAW_KEY || RAW_KEY.length !== 64) {
  throw new Error(
    "MESSAGE_ENCRYPTION_KEY must be set in .env as a 64-character hex string (32 bytes)."
  );
}
const KEY = Buffer.from(RAW_KEY, "hex");

function encrypt(plainText) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${encrypted.toString("hex")}`;
}

function decrypt(encryptedText) {
  try {
    const parts = encryptedText.split(":");
    if (parts.length !== 2) return encryptedText;
    const [ivHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const encrypted = Buffer.from(dataHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch (err) {
    return encryptedText;
  }
}

// Custom JWT Verification helper
function verifyJWT(token, secret) {
  try {
    const [headerB64, payloadB64, signatureB64] = token.split(".");
    if (!headerB64 || !payloadB64 || !signatureB64) return null;

    // Verify signature using HS256
    const hmac = crypto.createHmac("sha256", secret);
    hmac.update(`${headerB64}.${payloadB64}`);
    const expectedSignature = hmac.digest("base64url");

    if (signatureB64 !== expectedSignature) {
      return null;
    }

    const payloadJson = Buffer.from(payloadB64, "base64url").toString("utf8");
    return JSON.parse(payloadJson);
  } catch (err) {
    return null;
  }
}

// Cookie parsing helper
function parseCookies(cookieHeader) {
  if (!cookieHeader) return {};
  return Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const parts = c.trim().split("=");
      return [parts[0], parts.slice(1).join("=")];
    })
  );
}

app.prepare().then(async () => {
  console.log("Preparing custom server...");

  // 1. Create HTTP server that delegates standard requests to Next.js
  const httpServer = createServer((req, res) => handle(req, res));

  // Handle Next.js webpack-hmr upgrades in development
  const upgradeHandler = app.getUpgradeHandler();
  httpServer.on("upgrade", (req, socket, head) => {
    if (req.url && req.url.startsWith("/_next/")) {
      upgradeHandler(req, socket, head);
    }
  });

  // 2. Attach Socket.IO to the SAME HTTP server
  const io = new Server(httpServer, {
    cors: { origin: "*" }, // adjust this as needed for production
  });

  // Socket.IO authentication middleware
  io.use((socket, nextFn) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie;
      const cookies = parseCookies(cookieHeader);
      const token = cookies.access_token;

      if (!token) {
        return nextFn(new Error("Authentication error: No token provided"));
      }

      const payload = verifyJWT(token, process.env.JWT_ACCESS_SECRET);
      if (!payload) {
        return nextFn(new Error("Authentication error: Invalid token"));
      }

      socket.userId = payload.userId;
      nextFn();
    } catch (err) {
      nextFn(new Error("Authentication error: Internal validation failure"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`Secure socket connected: ${socket.id} (User: ${socket.userId})`);

    // Handle joining room
    socket.on("join-room", async ({ roomId }) => {
      const conversationId = parseInt(roomId, 10);
      if (isNaN(conversationId)) return;

      try {
        // Validate user belongs to the conversation
        const conversation = await prisma.conversation.findUnique({
          where: { id: conversationId },
          include: { match: true },
        });

        if (!conversation) {
          console.log(`Socket join-room warning: Conversation ${conversationId} not found`);
          return;
        }

        if (
          conversation.match.user1Id !== socket.userId &&
          conversation.match.user2Id !== socket.userId
        ) {
          console.log(`Socket join-room unauthorized access: User ${socket.userId} in room ${roomId}`);
          return;
        }

        socket.join(String(conversationId));
        console.log(`User ${socket.userId} joined Socket Room ${conversationId}`);

        // Fetch history, decrypt messages, send to caller
        const messages = await prisma.message.findMany({
          where: { conversationId },
          orderBy: { createdAt: "asc" },
          take: 100,
        });

        const decryptedHistory = messages.map((m) => ({
          id: m.id,
          conversationId: m.conversationId,
          senderId: m.senderId,
          content: decrypt(m.content),
          createdAt: m.createdAt.toISOString(),
        }));

        socket.emit("room-history", decryptedHistory);
      } catch (err) {
        console.error("Socket join-room database error:", err);
      }
    });

    // Handle incoming client message
    socket.on("user-message", async ({ roomId, message }) => {
      const conversationId = parseInt(roomId, 10);
      if (isNaN(conversationId) || !message || !message.trim()) return;

      try {
        const conversation = await prisma.conversation.findUnique({
          where: { id: conversationId },
          include: { match: true },
        });

        if (!conversation) return;
        if (
          conversation.match.user1Id !== socket.userId &&
          conversation.match.user2Id !== socket.userId
        ) {
          return;
        }

        // Only allow messaging in active or revealed matches
        if (!["ACTIVE", "REVEALED"].includes(conversation.match.status)) {
          return;
        }

        // Encrypt message for storage
        const encryptedContent = encrypt(message.trim());

        const saved = await prisma.message.create({
          data: {
            conversationId,
            senderId: socket.userId,
            content: encryptedContent,
          },
        });

        // Update conversation timestamp
        await prisma.conversation.update({
          where: { id: conversationId },
          data: { updatedAt: new Date() },
        });

        // Broadcast plaintext version to the room
        io.to(String(conversationId)).emit("message", {
          id: saved.id,
          conversationId: saved.conversationId,
          senderId: saved.senderId,
          content: message.trim(),
          createdAt: saved.createdAt.toISOString(),
        });
      } catch (err) {
        console.error("Socket user-message error:", err);
      }
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`> Custom Whispr Next.js + Socket.IO server running on http://localhost:${PORT}`);
  });
});
