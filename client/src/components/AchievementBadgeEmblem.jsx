import { useId } from 'react';

// Bespoke metallic achievement emblems crafted for TraceWise.
// Shares TraceWise's precision-instrument DNA: bevelled metal housings,
// calibrated dial ticks, orbital telemetry rings, and a binary-search
// array-bisection crest around a central target diamond.

const METAL_THEMES = {
  bronze: {
    rim0: '#f5d2b5',
    rim1: '#c68350',
    rim2: '#6e3f1c',
    rim3: '#a86b3d',
    face0: '#2d241e',
    face1: '#151210',
    crest0: '#fae0c8',
    crest1: '#cf8e5a',
    crest2: '#804c24',
    accent: '#e2a979',
    glow: 'rgba(206, 138, 84, 0.32)',
  },
  silver: {
    rim0: '#ffffff',
    rim1: '#cfd4d8',
    rim2: '#565c61',
    rim3: '#9da3a8',
    face0: '#272b2f',
    face1: '#121518',
    crest0: '#ffffff',
    crest1: '#cfd4d8',
    crest2: '#757c82',
    accent: '#e3e7ea',
    glow: 'rgba(215, 222, 228, 0.30)',
  },
  gold: {
    rim0: '#fff6de',
    rim1: '#e6c98e',
    rim2: '#6a5023',
    rim3: '#bfa067',
    face0: '#2b251a',
    face1: '#13110d',
    crest0: '#fff8e6',
    crest1: '#e4c789',
    crest2: '#9a773c',
    accent: '#f3e7c9',
    glow: 'rgba(232, 203, 144, 0.42)',
  },
};

