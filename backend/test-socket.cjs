const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");

const token = jwt.sign({ userId: 1, role: "USER", isEmailVerified: true, isPhoneVerified: true, profileCompleted: true, onboardingCompleted: true }, "cf64e792102d1545668394b11909ec576ea55acdff133b3b5c8c3e136b5b5ab9");

const socket = io("http://localhost:3001", {
  auth: { token },
  transports: ["websocket"]
});

socket.on("connect", () => {
  console.log("Connected!");
  process.exit(0);
});

socket.on("connect_error", (err) => {
  console.error("Connection error:", err.message);
  process.exit(1);
});
