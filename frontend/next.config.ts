import type { NextConfig } from "next";
import path from "node:path";

// React's development build uses eval() for debugging features (such as
// reconstructing call stacks), which a strict script-src blocks. Production
// never uses eval, so it stays disallowed there.
const isDev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  // npm workspaces hoist shared deps (including `next` itself) to the
  // monorepo root's node_modules, one level above this project — point
  // Turbopack there instead of guessing from unrelated lockfiles on disk.
  turbopack: {
    root: path.join(__dirname, ".."),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              // Next.js injects its own inline bootstrap/hydration scripts.
              isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https:",
              "font-src 'self' data:",
              "connect-src 'self' https://ai-careerforge-backend-mfcs.onrender.com http://localhost:3001",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
