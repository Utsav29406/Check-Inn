"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, House, UserRound } from "lucide-react";

const TABS = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
  { href: "/restaurants", label: "Explore", icon: Compass, match: (p: string) => p.startsWith("/restaurants") },
  { href: "/bookings", label: "Bookings", icon: CalendarDays, match: (p: string) => p.startsWith("/bookings") },
  { href: "/account", label: "Profile", icon: UserRound, match: (p: string) => ["/account", "/login", "/signup"].includes(p) },
];

const EASE = "[transition-timing-function:cubic-bezier(.2,.8,.2,1)]";

/**
 * Phone-only floating bottom navigation. A pill slides to the tapped tab straight away, before the page has loaded.
 * On restaurant pages the bar sinks away and the "Book a table" bar (BookingPanel) rises in its place.
 * Android: a Material bar floating above the bottom edge, pill behind the icon. iPhone: a frosted glass capsule, pill behind the whole tab.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  // The tab just tapped, so the pill moves on the tap instead of when the next page arrives.
  const [tapped, setTapped] = useState<{ from: string; index: number } | null>(null);
  const hidden = /^\/restaurants\/[^/]+$/.test(pathname);
  const current = TABS.findIndex((t) => t.match(pathname));
  const index = tapped && tapped.from === pathname ? tapped.index : current;

  return (
    <div
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 transition-[translate,opacity] duration-450 md:hidden motion-reduce:transition-none ${EASE} ${hidden ? "translate-y-[calc(100%+1rem)] opacity-0" : ""}`}
    >
      {/* Content fades out under the bar instead of being cut off by it. */}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-b from-cream/0 to-cream to-70% ios:to-cream/92" />
      <nav
        className={[
          "pointer-events-auto relative mx-3 mb-[calc(1rem+env(safe-area-inset-bottom))] grid h-18 grid-cols-4 rounded-[28px] bg-[#f3eee3] shadow-[0_6px_16px_rgba(6,31,25,.18),0_1px_3px_rgba(6,31,25,.12)]",
          "ios:mx-5 ios:mb-[calc(1.5rem+env(safe-area-inset-bottom))] ios:h-16 ios:rounded-full ios:bg-white/88 ios:p-1 ios:shadow-[0_12px_32px_-10px_rgba(6,31,25,.35),0_0_0_.5px_rgba(0,0,0,.08),inset_0_0_0_.5px_rgba(255,255,255,.8)] ios:backdrop-blur-xl ios:backdrop-saturate-[1.8]",
        ].join(" ")}
      >
        {/* The sliding pill: one quarter of the bar wide, moved a whole tab at a time. */}
        {index >= 0 && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/4 ios:inset-y-1 ios:left-1 ios:w-[calc((100%-0.5rem)/4)]">
            <span
              className={`absolute inset-0 transition-transform duration-500 motion-reduce:transition-none ${EASE}`}
              style={{ transform: `translateX(${index * 100}%)` }}
            >
              <span className="absolute top-2.5 left-1/2 h-8 w-14 -translate-x-1/2 rounded-full bg-brand-100 ios:inset-0 ios:top-0 ios:left-0 ios:h-auto ios:w-auto ios:translate-x-0 ios:bg-brand-500/12" />
            </span>
          </span>
        )}
        {TABS.map(({ href, label, icon: Icon }, i) => {
          const active = i === index;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setTapped({ from: pathname, index: i })}
              aria-current={i === current ? "page" : undefined}
              className={[
                "relative flex flex-col items-center justify-center gap-1 pt-0.5 text-xs transition-colors duration-300 active:scale-95 motion-reduce:transition-none",
                "ios:gap-px ios:rounded-full ios:pt-0 ios:text-[10px] ios:font-semibold",
                active ? "font-bold text-brand-700 ios:text-brand-500" : "font-medium text-[#3f4843] ios:text-[#3c3c43]",
              ].join(" ")}
            >
              <span className="grid h-8 w-14 place-items-center ios:h-auto ios:w-auto">
                <Icon className="h-5.5 w-5.5 transition-[stroke-width] duration-300" strokeWidth={active ? 2.3 : 1.8} />
              </span>
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
