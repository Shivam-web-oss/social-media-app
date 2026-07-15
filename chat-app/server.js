// server.js
// Custom server: Next.js handles HTTP/page rendering, Socket.IO handles websockets.
// Both share the SAME http.Server instance, both share PORT 3000.

require("dotenv").config({ path: ".env.local" });
const { createServer } = require("http");
const next = require("next");
const { Server } = require("socket.io");
const connectDB = require("./lib/mongodb");
const Message = require("./models/Message");
const { encrypt, decrypt } = require("./lib/crypto");

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();
const PORT = process.env.PORT || 3000;

app.prepare().then(async () => {
  // Connect to MongoDB once when the server boots
  await connectDB();

  // 1. Plain HTTP server — Next.js will render all normal page/API requests
  const httpServer = createServer((req, res) => handle(req, res));

  // 2. Socket.IO attaches to the SAME server (same port, same process)
  const io = new Server(httpServer, {
    cors: { origin: "*" }, // tighten this in production
  });

  io.on("connection", (socket) => {
    console.log("A user connected:", socket.id);

    // Client tells us which room (conversation) it wants to join
    socket.on("join-room", async ({ roomId }) => {
      socket.join(roomId);
      console.log(`Socket ${socket.id} joined room ${roomId}`);

      // Load past messages for this room from MongoDB, decrypt, send to this client only
      try {
        const history = await Message.find({ roomId }).sort({ createdAt: 1 }).lean();
        const decrypted = history.map((m) => ({
          _id: m._id.toString(),
          roomId: m.roomId,
          sender: m.sender,
          message: decrypt(m.message), // decrypt before sending to UI
          createdAt: m.createdAt,
        }));
        socket.emit("room-history", decrypted);
      } catch (err) {
        console.error("Failed to load room history:", err);
      }
    });

    // Client sends a new message for its room
    socket.on("user-message", async ({ roomId, sender, message }) => {
      try {
        // Encrypt BEFORE saving to MongoDB
        const encryptedMessage = encrypt(message);

        const saved = await Message.create({
          roomId,
          sender,
          message: encryptedMessage,
        });

        // Broadcast the DECRYPTED (plain text) version to everyone in the room,
        // including the sender, so the UI always shows readable text
        io.to(roomId).emit("message", {
          _id: saved._id.toString(),
          roomId,
          sender,
          message, // plain text, not encrypted, for the UI
          createdAt: saved.createdAt,
        });
      } catch (err) {
        console.error("Failed to save message:", err);
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });

  httpServer.listen(PORT, () => {
    console.log(`> Server ready on http://localhost:${PORT}`);
  });
});
