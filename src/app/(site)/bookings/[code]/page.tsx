import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, MapPin, Users, BadgePercent, CircleCheck, CircleX, Ticket, Gift } from "lucide-react";
import { getBooking } from "@/lib/bookings";
import { getCurrentUser, validBookingToken } from "@/lib/auth";
import { fmtDate, fmtTime } from "@/lib/time";
import { CancelButton } from "@/components/CancelButton";
import { canCancel, feeLabel } from "@/lib/constants";
import { getBookingScratchCard } from "@/lib/offers";
import { getFestival } from "@/lib/festival";
import { ScratchCard } from "@/components/ScratchCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Booking | CheckInn" };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  /** t: signed token from the confirmation email, which allows cancelling without signing in. new: just booked. */
  searchParams: Promise<{ t?: string; new?: string }>;
}) {
  const [{ code }, { t, new: fresh }] = await Promise.all([params, searchParams]);
  const viaEmail = validBookingToken(code, t);
  const [b, user] = await Promise.all([getBooking(code), getCurrentUser()]);
  if (!b) notFound();
  // An unpaid booking never reserved a table; show it like a cancelled one.
  const unpaid = b.status === "pending" || (b.status === "cancelled" && b.payment_status === "pending");
  const rejected = b.payment_status === "rejected";
  const cancelled = b.status !== "confirmed";
  // Straight after booking: the card rises, the gold check draws itself, the code flips in and the details follow.
  const party = fresh === "1" && !cancelled;
  const at = (s: number): React.CSSProperties | undefined => (party ? { animationDelay: `${s}s` } : undefined);
  const up = party ? "bk-up" : "";
  const fee = feeLabel(b);
  const cancellable = canCancel(b) && (viaEmail || (user && b.user_id === user.id));
  const [card, festival] = await Promise.all([
    user && b.user_id === user.id && !cancelled ? getBookingScratchCard(b.code, user.id) : null,
    getFestival(),
  ]);

  return (
    <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
      <div className={`overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-black/5 ${party ? "bk-rise" : ""}`}>
        <div className={`relative overflow-hidden px-8 py-10 text-center text-white ${cancelled ? "bg-ink/80" : "bg-brand-600"} ${party ? "bk-glow" : ""}`}>
          {party && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className="bk-twinkle" style={{ left: `${8 + ((i * 41) % 84)}%`, top: `${12 + ((i * 29) % 70)}%`, animationDelay: `${0.9 + (i % 5) * 0.18}s` }} />
              ))}
            </div>
          )}
          {cancelled ? (
            <CircleX className="mx-auto h-14 w-14 text-white/70" />
          ) : party ? (
            <div className="relative mx-auto h-14 w-14" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="h-full w-full overflow-visible">
                <circle className="bk-ring" cx="12" cy="12" r="10" transform="rotate(-90 12 12)" />
                <path className="bk-tick" d="m8.5 12.5 2.5 2.5 4.5-5" />
              </svg>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className="bk-spark" style={{ "--a": `${i * 36}deg` } as React.CSSProperties} />
              ))}
            </div>
          ) : (
            <CircleCheck className="mx-auto h-14 w-14 text-gold-300" />
          )}
          <h1 className={`relative mt-4 font-display text-3xl font-bold ${up}`} style={at(0.55)}>
            {unpaid ? "Payment not completed" : rejected ? "Payment not found" : cancelled ? "Booking cancelled" : "Table confirmed!"}
          </h1>
          <p className={`relative mt-2 text-white/75 ${up}`} style={at(0.65)}>
            {unpaid
              ? "This table isn't reserved. Book again to try the payment once more."
              : rejected
                ? `We couldn't find a UPI payment with UTR ${b.utr}, so the table was released. If you did pay, contact us with this booking code.`
                : cancelled
                ? "This reservation is no longer active."
                : `See you at ${b.restaurant_name}, ${b.guest_name.split(" ")[0]}.`}
          </p>
        </div>

        <div className={`relative px-8 py-6 text-center ${party ? "bk-tear" : "border-b-2 border-dashed border-black/10"}`}>
          <p className={`text-xs font-semibold uppercase tracking-widest text-muted ${up}`} style={at(0.7)}>Booking code</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-brand-600 [perspective:300px]">
            {party
              ? [...b.code].map((ch, i) => (
                  <span key={i} className="bk-flip inline-block" style={at(0.8 + i * 0.07)}>{ch}</span>
                ))
              : b.code}
          </p>
          <span className="absolute -bottom-3 -left-3 h-6 w-6 rounded-full bg-cream" />
          <span className="absolute -bottom-3 -right-3 h-6 w-6 rounded-full bg-cream" />
        </div>

        <dl className="space-y-4 px-8 py-6">
          <Row party={party} i={0} icon={MapPin} label="Restaurant">
            <Link href={`/restaurants/${b.restaurant_slug}`} className="font-semibold hover:text-brand-600">{b.restaurant_name}</Link>
            <span className="block text-sm text-muted">{b.restaurant_area}, {b.restaurant_city}</span>
          </Row>
          <Row party={party} i={1} icon={CalendarDays} label="Date">{fmtDate(b.booking_date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</Row>
          <Row party={party} i={2} icon={Clock} label="Time">{fmtTime(b.slot_time)}</Row>
          <Row party={party} i={3} icon={Users} label="Guests">{b.guests}</Row>
          {fee && !unpaid && (
            <Row party={party} i={4} icon={Ticket} label="Booking fee">
              {fee}
              {b.utr && <span className="block font-mono text-sm text-muted">UTR {b.utr}</span>}
            </Row>
          )}
          {b.discount_percent > 0 && <Row party={party} i={5} icon={BadgePercent} label="Offer">Flat {b.discount_percent}% off the total bill</Row>}
          {b.special_request && <p className={`rounded-xl bg-sand px-4 py-3 text-sm ${up}`} style={at(1.8)}>“{b.special_request}”</p>}
        </dl>

        <div className={`flex flex-col gap-3 px-8 pb-8 sm:flex-row ${up}`} style={at(1.9)}>
          <Link href="/bookings" className="flex-1 rounded-xl border border-black/10 py-3 text-center font-semibold hover:bg-sand">
            My bookings
          </Link>
          {cancellable && (
            <div className="flex flex-1">
              <CancelButton
                code={b.code}
                token={viaEmail ? (t ?? undefined) : undefined}
                label="Cancel booking"
                icon={false}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-ink py-3 font-semibold text-white hover:bg-brand-900 disabled:opacity-70"
              />
            </div>
          )}
        </div>
      </div>

      {!card && user && b.user_id === user.id && !cancelled && b.amount > 0 && b.payment_status === "due" && (
        <section className={`mt-6 flex items-center gap-4 rounded-3xl border border-dashed border-gold-400/70 bg-white p-5 text-sm ${up}`} style={at(2.1)}>
          <Gift className={`h-9 w-9 shrink-0 text-gold-500 ${party ? "bk-wiggle" : ""}`} />
          <p>
            <b className="block font-display text-lg">A scratch card is waiting for you</b>
            <span className="text-muted">Pay the booking fee at the restaurant and it unlocks here. Win up to a free table booking.</span>
          </p>
        </section>
      )}

      {card && (
        <section className={`mt-6 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-black/5 sm:p-8 ${up}`} style={at(2.1)}>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold-600">{festival ? "Diwali shagun from CheckInn" : "A thank-you from CheckInn"}</p>
          <h2 className="mt-1 font-display text-2xl font-bold">{card.reveal ? "Your scratch card" : "You've earned a scratch card!"}</h2>
          <div className="mx-auto mt-5 max-w-sm">
            <ScratchCard id={card.id} initial={card.reveal} used={card.used} festive={Boolean(festival)} />
          </div>
          <Link href="/offers" className="mt-4 inline-block text-sm font-semibold text-brand-600 hover:underline">
            All your cards and offers
          </Link>
        </section>
      )}
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  children,
  party = false,
  i = 0,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
  /** Just booked: the row slides in after the ones above it. */
  party?: boolean;
  i?: number;
}) {
  return (
    <div className={`flex gap-4 ${party ? "bk-row" : ""}`} style={party ? { animationDelay: `${1.2 + i * 0.09}s` } : undefined}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}
