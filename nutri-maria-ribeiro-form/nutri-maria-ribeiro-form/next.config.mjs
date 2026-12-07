/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'storage.tally.so' }],
  },
};
export default nextConfig;
