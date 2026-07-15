// models/Message.js
const mongoose = require("mongoose");

const MessageSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    sender: { type: String, required: true },
    message: { type: String, required: true }, // stored ENCRYPTED
  },
  { timestamps: true } // adds createdAt, updatedAt
);

// Prevent model overwrite errors during Next.js hot reload
module.exports = mongoose.models.Message || mongoose.model("Message", MessageSchema);
