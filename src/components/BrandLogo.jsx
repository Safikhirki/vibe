import { useCallback, useState } from "react";

/**
 * Displays the Vibe It white wordmark on dark surfaces, with a subtle
 * cursor-spotlight reveal of the transparent gradient wordmark directly
 * beneath the mouse pointer tip at the exact same position and scale.
 */
export function BrandLogo({ variant = "white", className = "h-8 w-auto sm:h-9" }) {
  const [spot, setSpot] = useState({ active: false, x: 50, y: 50 });

  const handleMove = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setSpot({
      active: true,
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  }, []);

  const handleLeave = useCallback(() => {
    setSpot((prev) => (prev.active ? { ...prev, active: false } : prev));
  }, []);

  if (variant !== "white") {
    return (
      <img
        src="/brand/logo-color.png"
        alt="Vibe It"
        className={`${className} object-contain`}
      />
    );
  }

  const maskGradient = `radial-gradient(circle 46px at ${spot.x}% ${spot.y}%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0) 100%)`;

  return (
    <span
      className="relative inline-block select-none"
      onMouseMove={handleMove}
      onMouseEnter={handleMove}
      onMouseLeave={handleLeave}
    >
      <img
        src="/brand/logo-white.png"
        alt="Vibe It"
        className={`${className} block object-contain drop-shadow-sm`}
        draggable={false}
      />
      <img
        src="/brand/logo-color.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${className} pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ${
          spot.active ? "opacity-95" : "opacity-0"
        }`}
        style={{
          WebkitMaskImage: maskGradient,
          maskImage: maskGradient,
        }}
      />
    </span>
  );
}
