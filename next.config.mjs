const imageHosts = [process.env.R2_PUBLIC_URL, ...(process.env.IMAGE_REMOTE_HOSTS || "").split(",")]
 .filter(Boolean).map(value => { try { return new URL(value.includes("://") ? value : "https://" + value).hostname; } catch { return null; } }).filter(Boolean);
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_IMAGE_HOSTS: imageHosts.join(",") },
  images: {
    // Optimize only configured hosts; local /uploads paths need no pattern.
    remotePatterns: [
      ...imageHosts.map(hostname => ({ protocol: "https", hostname }))
    ],
    // Serve modern formats — much smaller than JPEG/PNG for the same quality.
    formats: ["image/avif", "image/webp"],
    // Small widths our thumbnails actually use (keeps the optimizer cache lean).
    imageSizes: [48, 64, 96, 128, 180, 240, 300],
    deviceSizes: [360, 480, 640, 828, 1080, 1200],
    // Short cache for derivatives; uploads retain unique URLs and originals.
    minimumCacheTTL: 86400,
  },
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
    // Put the site's CSS inside the HTML instead of a separate render-blocking request.
    inlineCss: true,
    // Client router cache. dynamic: 0 — the old 30s made admin show stale order
    // lists (new orders missing) when clicking between pages; shop pages are
    // server-cached and fast anyway, and back/forward still reuses history.
    // static: 60s for fully-prefetched pages (shop Prev/Next), kept short so a
    // just-out-of-stock item can't linger.
    staleTimes: {
      dynamic: 0,
      static: 60,
    },
  },
  // Note: per-file Cache-Control headers are set inside the /uploads/[...path]
  // route handler so 404s aren't cached as immutable (which previously caused
  // failed image loads to stick across reloads).
  // The AI helper was removed (Sep 2026); send old links and search results to the shop.
  async redirects() {
    return [
      { source: "/ai-helper/:path*", destination: "/shop", permanent: true },
      // The one-product "Machines" category was removed (Oct 2026); its product moved to Tools & Accessories.
      { source: "/category/machines", destination: "/machines", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Stop the site being framed by other origins (clickjacking)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Stop MIME-sniffing of responses
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Don't leak full URLs to third-party sites
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Lock down powerful browser features we don't use
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default nextConfig;
