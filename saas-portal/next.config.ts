import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  // Add this block to allow your external domain
  allowedDevOrigins: [
    'server-m.plumix.agency', 
    'localhost:3767'
  ],
};

export default nextConfig;