import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined, // Docker image only (see Dockerfile)
  allowedDevOrigins: ["127.0.0.1"], // dev only: opening the app via 127.0.0.1 instead of localhost
  distDir: process.env.NEXT_DIST_DIR ?? ".next", // e2e builds into its own folder so it never clobbers a running `next dev`
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
