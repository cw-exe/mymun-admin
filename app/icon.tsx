import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/**
 * Minimal navy-on-gold "M" favicon. The approved MYMUN emblem artwork is
 * reserved for the branded surfaces — the brand book (p.03) asks that it
 * never be redrawn or cropped tightly, so we use a wordmark glyph instead.
 */
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#081A34",
          color: "#EBC16A",
          fontSize: 22,
          fontWeight: 600,
          fontFamily: "sans-serif",
          letterSpacing: "0.08em"
        }}
      >
        M
      </div>
    ),
    { ...size }
  );
}
