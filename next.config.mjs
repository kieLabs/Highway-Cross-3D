/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    unoptimized: true,
  },
  // Agar GitHub Pages par static deploy karna ho to neeche wali line uncomment karein:
  // output: 'export',
};

export default nextConfig;
