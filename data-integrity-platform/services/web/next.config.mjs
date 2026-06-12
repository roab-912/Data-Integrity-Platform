/** @type {import('next').NextConfig} */
const nextConfig = {
  // Produces a self-contained server bundle for a slim Docker image.
  output: "standalone",
  // The lockfile-less monorepo root confuses Next's workspace inference; pin it.
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
