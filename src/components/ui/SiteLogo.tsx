import Image from "next/image";
import { siteLogo } from "@/lib/siteLogos";

const SIZE = { sm: 20, md: 40, lg: 44 } as const;

/**
 * A booking site's own logo on a white disc, so it reads the same in light and dark themes.
 * Decorative: the site's name is always written next to it. Without a known logo, shows the name's initials.
 */
export function SiteLogo({ name, size = "md" }: { name: string; size?: keyof typeof SIZE }) {
  const src = siteLogo(name);
  const px = SIZE[size];
  const box = size === "sm" ? "h-5 w-5" : "h-10 w-10";
  const dim = size === "lg" ? "h-11 w-11" : box;
  if (!src) {
    return (
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-full bg-accent-soft font-bold text-accent ${dim} ${size === "sm" ? "text-[0.5rem]" : "text-caption"}`}
      >
        {name.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-black/10 ${dim}`}
    >
      <Image src={src} alt="" width={px} height={px} className="h-[78%] w-[78%] object-contain" />
    </span>
  );
}
