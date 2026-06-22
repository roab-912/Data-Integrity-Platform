/** @type {import('next').NextConfig} */
const nextConfig = {
  // Produces a self-contained server bundle for a slim Docker image.
  output: "standalone",
  // The lockfile-less monorepo root confuses Next's workspace inference; pin it.
  outputFileTracingRoot: process.cwd(),
  // Keep the logging stack out of the webpack bundle (worker threads / dynamic
  // requires) — they run server-side only and are traced into the standalone build.
  serverExternalPackages: ["pino", "pino-pretty", "rotating-file-stream", "thread-stream"],
};

export default nextConfig;
