/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Compile the workspace DB package (ships TypeScript source).
  transpilePackages: ["@artiverges/database"],
  // Prisma must run in the Node.js runtime, not be bundled.
  serverExternalPackages: ["@prisma/client", "prisma"],
  experimental: {
    // Default is 1MB; estimation-upload accepts files up to 4MB.
    serverActions: { bodySizeLimit: "5mb" },
  },
  async redirects() {
    return [
      // The referral page used to live at /refer and was Thai-only; keep old
      // links (LINE messages, printed material) working.
      { source: "/refer", destination: "/th/refer", permanent: true },
    ];
  },
  async rewrites() {
    return [
      // Legal pages for Artiverges Content Studio (the internal posting tool),
      // served as plain static HTML from public/legal. These URLs are what the
      // TikTok app review links to, so keep them stable.
      { source: "/legal/privacy", destination: "/legal/privacy.html" },
      { source: "/legal/terms", destination: "/legal/terms.html" },
    ];
  },
};

export default nextConfig;
