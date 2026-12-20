/**
 * Bunga Tabur — scattered diamond motifs for tonal fields.
 * Guide p.07: 5–10% visual intensity behind titles. Never behind body copy.
 */
export function BungaTabur({
  opacity = 0.08,
  colour = "var(--color-gold)",
  className,
  ariaHidden = true
}: {
  opacity?: number;
  colour?: string;
  className?: string;
  ariaHidden?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 160 160"
      width="100%"
      height="100%"
      className={className}
      aria-hidden={ariaHidden}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id="bunga-tabur" x="0" y="0" width="80" height="80" patternUnits="userSpaceOnUse">
          {/* outer diamond */}
          <g stroke={colour} fill="none" strokeWidth="1">
            <polygon points="40,10 70,40 40,70 10,40" />
            <polygon points="40,20 60,40 40,60 20,40" />
          </g>
          {/* corner accents */}
          <g stroke={colour} fill="none" strokeWidth="0.75">
            <polyline points="0,0 6,0 6,6" />
            <polyline points="80,0 74,0 74,6" />
            <polyline points="0,80 6,80 6,74" />
            <polyline points="80,80 74,80 74,74" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#bunga-tabur)" opacity={opacity} />
    </svg>
  );
}
