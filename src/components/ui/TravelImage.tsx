import Image from "next/image";
import type { TravelPhoto } from "@/lib/imagery";

/**
 * A generated travel photo that fills its (relatively positioned) parent.
 * `scrim` darkens the bottom so white text on top stays readable (WCAG AA).
 * Decorative by default: pass `describe` when the picture carries meaning on its own.
 */
export function TravelImage({
  photo,
  sizes = "(max-width: 768px) 100vw, 50vw",
  scrim = false,
  priority = false,
  describe = false,
  className = "",
}: {
  photo: TravelPhoto;
  sizes?: string;
  scrim?: boolean;
  priority?: boolean;
  describe?: boolean;
  className?: string;
}) {
  return (
    <>
      <Image
        src={photo.src}
        alt={describe ? photo.alt : ""}
        fill
        sizes={sizes}
        priority={priority}
        className={`object-cover ${className}`}
      />
      {scrim && <span aria-hidden="true" className="photo-scrim absolute inset-0" />}
    </>
  );
}
