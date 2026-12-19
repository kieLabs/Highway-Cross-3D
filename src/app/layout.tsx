import type { Metadata, Viewport } from 'next';
import './globals.css';

const SITE_URL = 'https://play.gamerkie.com/highway-cross-3d';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#031510',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Highway Cross 3D — Play Realistic Road Crossing Traffic Game Online Free | Gamerkie',
  description:
    'Play Highway Cross 3D free online in your browser! Dodge high-speed cars, trucks, police cruisers & express trains across Endless, Levels, Time Rush & Night Storm modes in smooth 60 FPS 3D.',
  keywords: [
    'Highway Cross 3D',
    'road crossing game 3D',
    'crossy road traffic game online',
    'free 3D browser game',
    'HTML5 Three.js road cross game',
    'Gamerkie games',
    'mobile portrait road cross game',
  ],
  authors: [{ name: 'Gamerkie Present' }],
  creator: 'Gamerkie Present',
  publisher: 'Gamerkie.com',
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: 'Highway Cross 3D — Realistic 3D Road Crossing Game | Gamerkie Present',
    description:
      'Dodge highway traffic, express trains, and night storms in 4 action-packed 3D modes. Instant play on mobile and desktop with zero downloads.',
    url: SITE_URL,
    siteName: 'Gamerkie',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Highway Cross 3D — Play Free 3D Traffic Crossing Game',
    description:
      'Endless, Levels, Time Rush & Night Storm modes in ultra-smooth 60 FPS 3D. Play instantly on Gamerkie.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
