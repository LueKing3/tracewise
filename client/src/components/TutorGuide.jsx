import { useId } from 'react';
import { useInView } from '../hooks/useInView.js';

// The tutor's visual presence: a small precision-built guide with a dark metal
// casing, a glass visor, two light indicators and a fine orbital ring. It is
// drawn entirely in SVG and CSS (no image downloads).
//
// It is decorative (aria-hidden): the status text beside it carries the meaning.
// `state` comes from resolveGuideState(), so every expression mirrors real
// application state; `speaking` is true for a moment after a reply arrives.

export default function TutorGuide({ state = 'idle', speaking = false, size = 'sm' }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [ref, inView] = useInView();
  const id = (name) => `guide-${uid}-${name}`;
  const paint = (name) => `url(#${id(name)})`;

  return (
    <span
      ref={ref}
      className={`guide guide--${size}`}
      data-state={state}
      data-speaking={speaking ? 'true' : undefined}
      data-paused={inView ? undefined : 'true'}
      aria-hidden="true"
    >
      <span className="guide__aura" />
      <span className="guide__ground" />

      <span className="guide__rig">
        {/* The ring is rendered twice so that it passes behind the head, then in front. */}
        <span className="guide__orbit guide__orbit--back">
          <span className="guide__ring" />
          <span className="guide__track">
            <i />
          </span>
        </span>

        <svg className="guide__head" viewBox="0 0 120 120" focusable="false">
          <defs>
            <linearGradient id={id('casing')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3b4146" />
              <stop offset="0.5" stopColor="#23272b" />
              <stop offset="1" stopColor="#111315" />
            </linearGradient>
            <linearGradient id={id('rim')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f0dcae" />
              <stop offset="0.35" stopColor="#b4935d" />
              <stop offset="0.7" stopColor="#57441f" />
              <stop offset="1" stopColor="#9a7c4a" />
            </linearGradient>
            <linearGradient id={id('visor')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#040506" />
              <stop offset="1" stopColor="#181c1f" />
            </linearGradient>
            <linearGradient id={id('light')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fdf4dd" />
              <stop offset="1" stopColor="#d3b074" />
            </linearGradient>
            <clipPath id={id('glass')}>
              <rect x="33" y="43" width="54" height="28" rx="14" />
            </clipPath>
          </defs>

          {/* Antenna and status lamp */}
          <path d="M60 28v-8.5" stroke="#8d9194" strokeWidth="2" strokeLinecap="round" />
          <circle className="guide__lamp" cx="60" cy="15.5" r="3.8" />

          {/* Side sensors */}
          <rect x="18.5" y="49" width="9" height="17" rx="3.5" fill={paint('casing')} stroke={paint('rim')} />
          <rect x="92.5" y="49" width="9" height="17" rx="3.5" fill={paint('casing')} stroke={paint('rim')} />

          {/* Casing */}
          <rect
            x="26"
            y="27"
            width="68"
            height="61"
            rx="21"
            fill={paint('casing')}
            stroke={paint('rim')}
            strokeWidth="1.5"
          />
          <path d="M40 31.5h40" stroke="rgba(255,255,255,0.28)" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M52 79h16M55.5 83h9" stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" strokeLinecap="round" />

          {/* Visor */}
          <rect
            x="33"
            y="43"
            width="54"
            height="28"
            rx="14"
            fill={paint('visor')}
            stroke="rgba(255,255,255,0.16)"
          />
          <g clipPath={paint('glass')}>
            <path className="guide__glint" d="M46 43h13l-11 28h-9Z" fill="rgba(255,255,255,0.065)" />
            <g className="guide__eyes">
              <rect
                className="guide__pupil guide__pupil--l"
                x="46"
                y="50.5"
                width="7"
                height="13"
                rx="3.5"
                fill={paint('light')}
              />
              <rect
                className="guide__pupil guide__pupil--r"
                x="67"
                y="50.5"
                width="7"
                height="13"
                rx="3.5"
                fill={paint('light')}
              />
              <path className="guide__arc" d="M44 61q5.5-9.5 11 0" />
              <path className="guide__arc" d="M65 61q5.5-9.5 11 0" />
            </g>
            <rect className="guide__scan" x="54.5" y="47.5" width="11" height="19" rx="4" fill={paint('light')} />
          </g>
        </svg>

        <span className="guide__orbit guide__orbit--front">
          <span className="guide__ring" />
          <span className="guide__track">
            <i />
          </span>
        </span>
      </span>
    </span>
  );
}
