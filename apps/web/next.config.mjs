import { securityHeaders } from './lib/security-headers.mjs';

// Kept in sync with PHOTO_MEDIA_BASE_URL in scripts/social/lib/queue.mjs by
// scripts/social/lfs-media.test.ts (the app must not import from scripts/).
export const PHOTO_MEDIA_BASE_URL =
  'https://media.githubusercontent.com/media/JW-Incorporated/swift2/main/apps/web/public';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source; Next must transpile them.
  transpilePackages: ['@swift2/shared', '@swift2/core', '@swift2/ui'],
  // /api/share-card reads its vendored fonts with fs at runtime (nft can't
  // see through the import.meta.url-relative path), so ship them explicitly.
  outputFileTracingIncludes: {
    '/api/share-card': ['./lib/longlive/share-fonts/**/*'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 2678400,
    // YouTube poster thumbnails for the click-to-play music-video facade.
    remotePatterns: [{ protocol: 'https', hostname: 'i.ytimg.com' }],
  },
  // The social photo library lives in Git LFS (docs/decisions.md 2026-10-07):
  // the real bytes are served by GitHub's LFS media endpoint, never by this
  // site. Checkouts hold 131-byte pointers (.lfsconfig fetchexclude, no
  // workflow uses `lfs: true`), and apps/web/.vercelignore does NOT keep them
  // out of a Git-integration deployment — it only filters a CLI upload — so
  // the pointer files ship in public/ and were served as 131-byte
  // `image/jpeg` bodies (#6964). redirects() is evaluated before the
  // filesystem, so this sends those paths to the real bytes instead.
  // Temporary (307), not permanent: the media host is a deploy detail and a
  // 308 would be cached hard by every client that ever hit it.
  async redirects() {
    return [
      {
        source: '/social/library/photos/:path*',
        destination: `${PHOTO_MEDIA_BASE_URL}/social/library/photos/:path*`,
        permanent: false,
      },
      // The social video library (issue #7318) is stored and served the same way.
      {
        source: '/social/library/video/:path*',
        destination: `${PHOTO_MEDIA_BASE_URL}/social/library/video/:path*`,
        permanent: false,
      },
    ];
  },

  // Static security response headers. The dynamic nonce-based CSP is set by
  // proxy.ts before the App Router renders each page.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders(),
      },
      // Self-hosted fonts are content-hashed (build-fonts.mjs): cache forever,
      // as next/font's own assets were.
      {
        source: '/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      // The content bundle is public, static, cookie-less: the app's DOM host
      // (opaque `null` origin) reads it cross-origin. `*` only — never on /api
      // or HTML routes. No Vary/Allow-* (simple GETs need no preflight). The
      // loader reads no non-safelisted response header, so nothing is exposed.
      {
        source: '/content/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
      // Same rule for the Current tier's public read route and the share-card
      // PNG (GET, cookie-less): the app's DOM host reads them cross-origin
      // (One UI WP2.3-F). The rest of /api stays same-origin only.
      {
        source: '/vault/live/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
      {
        source: '/api/share-card',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ];
  },
};

export default nextConfig;
