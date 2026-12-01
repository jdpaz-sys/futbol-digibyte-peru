import type { NextConfig } from "next";
import { SITE_CONFIG } from "./src/shared/site-config";

const isProduction = process.env.NODE_ENV === "production";
const apiUrl = new URL(SITE_CONFIG.apiBaseUrl);
const apiPort = apiUrl.port || "8080";

function contentSecurityPolicy(lanHost?: string): string {
  const developmentHosts = ["localhost", "127.0.0.1", ...(lanHost ? [lanHost] : [])];
  const developmentApiOrigins = isProduction
    ? []
    : developmentHosts.flatMap((host) => [
        `http://${host}:${apiPort}`,
        `https://${host}:${apiPort}`,
        `http://${host}:8080`,
      ]);
  const apiOrigins = [...new Set([apiUrl.origin, ...developmentApiOrigins])].join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${apiOrigins}`,
    `connect-src 'self' ${apiOrigins}${isProduction ? "" : " ws: wss:"}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ["192.168.1.9", "localhost", "127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(self), microphone=(), payment=(), usb=()",
          },
          { key: "Content-Security-Policy", value: contentSecurityPolicy() },
          ...(isProduction
            ? [{
                key: "Strict-Transport-Security",
                value: "max-age=31536000",
              }]
            : []),
        ],
      },
      ...(!isProduction
        ? [{
            source: "/:path*",
            has: [{ type: "host" as const, value: "(?<lanHost>192\\.168\\.\\d{1,3}\\.\\d{1,3})" }],
            headers: [
              { key: "Content-Security-Policy", value: contentSecurityPolicy(":lanHost") },
            ],
          }]
        : []),
      {
        source: "/media/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
          {
            key: "Accept-Ranges",
            value: "bytes",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
