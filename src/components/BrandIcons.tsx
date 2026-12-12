import React from 'react';
import { getPixelRevealDelayMs, getRosterRevealDelayMs } from '../utils/splashTimeline';

interface IconProps {
  className?: string;
  size?: number;
  roundedClassName?: string;
  animatedSplash?: boolean;
}

/**
 * Exact 1:1 un-mirrored Zimam app icon matching the attached reference (73614_2.jpg):
 * - Full-bleed #EA580C background (border-radius controlled by parent container via roundedClassName + overflow-hidden)
 * - 45°-tilted white leadership clipboard pointing diagonally top-right
 * - Open white outer border frame + 3-point geometric crown clip above rounded strap bar
 * - Top row: standalone orange checkmark + 2 roster lines
 * - Middle & Bottom rows: orange boxed checkmarks + 2 roster lines each
 * - 2 square bottom-left notches + 5 detached bottom-left white pixel squares
 * Explicitly enforces dir="ltr" and zero RTL mirroring.
 */
export const ZimamIcon: React.FC<IconProps> = ({
  className = '',
  size = 44,
  roundedClassName = 'rounded-xl',
  animatedSplash = false,
}) => {
  const revealStyle = (step: number): React.CSSProperties | undefined =>
    animatedSplash ? { animationDelay: `${getRosterRevealDelayMs(step)}ms` } : undefined;

  const pixelStyle = (idx: number): React.CSSProperties | undefined =>
    animatedSplash
      ? {
          animationDelay: `${getPixelRevealDelayMs(idx)}ms`,
        }
      : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 overflow-hidden ${roundedClassName} ${className}`}
      style={{ transform: 'none', direction: 'ltr' }}
      aria-label="Zimam Icon"
    >
      <rect width="512" height="512" fill="#EA580C" />

      <g className={animatedSplash ? 'zimam-splash-clipboard' : undefined}>
        <g transform="translate(282, 232) rotate(45)">
          {/* 1. Open Outer White Frame (open at top crown & cleanly interrupted at bottom-left pixel zone) */}
          <path
            d="M -72 -106 H -98 V 74"
            stroke="#FFFFFF"
            strokeWidth="14"
            strokeLinecap="square"
            strokeLinejoin="miter"
            fill="none"
          />
          <path
            d="M 72 -106 H 98 V 126 H 10"
            stroke="#FFFFFF"
            strokeWidth="14"
            strokeLinecap="square"
            strokeLinejoin="miter"
            fill="none"
          />

          {/* 2. Solid White Clipboard Body with 2 Square #EA580C Bottom-Left Pixel Notches */}
          <path
            d="M -78 -86 H 78 V 106 H 40 V 84 H 16 V 106 H -18 V 84 H -42 V 106 H -78 Z"
            fill="#FFFFFF"
          />

          {/* 3. Rounded White Strap Bar separated by crisp #EA580C gap */}
          <rect
            x="-68"
            y="-112"
            width="136"
            height="22"
            rx="11"
            fill="#FFFFFF"
            stroke="#EA580C"
            strokeWidth="7"
          />

          {/* 4. Bold 3-Point Geometric White Crown Clip */}
          <path
            className={animatedSplash ? 'zimam-splash-crown' : undefined}
            d="M -60 -116 L -70 -164 L -26 -136 L 0 -180 L 26 -136 L 70 -164 L 60 -116 Z"
            fill="#FFFFFF"
          />

          {/* 5. Top Row: Standalone Bold #EA580C Checkmark (no box) + 2 Parallel Roster Lines */}
          <g className={animatedSplash ? 'zimam-splash-reveal' : undefined} style={revealStyle(0)}>
            <path
              d="M -56 -51 L -44 -39 L -20 -63"
              stroke="#EA580C"
              strokeWidth="10.5"
              strokeLinecap="butt"
              strokeLinejoin="miter"
              fill="none"
            />
            <rect x="-6" y="-60" width="66" height="9" fill="#EA580C" />
            <rect x="-6" y="-43" width="48" height="9" fill="#EA580C" />
          </g>

          {/* 6. Middle Row: #EA580C Outlined Square Checkbox with Bold Checkmark + 2 Parallel Lines */}
          <g className={animatedSplash ? 'zimam-splash-reveal' : undefined} style={revealStyle(1)}>
            <rect
              x="-57"
              y="-19"
              width="30"
              height="30"
              stroke="#EA580C"
              strokeWidth="5.5"
              fill="none"
            />
            <path
              d="M -50 -5 L -41 4 L -18 -19"
              stroke="#EA580C"
              strokeWidth="7.5"
              strokeLinecap="butt"
              strokeLinejoin="miter"
              fill="none"
            />
            <rect x="-6" y="-13" width="66" height="9" fill="#EA580C" />
            <rect x="-6" y="4" width="50" height="9" fill="#EA580C" />
          </g>

          {/* 7. Bottom Row: #EA580C Outlined Square Checkbox with Bold Checkmark + 2 Parallel Lines */}
          <g className={animatedSplash ? 'zimam-splash-reveal' : undefined} style={revealStyle(2)}>
            <rect
              x="-57"
              y="28"
              width="30"
              height="30"
              stroke="#EA580C"
              strokeWidth="5.5"
              fill="none"
            />
            <path
              d="M -50 42 L -41 51 L -18 28"
              stroke="#EA580C"
              strokeWidth="7.5"
              strokeLinecap="butt"
              strokeLinejoin="miter"
              fill="none"
            />
            <rect x="-6" y="34" width="66" height="9" fill="#EA580C" />
            <rect x="-6" y="51" width="46" height="9" fill="#EA580C" />
          </g>
        </g>
      </g>

      {/* 8. 5 Detached White Pixel Squares in Bottom-Left Corner */}
      <rect
        x="84"
        y="330"
        width="32"
        height="32"
        fill="#FFFFFF"
        className={animatedSplash ? 'zimam-splash-pixel' : undefined}
        style={pixelStyle(0)}
      />
      <rect
        x="138"
        y="350"
        width="26"
        height="26"
        fill="#FFFFFF"
        className={animatedSplash ? 'zimam-splash-pixel' : undefined}
        style={pixelStyle(1)}
      />
      <rect
        x="180"
        y="396"
        width="24"
        height="24"
        fill="#FFFFFF"
        className={animatedSplash ? 'zimam-splash-pixel' : undefined}
        style={pixelStyle(2)}
      />
      <rect
        x="130"
        y="404"
        width="18"
        height="18"
        fill="#FFFFFF"
        className={animatedSplash ? 'zimam-splash-pixel' : undefined}
        style={pixelStyle(3)}
      />
      <rect
        x="94"
        y="422"
        width="14"
        height="14"
        fill="#FFFFFF"
        className={animatedSplash ? 'zimam-splash-pixel' : undefined}
        style={pixelStyle(4)}
      />
    </svg>
  );
};

/**
 * Compact MIRVA diagonal split leaf mark:
 * upper-left half + stem #FFFFFF (or crisp contrast), lower-right half #EA580C with notched edge + 3 micro-pixels.
 */
export const MirvaOrangeLogo: React.FC<{ size?: number; className?: string; lightMode?: boolean }> = ({
  size = 26,
  className = '',
  lightMode = false,
}) => {
  const upperLeafFill = lightMode ? '#18181B' : '#FFFFFF';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      style={{ transform: 'none', direction: 'ltr' }}
      aria-label="MIRVA Logo"
    >
      {/* Upper-left leaf blade + curved stem */}
      <path
        d="M96 14 C62 18, 28 42, 34 74 C36 82, 24 94, 18 100 C15 103, 18 107, 22 104 C31 96, 40 84, 46 74 C56 58, 76 34, 96 14 Z"
        fill={upperLeafFill}
      />
      {/* Lower-right orange blade with square pixel notches */}
      <path
        d="M100 18 C78 40, 56 64, 42 84 C62 94, 82 86, 92 70 L84 64 L92 54 L82 48 L96 38 C100 30, 101 23, 100 18 Z"
        fill="#EA580C"
      />
      {/* 3 tiny detached orange micro-pixels */}
      <rect x="96" y="46" width="5" height="5" fill="#EA580C" />
      <rect x="90" y="60" width="7" height="7" fill="#EA580C" />
      <rect x="103" y="57" width="4.5" height="4.5" fill="#EA580C" />
    </svg>
  );
};

const ZIMAM_SVG_MARKUP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" fill="#EA580C" />
  <g transform="translate(282, 232) rotate(45)">
    <path d="M -72 -106 H -98 V 74" stroke="#FFFFFF" stroke-width="14" stroke-linecap="square" stroke-linejoin="miter" fill="none" />
    <path d="M 72 -106 H 98 V 126 H 10" stroke="#FFFFFF" stroke-width="14" stroke-linecap="square" stroke-linejoin="miter" fill="none" />
    <path d="M -78 -86 H 78 V 106 H 40 V 84 H 16 V 106 H -18 V 84 H -42 V 106 H -78 Z" fill="#FFFFFF" />
    <rect x="-68" y="-112" width="136" height="22" rx="11" fill="#FFFFFF" stroke="#EA580C" stroke-width="7" />
    <path d="M -60 -116 L -70 -164 L -26 -136 L 0 -180 L 26 -136 L 70 -164 L 60 -116 Z" fill="#FFFFFF" />
    <path d="M -56 -51 L -44 -39 L -20 -63" stroke="#EA580C" stroke-width="10.5" stroke-linecap="butt" stroke-linejoin="miter" fill="none" />
    <rect x="-6" y="-60" width="66" height="9" fill="#EA580C" />
    <rect x="-6" y="-43" width="48" height="9" fill="#EA580C" />
    <rect x="-57" y="-19" width="30" height="30" stroke="#EA580C" stroke-width="5.5" fill="none" />
    <path d="M -50 -5 L -41 4 L -18 -19" stroke="#EA580C" stroke-width="7.5" stroke-linecap="butt" stroke-linejoin="miter" fill="none" />
    <rect x="-6" y="-13" width="66" height="9" fill="#EA580C" />
    <rect x="-6" y="4" width="50" height="9" fill="#EA580C" />
    <rect x="-57" y="28" width="30" height="30" stroke="#EA580C" stroke-width="5.5" fill="none" />
    <path d="M -50 42 L -41 51 L -18 28" stroke="#EA580C" stroke-width="7.5" stroke-linecap="butt" stroke-linejoin="miter" fill="none" />
    <rect x="-6" y="34" width="66" height="9" fill="#EA580C" />
    <rect x="-6" y="51" width="46" height="9" fill="#EA580C" />
  </g>
  <rect x="84" y="330" width="32" height="32" fill="#FFFFFF" />
  <rect x="138" y="350" width="26" height="26" fill="#FFFFFF" />
  <rect x="180" y="396" width="24" height="24" fill="#FFFFFF" />
  <rect x="130" y="404" width="18" height="18" fill="#FFFFFF" />
  <rect x="94" y="422" width="14" height="14" fill="#FFFFFF" />
</svg>`;

/**
 * Programmatically generates crisp PNG favicon & 180x180 apple-touch-icon from the exact Zimam SVG
 * without altering the static <link rel="manifest" href="/manifest.json" /> tag.
 */
export function registerRuntimePwaIcons(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const svgBlob = new Blob([ZIMAM_SVG_MARKUP], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  const img = new Image();

  img.onload = () => {
    const renderPng = (size: number): string => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(img, 0, 0, size, size);
      return canvas.toDataURL('image/png');
    };

    try {
      const icon180 = renderPng(180);
      const icon192 = renderPng(192);

      if (icon192) {
        let favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/png"]');
        if (!favicon) {
          favicon = document.createElement('link');
          favicon.rel = 'icon';
          favicon.type = 'image/png';
          document.head.appendChild(favicon);
        }
        favicon.href = icon192;
      }

      if (icon180) {
        let appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
        if (!appleIcon) {
          appleIcon = document.createElement('link');
          appleIcon.rel = 'apple-touch-icon';
          document.head.appendChild(appleIcon);
        }
        appleIcon.href = icon180;
      }
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  };

  img.src = svgUrl;
}
