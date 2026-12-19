import GameLoader from '../components/GameLoader';

const SITE_URL = 'https://play.gamerkie.com/highway-cross-3d';

const videoGameSchema = {
  '@context': 'https://schema.org',
  '@type': 'VideoGame',
  name: 'Highway Cross 3D',
  url: SITE_URL,
  author: {
    '@type': 'Organization',
    name: 'Gamerkie Present',
    url: 'https://gamerkie.com',
  },
  publisher: {
    '@type': 'Organization',
    name: 'Gamerkie',
    url: 'https://gamerkie.com',
  },
  genre: ['Arcade', 'Action', '3D Endless Runner', 'Traffic Crossing'],
  gamePlatform: ['Web Browser', 'Mobile Browser', 'Desktop Browser'],
  operatingSystem: 'Any (HTML5 / WebGL)',
  applicationCategory: 'Game',
  playMode: 'SinglePlayer',
  isAccessibleForFree: true,
  inLanguage: 'en',
  description:
    'Highway Cross 3D is a realistic 60 FPS WebGL traffic crossing game featuring Endless, Levels, Time Rush, and Night Storm modes with Far and Close camera angles.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
    availability: 'https://schema.org/InStock',
  },
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How do you play Highway Cross 3D on mobile and desktop?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'On desktop, use Arrow Keys, WASD, or Space to cross lanes and press C to switch between Far and Close camera views. On mobile, tap anywhere to step forward, swipe in any direction, or use the built-in D-Pad.',
      },
    },
    {
      '@type': 'Question',
      name: 'What game modes are available in Highway Cross 3D?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Highway Cross 3D includes four distinct modes: Endless Highway with dynamic day-to-sunset lighting, unlimited procedural Levels with a Finish Plaza, Time Rush with glowing Time Orbs, and Night Storm with rain, neon headlights, and 2x Coin rewards.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I switch between Portrait and Landscape or Far and Close camera?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Highway Cross 3D opens with Far Camera and Portrait mode by default for maximum traffic visibility, and you can toggle Close Camera or Landscape orientation anytime from the Home Page or Top HUD.',
      },
    },
  ],
};

export default function HomePage() {
  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(videoGameSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* Instant Fullscreen 3D Game (Client-Side WebGL) */}
      <GameLoader />

      {/* Server-Rendered Semantic SEO Guide & FAQ (Indexed by Google, Viewable via Guide Button) */}
      <article className="seo-article">
        <h1>Highway Cross 3D — Realistic 3D Road Crossing Game Online</h1>
        <p>
          <strong>Highway Cross 3D</strong> by <strong>Gamerkie Present</strong> is an ultra-smooth 60 FPS browser road crossing game built with Three.js WebGL and procedural 3D graphics. Time your moves across multi-lane highways, busy city avenues, express railway tracks, and rainy midnight roads without installing any app.
        </p>

        <h2>4 Action-Packed 3D Game Modes</h2>
        <ul>
          <li>
            <strong>Endless Highway:</strong> Push your reflexes across infinite procedural lanes with smooth daylight-to-sunset atmosphere transitions and persistent localStorage high-score tracking.
          </li>
          <li>
            <strong>Levels Career:</strong> Conquer unlimited progressive city stages with zebra crossings, raised sidewalks, and faster traffic until you reach the golden checkered Finish Plaza.
          </li>
          <li>
            <strong>Time Rush:</strong> Race against a 25-second countdown on a golden sunset speedway. Grab glowing emerald Time Orbs (+4 seconds) while weaving through speeding trucks and buses.
          </li>
          <li>
            <strong>Night Storm (2X Coins):</strong> Brave heavy rain, glowing headlights, warm streetlamps, and flashing police cruisers on a reflective night expressway to earn double coins on every pickup and near-miss.
          </li>
        </ul>

        <h2>Controls, Camera Views &amp; Pro Tips</h2>
        <ul>
          <li>
            <strong>Far &amp; Close Camera:</strong> Starts in <em>Far View</em> so you can read oncoming traffic several lanes ahead. Switch to <em>Close View</em> anytime via the HUD button or by pressing <code>C</code>.
          </li>
          <li>
            <strong>Portrait &amp; Landscape Support:</strong> Default Portrait layout adapts cleanly to one-hand mobile play, with instant Landscape mode switching available on both the Home Page and HUD.
          </li>
          <li>
            <strong>Near-Miss Combos:</strong> Step off a road lane right as a vehicle passes to score Near-Miss Bonus coins and unlock all 5 custom 3D runner skins.
          </li>
        </ul>

        <h2>Frequently Asked Questions</h2>
        <div className="seo-faq">
          <h3>How do you play Highway Cross 3D on mobile and desktop?</h3>
          <p>
            Desktop players can use Arrow Keys, WASD, or Spacebar to hop across traffic and press P or Escape to pause. Mobile players can tap anywhere to step forward, swipe left/right/back, or enable the ergonomic on-screen D-Pad.
          </p>
        </div>
        <div className="seo-faq">
          <h3>Does Highway Cross 3D save my progress and unlocked skins?</h3>
          <p>
            Yes. Your current Career Level, best Endless/Time Rush/Night Storm scores, collected coins, unlocked skins, camera angle, and audio settings automatically save in your browser via localStorage.
          </p>
        </div>
        <div className="seo-faq">
          <h3>Is Highway Cross 3D free to play without downloading?</h3>
          <p>
            Yes, Highway Cross 3D runs 100% free inside Chrome, Safari, Edge, and Firefox on Android, iOS, and PC with zero downloads required.
          </p>
        </div>
      </article>
    </main>
  );
}
