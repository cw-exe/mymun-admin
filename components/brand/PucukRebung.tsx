/**
 * Pucuk Rebung — bamboo-shoot triangles for edge bands.
 * Guide p.06 & p.07: narrow repeating border for functional material; restrained flat gold.
 */
export function PucukRebung({
  height = 24,
  colour = "var(--color-gold)",
  className,
  ariaHidden = true
}: {
  height?: number;
  colour?: string;
  className?: string;
  ariaHidden?: boolean;
}) {
  const unit = 24;
  return (
    <svg
      viewBox={`0 0 ${unit} ${unit}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      className={className}
      aria-hidden={ariaHidden}
    >
      <defs>
        <pattern id="pucuk-rebung" x="0" y="0" width={unit} height={unit} patternUnits="userSpaceOnUse">
          {/* Thin top rule — p.06 Pucuk Rebung sample */}
          <line x1="0" y1="2" x2={unit} y2="2" stroke={colour} strokeWidth="0.5" />
          {/* Slender triangle */}
          <polygon
            points={`${unit / 2},3 ${unit / 2 - 6},${unit - 1} ${unit / 2 + 6},${unit - 1}`}
            fill="none"
            stroke={colour}
            strokeWidth="0.75"
          />
          {/* Inner triangle */}
          <polygon
            points={`${unit / 2},6 ${unit / 2 - 3},${unit - 2} ${unit / 2 + 3},${unit - 2}`}
            fill="none"
            stroke={colour}
            strokeWidth="0.5"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#pucuk-rebung)" />
    </svg>
  );
}
