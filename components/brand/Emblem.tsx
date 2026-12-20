import clsx from "clsx";

type Variant = "darkbg" | "whitebg" | "transparent";

const srcFor: Record<Variant, string> = {
  darkbg: "/brand/logo/emblem-darkbg.png",
  whitebg: "/brand/logo/emblem-whitebg.png",
  transparent: "/brand/logo/emblem.png"
};

export function Emblem({
  variant = "darkbg",
  size = 96,
  className
}: {
  variant?: Variant;
  size?: number;
  className?: string;
}) {
  // Guide p.03: reserve at least one quarter of the crest diameter as clear space.
  return (
    <img
      src={srcFor[variant]}
      alt="MYMUN emblem"
      width={size}
      height={size}
      className={clsx("select-none", className)}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}
