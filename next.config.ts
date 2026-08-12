import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep pdf-parse external so its bundled pdf.worker.mjs remains next to the
  // package at runtime. The route installs DOMMatrix before dynamically loading
  // it, so externalization is now safe and avoids broken chunk-relative paths.
  serverExternalPackages: ["@napi-rs/canvas", "pdf-parse"],
  outputFileTracingIncludes: {
    "/api/parse": [
      "./node_modules/pdf-parse/dist/pdf-parse/esm/pdf.worker.mjs",
      "./node_modules/pdf-parse/dist/pdf-parse/cjs/pdf.worker.mjs",
    ],
  },
};

export default nextConfig;
