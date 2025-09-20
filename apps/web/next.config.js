/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    appDir: true,
  },
  transpilePackages: ['@kuya-art/db', '@kuya-art/types'],
  images: {
    domains: ['localhost'],
  },
}

module.exports = nextConfig
