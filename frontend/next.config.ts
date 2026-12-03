import type { NextConfig } from "next";

// Unde rulează backend-ul NestJS (proxy pentru /api și /public). În containerul unic e localhost:3001.
const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL || 'http://localhost:3001').replace(/\/$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  turbopack: {
    root: __dirname,
  },
  experimental: {
    proxyClientMaxBodySize: '100mb',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '3001',
        pathname: '/public/**',
      },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/:path*`,
      },
      {
        source: '/public/:path*',
        destination: `${BACKEND_URL}/public/:path*`,
      },
    ];
  },
};

export default nextConfig;
