/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',          // موقع ثابت ينشر مجاناً على Cloudflare Pages
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};
export default nextConfig;
