import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import type { Restaurant } from "@/lib/types";
import type { OpenSlots } from "@/lib/restaurants";
import { inr } from "@/lib/constants";
import { fmtTime } from "@/lib/time";
import { SafeImage } from "./SafeImage";
import { FoodMark } from "./FoodMark";

/** `deal`: its place in the list; the card is dealt in from the side and a dome lifts off its photo. */
export function RestaurantCard({ r, open, deal }: { r: Restaurant; open?: OpenSlots; deal?: number }) {
  const dealt = deal !== undefined;
  return (
    <article
      style={dealt ? ({ "--d": `${Math.min(deal, 7) * 90}ms` } as React.CSSProperties) : undefined}
      className={`group overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-xl ${dealt ? "card-deal" : ""}`}
    >
      <Link href={`/restaurants/${r.slug}`} className="block">
        <div className="relative aspect-[16/9] overflow-hidden md:aspect-[4/3]">
          <SafeImage
            src={r.image_url}
            alt={r.name}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent" />
          {dealt && <Cloche />}
          {r.discount_percent > 0 && (
            <span className="absolute left-3 top-3 rounded-full bg-gold-400 px-3 py-1 text-xs font-bold text-ink shadow">
              Flat {r.discount_percent}% off
            </span>
          )}
          <span className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-sm font-semibold text-ink">
            <Star className="h-3.5 w-3.5 fill-gold-500 text-gold-500" /> {r.rating.toFixed(1)}
          </span>
        </div>
        <div className="p-4">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-ink transition group-hover:text-brand-600">
            <FoodMark type={r.food_type} />
            <span className="min-w-0">{r.name}</span>
          </h3>
          <p className="mt-0.5 truncate text-sm text-muted">{r.cuisines}</p>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="flex items-center gap-1 text-muted">
              <MapPin className="h-3.5 w-3.5" /> {r.area}, {r.city}
            </span>
            <span className="font-medium text-ink">{inr(r.price_for_two)} for two</span>
          </div>
        </div>
      </Link>
      {open && <OpenSlotLinks slug={r.slug} open={open} className="-mt-1 px-4 pb-4 md:hidden" />}
    </article>
  );
}

/** Tap-to-book times: each opens the restaurant page with the booking sheet on that time. */
export function OpenSlotLinks({ slug, open, className = "", label = true }: { slug: string; open: OpenSlots; className?: string; label?: boolean }) {
  if (!open.slots.length) return null;
  return (
    <div className={className}>
      {label && (
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Open tables {open.today ? "today" : "tomorrow"}
        </p>
      )}
      <div className={`flex flex-wrap gap-1.5 ${label ? "mt-2" : ""}`}>
        {open.slots.map((s) => (
          <Link
            key={s}
            href={`/restaurants/${slug}?date=${open.date}&slot=${s}`}
            className="rounded-lg border border-brand-600 px-2.5 py-1 text-xs font-semibold text-brand-600 transition active:bg-brand-600 active:text-white"
          >
            {fmtTime(s)}
          </Link>
        ))}
      </div>
    </div>
  );
}

/** A gold serving dome over the photo that lifts away, letting a little steam out. */
function Cloche() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
      <span className="cloche-steam absolute top-[34%] flex gap-1.5">
        {[0, 250, 500].map((k) => (
          <i key={k} style={{ "--k": `${k}ms` } as React.CSSProperties} />
        ))}
      </span>
      <svg viewBox="0 0 86 70" className="cloche-lid w-[38%] max-w-40 drop-shadow-lg">
        <path d="M11 64a32 32 0 0 1 64 0z" fill="#d6bf8a" />
        <path d="M19 56a24 24 0 0 1 16-20" stroke="#fff" strokeWidth="3" fill="none" opacity=".55" strokeLinecap="round" />
        <rect x="7" y="62" width="72" height="6" rx="3" fill="#bb9d5e" />
        <circle cx="43" cy="30" r="4.5" fill="#bb9d5e" />
      </svg>
    </span>
  );
}
