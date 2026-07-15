"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getRoomId } from "../lib/getRoomId";

export default function Home() {
  const router = useRouter();
  const [myId, setMyId] = useState("");
  const [otherId, setOtherId] = useState("");

  function startChat(e) {
    e.preventDefault();
    if (!myId.trim() || !otherId.trim()) return;
    const roomId = getRoomId(myId.trim(), otherId.trim());
    // pass "myId" along as a query param so the chat page knows who's sending
    router.push(`/chat/${roomId}?sender=${encodeURIComponent(myId.trim())}`);
  }

  return (
    <main style={styles.main}>
      <div style={styles.card}>
        <h1 style={styles.title}>Start a chat</h1>
        <p style={styles.subtitle}>
          In your real app, these IDs come from your existing user platform/auth.
          This page just simulates picking two users.
        </p>
        <form onSubmit={startChat} style={styles.form}>
          <label style={styles.label}>
            Your user ID
            <input
              style={styles.input}
              value={myId}
              onChange={(e) => setMyId(e.target.value)}
              placeholder="e.g. user_123"
            />
          </label>
          <label style={styles.label}>
            Other user&apos;s ID
            <input
              style={styles.input}
              value={otherId}
              onChange={(e) => setOtherId(e.target.value)}
              placeholder="e.g. user_456"
            />
          </label>
          <button style={styles.button} type="submit">
            Enter room
          </button>
        </form>
      </div>
    </main>
  );
}

const styles = {
  main: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#0f1115",
  },
  card: {
    background: "#171a21",
    border: "1px solid #262b36",
    borderRadius: 12,
    padding: 32,
    width: 360,
  },
  title: { color: "#eef1f6", margin: "0 0 6px", fontSize: 22 },
  subtitle: { color: "#8a93a6", fontSize: 13, lineHeight: 1.5, margin: "0 0 20px" },
  form: { display: "flex", flexDirection: "column", gap: 14 },
  label: { display: "flex", flexDirection: "column", gap: 6, color: "#cfd4dd", fontSize: 13 },
  input: {
    padding: "10px 12px",
    borderRadius: 8,
    border: "1px solid #2c3140",
    background: "#0f1115",
    color: "#eef1f6",
    fontSize: 14,
    outline: "none",
  },
  button: {
    marginTop: 6,
    padding: "10px 14px",
    borderRadius: 8,
    border: "none",
    background: "#4f7cff",
    color: "white",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
};
