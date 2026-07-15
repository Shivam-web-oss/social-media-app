# Chat App — Next.js + Socket.IO + MongoDB (encrypted at rest)

## What this is
A port of your working Node.js/Express/Socket.IO chat into Next.js (App Router),
with room-based chat between two users and messages stored encrypted in MongoDB.

## Setup

1. Install dependencies:
   npm install

2. Copy the env template and fill it in:
   cp .env.local.example .env.local

   - MONGODB_URI: paste your MongoDB Atlas connection string
   - MESSAGE_ENCRYPTION_KEY: generate one with:
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

3. Run the dev server (this runs server.js, NOT `next dev`):
   npm run dev

4. Open http://localhost:3000 in two browser windows.
   - Window 1: Your user ID = "alice", Other user's ID = "bob" -> Enter room
   - Window 2: Your user ID = "bob", Other user's ID = "alice" -> Enter room
   Both land in the same room (room IDs are sorted/deterministic), exactly like
   your two-window test in the screenshots.

5. Refresh either window — past messages reload from MongoDB (decrypted) because
   server.js sends "room-history" on every "join-room" event.

## How it maps to your original Node.js code

| Your original (server.js)          | This project                          |
|--------------------------------------|----------------------------------------|
| http.createServer(app)               | server.js createServer + Next handle() |
| new Server(server)                   | server.js: new Server(httpServer)      |
| io.on("connection", socket => {...}) | server.js: same, plus room logic       |
| socket.on("user-message", ...)       | server.js: same, now also saves to DB  |
| io.emit("message", message)          | io.to(roomId).emit("message", ...)     |
| public/index.html + <script>         | app/chat/[roomId]/page.js (React)      |

## Files
- server.js              -> custom server (Next.js + Socket.IO on port 3000)
- lib/mongodb.js          -> MongoDB connection (Mongoose)
- lib/crypto.js           -> AES-256-CBC encrypt/decrypt for messages at rest
- lib/getRoomId.js        -> deterministic room ID from two user IDs
- models/Message.js       -> Mongoose schema for stored messages
- app/page.js             -> landing page to pick two user IDs (simulates your platform)
- app/chat/[roomId]/page.js -> the actual chat room UI (websocket client)

## Important note on "encryption"
This encrypts messages AT REST in MongoDB — the server has the key, encrypts
before saving, decrypts before sending to the browser. This is NOT end-to-end
encryption (the server can always read messages). If your senior specifically
wants true E2E (server never sees plaintext), that requires per-user key pairs
and client-side encryption — a different, more involved design. Confirm which
one is actually required before you present this as "done."
