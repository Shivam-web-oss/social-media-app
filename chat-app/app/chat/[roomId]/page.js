"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { io } from "socket.io-client";

export default function ChatRoom() {
  const { roomId } = useParams();
  const searchParams = useSearchParams();
  const sender = searchParams.get("sender") || "anonymous";

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    // Connect to the SAME origin/port — server.js runs Socket.IO on :3000 too
    const socket = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("join-room", { roomId });
    });

    socket.on("disconnect", () => setConnected(false));

    // Past messages, loaded + decrypted server-side, sent once on join
    socket.on("room-history", (history) => {
      setMessages(history);
    });

    // New live messages (already plain text, decrypted server-side before broadcast)
    socket.on("message", (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    return () => {
      socket.disconnect();
    };
  }, [roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function sendMessage(e) {
    e.preventDefault();
    if (!input.trim()) return;
    socketRef.current.emit("user-message", {
      roomId,
      sender,
      message: input.trim(),
    });
    setInput("");
  }

  return (
    <main style={styles.main}>
      <header style={styles.header}>
        <div>
          <div style={styles.roomLabel}>Room</div>
          <div style={styles.roomId}>{roomId}</div>
        </div>
        <div style={styles.status}>
          <span style={{ ...styles.dot, background: connected ? "#3ddc84" : "#ff5c5c" }} />
          {connected ? "Connected" : "Disconnected"}
        </div>
      </header>

      <div style={styles.messages}>
        {messages.length === 0 && (
          <div style={styles.empty}>No messages yet. Say hello.</div>
        )}
        {messages.map((m) => (
          <div
            key={m._id}
            style={{
              ...styles.bubbleRow,
              justifyContent: m.sender === sender ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={{
                ...styles.bubble,
                background: m.sender === sender ? "#4f7cff" : "#1f2430",
              }}
            >
              <div style={styles.bubbleSender}>{m.sender}</div>
              <div style={styles.bubbleText}>{m.message}</div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={sendMessage} style={styles.form}>
        <input
          style={styles.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter message"
        />
        <button style={styles.button} type="submit">
          Send
        </button>
      </form>
    </main>
  );
}

const styles = {
  main: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#0f1115",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 20px",
    borderBottom: "1px solid #262b36",
  },
  roomLabel: { fontSize: 11, color: "#6f7889", textTransform: "uppercase", letterSpacing: 0.5 },
  roomId: { fontSize: 14, color: "#eef1f6", fontFamily: "monospace" },
  status: { display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#9aa3b2" },
  dot: { width: 8, height: 8, borderRadius: "50%" },
  messages: {
    flex: 1,
    overflowY: "auto",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  empty: { color: "#5b6273", fontSize: 13, textAlign: "center", marginTop: 40 },
  bubbleRow: { display: "flex" },
  bubble: { maxWidth: "70%", borderRadius: 12, padding: "8px 12px" },
  bubbleSender: { fontSize: 10, color: "rgba(255,255,255,0.6)", marginBottom: 2 },
  bubbleText: { fontSize: 14, color: "#fff", lineHeight: 1.4, wordBreak: "break-word" },
  form: {
    display: "flex",
    gap: 10,
    padding: "16px 20px",
    borderTop: "1px solid #262b36",
  },
  input: {
    flex: 1,
    padding: "10px 14px",
    borderRadius: 8,
    border: "1px solid #2c3140",
    background: "#171a21",
    color: "#eef1f6",
    fontSize: 14,
    outline: "none",
  },
  button: {
    padding: "10px 18px",
    borderRadius: 8,
    border: "none",
    background: "#4f7cff",
    color: "white",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
};
