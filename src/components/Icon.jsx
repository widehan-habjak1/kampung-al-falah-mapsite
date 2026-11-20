import { remixIcon } from "../icons/remix.js";
export default function Icon({ name, className = "" }) {
  return (
    <span
      className={`kaf-icon ${className}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: remixIcon(name) }}
    />
  );
}
