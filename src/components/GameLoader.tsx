'use client';

import dynamic from 'next/dynamic';

const HighwayCrossGame = dynamic(() => import('./HighwayCrossGame'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'grid',
        placeItems: 'center',
        background: 'radial-gradient(circle at center, #06281e 0%, #031510 100%)',
        color: '#fde68a',
        textAlign: 'center',
        padding: '20px',
      }}
    >
      <div>
        <div
          style={{
            fontSize: '11px',
            letterSpacing: '2px',
            fontWeight: 800,
            textTransform: 'uppercase',
            marginBottom: '8px',
          }}
        >
          Gamerkie Present
        </div>
        <div style={{ fontSize: '28px', fontWeight: 900, color: '#ecfdf5' }}>
          HIGHWAY CROSS 3D
        </div>
        <p style={{ marginTop: '8px', fontSize: '13px', color: '#6ee7b7' }}>
          Loading 3D Highway Engine...
        </p>
      </div>
    </div>
  ),
});

export default function GameLoader() {
  return <HighwayCrossGame />;
}
