import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  serverExternalPackages: [
    "@node-rs/argon2",
    "@napi-rs/canvas",
    "mysql2",
    "unpdf",
    "mammoth",
    "heic-convert",
    "pdf-lib",
  ],
  experimental: {
    agentUpgrade: false,
    serverActions: {
      bodySizeLimit: "48mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
