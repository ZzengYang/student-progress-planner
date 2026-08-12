import type { NextConfig } from "next";

// Keep pdf-parse inside the server bundle. Loading it as an external package on
// Vercel skips part of its Node canvas initialization and leaves DOMMatrix
// undefined when the function starts.
const nextConfig: NextConfig = {};

export default nextConfig;
