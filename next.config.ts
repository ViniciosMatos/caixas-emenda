import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  customWorkerSrc: "worker",
  fallbacks: {
    document: "/offline",
  },
  workboxOptions: {
    disableDevLogs: true,
    // Precache explícito de todas as rotas do técnico
    additionalManifestEntries: [
      { url: "/", revision: null },
      { url: "/tecnico", revision: null },
      { url: "/tecnico/os/nova", revision: null },
      { url: "/offline", revision: null },
    ],
    // NetworkFirst para navegação: tenta rede, cai no cache se offline
    runtimeCaching: [
      {
        urlPattern: /^https?.*/,
        handler: "NetworkFirst",
        options: {
          cacheName: "offlineCache",
          expiration: {
            maxEntries: 200,
            maxAgeSeconds: 7 * 24 * 60 * 60, // 7 dias
          },
          networkTimeoutSeconds: 10,
        },
      },
    ],
  },
});

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "26.46.182.121",
    "192.168.2.116",
    "tux-dealt-old.ngrok-free.dev",
    "instalacao-six.vercel.app",
    "instalacao-cto.vercel.app",
  ],
};

export default withPWA(nextConfig);
