// app/layout.js
export const metadata = {
  title: "Chat App",
  description: "Realtime encrypted chat",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
