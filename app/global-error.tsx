"use client";

// Last-resort boundary — catches errors in the root layout itself, so it
// must render its own <html>/<body> and can't rely on globals.css classes
// being applied. Keep styles inline.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          background: "linear-gradient(135deg, #e0f7fa, #f3e8ff)",
          color: "#211b3d",
        }}
      >
        <div style={{ textAlign: "center", padding: "2rem", maxWidth: "28rem" }}>
          <div style={{ fontSize: "3.5rem", marginBottom: "1rem" }}>🫧</div>
          <h1 style={{ fontSize: "1.75rem", marginBottom: "0.75rem" }}>Something went wrong</h1>
          <p style={{ color: "#5a5278", marginBottom: "1.5rem", lineHeight: 1.6 }}>
            The site hit an unexpected error. Please try again.
          </p>
          <button
            onClick={reset}
            style={{
              background: "linear-gradient(135deg, #fbbf24, #ff2d78, #d946ef)",
              color: "#fff",
              border: "none",
              borderRadius: "9999px",
              padding: "0.8rem 2rem",
              fontSize: "1rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
