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
