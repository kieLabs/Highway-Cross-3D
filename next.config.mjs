/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  // Agar aapka link https://username.github.io/REPO-NAME/ hai,
  // to neeche '/REPO-NAME' mein apna exact GitHub repository naam likho.
  // Agar custom domain ke root par host kar rahe ho, to basePath line hata do.
  basePath: '/Highway-Cross-3D',
};

export default nextConfig;
