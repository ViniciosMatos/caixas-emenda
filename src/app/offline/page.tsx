"use client";

import { useEffect } from "react";

export default function OfflinePage() {
  useEffect(() => {
    const handler = () => window.location.reload();
    window.addEventListener("online", handler);
    return () => window.removeEventListener("online", handler);
  }, []);

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "#09090b",
      }}
    >
      <div
        style={{
          background: "#18181b",
          border: "1px solid #27272a",
          borderRadius: "20px",
          padding: "40px 32px",
          maxWidth: "360px",
          width: "100%",
          textAlign: "center",
          boxShadow: "0 25px 50px -12px rgba(0,0,0,.5)",
        }}
      >
        {/* Ícone sem-wifi */}
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: "50%",
            background: "#27272a",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 24px",
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="#a1a1aa"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ width: 36, height: 36 }}
          >
            <line x1="1" y1="1" x2="23" y2="23" />
            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" />
            <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39" />
            <path d="M10.71 5.05A16 16 0 0 1 22.56 9" />
            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
            <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
            <line x1="12" y1="20" x2="12.01" y2="20" />
          </svg>
        </div>

        <h1
          style={{
            fontSize: "1.25rem",
            fontWeight: 700,
            color: "#f4f4f5",
            marginBottom: 8,
          }}
        >
          Sem conexão
        </h1>

        <p
          style={{
            fontSize: "0.875rem",
            color: "#71717a",
            lineHeight: 1.6,
            marginBottom: 28,
          }}
        >
          Esta tela precisa de internet para carregar.
          <br />
          Verifique sua conexão e tente novamente.
        </p>

        <button
          onClick={() => window.location.reload()}
          style={{
            display: "inline-block",
            padding: "12px 24px",
            background: "#3f3f46",
            color: "#f4f4f5",
            borderRadius: 10,
            fontSize: "0.875rem",
            fontWeight: 500,
            border: "1px solid #52525b",
            cursor: "pointer",
          }}
        >
          Tentar novamente
        </button>

        <p
          style={{
            marginTop: 24,
            fontSize: "0.75rem",
            color: "#52525b",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <span
            style={{
              display: "inline-block",
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#ef4444",
            }}
          />
          Offline
        </p>
      </div>
    </div>
  );
}
