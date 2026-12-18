/**
 * Static asset exported from the Figma file (public/assets/figma).
 * Rendered at the SVG's own root width/height — never stretched.
 */
export default function Fig({ name, className = "", alt = "" }) {
  return (
    <img
      className={`fig ${className}`}
      src={`/assets/figma/${name}`}
      alt={alt}
      aria-hidden={alt ? undefined : "true"}
      draggable="false"
    />
  );
}