function regularPolygonPoints(cx, cy, r, sides, rotationDeg = -90) {
  const pts = [];
  for (let i = 0; i < sides; i += 1) {
    const rad = ((rotationDeg + (i * 360) / sides) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function DialTicks({ count, rOuter, rInner, majorEvery, stroke }) {
  return Array.from({ length: count }, (_, i) => {
    const rad = (i * 2 * Math.PI) / count - Math.PI / 2;
    const isMajor = i % majorEvery === 0;
    const r1 = isMajor ? rInner - 2.2 : rInner;
    return (
      <line
        key={i}
        x1={(60 + Math.cos(rad) * r1).toFixed(2)}
        y1={(60 + Math.sin(rad) * r1).toFixed(2)}
        x2={(60 + Math.cos(rad) * rOuter).toFixed(2)}
        y2={(60 + Math.sin(rad) * rOuter).toFixed(2)}
        stroke={stroke}
        strokeWidth={isMajor ? '1.35' : '0.75'}
        strokeOpacity={isMajor ? '0.82' : '0.38'}
        strokeLinecap="round"
      />
    );
  });
}

export default function AchievementBadgeEmblem({ tier = 'bronze', unlocked = false }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (name) => `emblem-${uid}-${name}`;
  const theme = METAL_THEMES[tier] ?? METAL_THEMES.bronze;

  const isGold = tier === 'gold';
  const isSilver = tier === 'silver';
  const tickCount = isGold ? 36 : isSilver ? 24 : 16;
  const majorEvery = isGold ? 3 : isSilver ? 2 : 4;

  return (
    <span
      className={`emblem emblem--${tier}`}
      data-unlocked={unlocked}
      aria-hidden="true"
    >
      <svg className="emblem__svg" viewBox="0 0 120 120" focusable="false">
        <defs>
          <linearGradient id={id('rim')} x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor={theme.rim0} />
            <stop offset="38%" stopColor={theme.rim1} />
            <stop offset="72%" stopColor={theme.rim2} />
            <stop offset="100%" stopColor={theme.rim3} />
          </linearGradient>

          <linearGradient id={id('face')} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={theme.face0} />
            <stop offset="100%" stopColor={theme.face1} />
          </linearGradient>

          <linearGradient id={id('crest')} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={theme.crest0} />
            <stop offset="50%" stopColor={theme.crest1} />
            <stop offset="100%" stopColor={theme.crest2} />
          </linearGradient>

          <radialGradient id={id('aura')} cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor={theme.glow} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>

          <linearGradient id={id('sheen')} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
            <stop offset="45%" stopColor="rgba(255,255,255,0.03)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>

        {/* Subtle ambient aura */}
        {unlocked && <circle cx="60" cy="60" r="56" fill={`url(#${id('aura')})`} />}

        {/* Gold orbital ring (back) */}
        {isGold && (
          <ellipse
            cx="60"
            cy="60"
            rx="53"
            ry="18"
            transform="rotate(-22 60 60)"
            fill="none"
            stroke={theme.accent}
            strokeOpacity={unlocked ? '0.42' : '0.18'}
            strokeWidth="1.2"
          />
        )}

        {/* Recessed housing socket */}
        <circle cx="60" cy="60" r="46" fill="#07080a" />

        {/* Outer metallic bezel (distinct silhouette per tier) */}
        {isGold ? (
          <>
            {/* Octagonal sovereign bezel + cardinal lugs */}
            <polygon
              points={regularPolygonPoints(60, 60, 44.5, 8, -67.5)}
              fill={`url(#${id('rim')})`}
            />
            <polygon
              points={regularPolygonPoints(60, 60, 41.2, 8, -67.5)}
              fill="#0c0e11"
            />
            <circle cx="60" cy="60" r="38.5" fill={`url(#${id('rim')})`} />
            {[0, 90, 180, 270].map((deg) => (
              <rect
                key={deg}
                x="57"
                y="12"
                width="6"
                height="6.5"
                rx="1.5"
                fill={`url(#${id('crest')})`}
                transform={`rotate(${deg} 60 60)`}
              />
            ))}
          </>
        ) : isSilver ? (
          <>
            {/* Dodecagonal machined steel bezel */}
            <polygon
              points={regularPolygonPoints(60, 60, 44, 12, -90)}
              fill={`url(#${id('rim')})`}
            />
            <circle cx="60" cy="60" r="40" fill="#0d0f12" />
            <circle
              cx="60"
              cy="60"
              r="38.2"
              fill="none"
              stroke={`url(#${id('rim')})`}
              strokeWidth="2.4"
            />
          </>
        ) : (
          <>
            {/* Circular bevelled bronze bezel with riveted collar */}
            <circle cx="60" cy="60" r="43.5" fill={`url(#${id('rim')})`} />
            <circle cx="60" cy="60" r="39.5" fill="#0c0d0f" />
            <circle
              cx="60"
              cy="60"
              r="38"
              fill="none"
              stroke={`url(#${id('rim')})`}
              strokeWidth="1.8"
            />
          </>
        )}

        {/* Inner dark dial face */}
        <circle cx="60" cy="60" r="35.5" fill={`url(#${id('face')})`} />
        <path d="M32 38a34 34 0 0 1 52 -6l-44 48a34 34 0 0 1 -8 -42Z" fill={`url(#${id('sheen')})`} />

        {/* Calibrated dial ticks */}
        <DialTicks
          count={tickCount}
          rOuter={34.5}
          rInner={31.2}
          majorEvery={majorEvery}
          stroke={theme.accent}
        />

        {/* Inner hairline ring */}
        <circle
          cx="60"
          cy="60"
          r="25.5"
          fill="none"
          stroke={theme.accent}
          strokeOpacity="0.28"
          strokeWidth="0.9"
        />

        {/* Tier-specific binary-search emblem crest */}
        {tier === 'bronze' && (
          <g>
            {/* Left & right range brackets + central target diamond */}
            <path
              d="M41 51h-4v18h4M79 51h4v18h-4"
              fill="none"
              stroke={`url(#${id('crest')})`}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line
              x1="44"
              y1="60"
              x2="51.5"
              y2="60"
              stroke={theme.accent}
              strokeOpacity="0.65"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <line
              x1="68.5"
              y1="60"
              x2="76"
              y2="60"
              stroke={theme.accent}
              strokeOpacity="0.65"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <polygon
              points="60,48 70,60 60,72 50,60"
              fill={`url(#${id('crest')})`}
              stroke="#1a1109"
              strokeWidth="1"
            />
            <polygon points="60,54 65,60 60,66 55,60" fill="#1b120b" opacity="0.5" />
          </g>
        )}

        {tier === 'silver' && (
          <g>
            {/* Twin converging halving chevrons + faceted prism core */}
            <path
              d="M36 52l7 8-7 8M84 52l-7 8 7 8"
              fill="none"
              stroke={`url(#${id('crest')})`}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M44 48h5v24h-5M76 48h-5v24h5"
              fill="none"
              stroke={theme.accent}
              strokeOpacity="0.65"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon
              points="60,44.5 72.5,60 60,75.5 47.5,60"
              fill={`url(#${id('crest')})`}
              stroke="#1a1d20"
              strokeWidth="1"
            />
            <polygon points="60,44.5 72.5,60 60,60" fill="rgba(255,255,255,0.35)" />
            <polygon points="60,60 47.5,60 60,75.5" fill="rgba(0,0,0,0.22)" />
            <circle cx="60" cy="60" r="3.2" fill="#171a1d" />
          </g>
        )}

        {tier === 'gold' && (
          <g>
            {/* Crowned binary-search winged crest + faceted sovereign star-diamond */}
            <path
              d="M34 50l5 4-3 6 3 6-5 4M86 50l-5 4 3 6-3 6 5 4"
              fill="none"
              stroke={`url(#${id('crest')})`}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Top precision crown triad */}
            <polygon points="60,36 63.5,42.5 56.5,42.5" fill={`url(#${id('crest')})`} />
            <polygon points="50,39.5 54,44 49,45" fill={theme.accent} opacity="0.85" />
            <polygon points="70,39.5 71,45 66,44" fill={theme.accent} opacity="0.85" />
            {/* Central faceted diamond */}
            <polygon
              points="60,45 74,60 60,75 46,60"
              fill={`url(#${id('crest')})`}
              stroke="#3b2c12"
              strokeWidth="1"
            />
            <polygon points="60,45 74,60 60,60" fill="rgba(255,255,255,0.42)" />
            <polygon points="60,60 46,60 60,75" fill="rgba(64,45,15,0.28)" />
            <polygon points="60,53 66,60 60,67 54,60" fill="#1a1409" />
            <polygon points="60,55.5 63.5,60 60,64.5 56.5,60" fill={theme.crest0} />
            {/* Orbiting satellite pip */}
            <circle
              cx="102"
              cy="43"
              r="2.8"
              fill={theme.crest0}
              opacity={unlocked ? '0.95' : '0.35'}
            />
          </g>
        )}
      </svg>
    </span>
  );
}
