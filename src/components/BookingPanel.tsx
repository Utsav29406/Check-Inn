"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { CalendarDays } from "lucide-react";
import { inr } from "@/lib/constants";
import { BookingForm } from "./BookingForm";

type Props = Omit<ComponentProps<typeof BookingForm>, "onClose">;

/**
 * Phones: a pinned "Book a table" bar that opens the booking form as a bottom sheet.
 * From 768px up the form renders inline exactly as before.
 */
export function BookingPanel(form: Props) {
  const [open, setOpen] = useState(Boolean(form.initialSlot));
  const [isPhone, setIsPhone] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsPhone(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open || !isPhone) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    // Move focus into the sheet (its close button) for keyboard and screen-reader users, and back to the bar after.
    sheet.current?.querySelector<HTMLElement>("button[aria-label='Close']")?.focus({ preventScroll: true });
    const back = opener.current;
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      back?.focus({ preventScroll: true });
    };
  }, [open, isPhone]);

  return (
    <>
      {/* Floats above the bottom edge and rises in as the tab bar sinks away. Android: the fee and a Material button. iPhone: a frosted glass capsule. */}
      <div className="bar-rise pointer-events-none fixed inset-x-0 bottom-0 z-40 md:hidden">
        <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-b from-cream/0 to-cream to-70% ios:to-cream/92" />
        <div
          className={[
            "pointer-events-auto relative mx-3 mb-[calc(1rem+env(safe-area-inset-bottom))] flex h-18 items-center justify-between gap-4 rounded-[28px] bg-white pr-2.5 pl-5 shadow-[0_6px_16px_rgba(6,31,25,.18),0_1px_3px_rgba(6,31,25,.12)]",
            "ios:mx-4 ios:mb-[calc(1.5rem+env(safe-area-inset-bottom))] ios:h-16 ios:gap-3 ios:rounded-full ios:bg-white/88 ios:pr-1.5 ios:pl-5.5 ios:shadow-[0_12px_32px_-10px_rgba(6,31,25,.35),0_0_0_.5px_rgba(0,0,0,.08),inset_0_0_0_.5px_rgba(255,255,255,.8)] ios:backdrop-blur-xl ios:backdrop-saturate-[1.8]",
          ].join(" ")}
        >
          <p className="text-xs text-muted">
            Booking fee
            <span className="block">
              <b className="text-base text-ink">{inr(form.restaurant.fee)}</b> / guest
            </span>
          </p>
          <button
            ref={opener}
            type="button"
            onClick={() => setOpen(true)}
            className="flex h-13 items-center justify-center gap-2.5 rounded-[18px] bg-brand-600 px-5 font-medium text-white shadow-[0_3px_8px_rgba(6,31,25,.3)] transition-transform active:scale-[.97] ios:flex-1 ios:rounded-full ios:text-[17px] ios:font-semibold ios:shadow-none"
          >
            <CalendarDays className="h-5 w-5 ios:hidden" />
            Book a table
          </button>
        </div>
      </div>
      <div
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-50 bg-brand-900/45 transition-opacity duration-300 md:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <div
        ref={sheet}
        inert={isPhone && !open}
        role={isPhone ? "dialog" : undefined}
        aria-modal={isPhone ? true : undefined}
        aria-label={isPhone ? "Reserve a table" : undefined}
        className={`no-scrollbar fixed inset-x-0 bottom-0 z-50 max-h-[90vh] supports-[height:100dvh]:max-h-[90dvh] overflow-y-auto overscroll-contain transition-transform duration-450 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] md:static md:z-auto md:max-h-none md:translate-y-0 md:overflow-visible md:transition-none ${open ? "translate-y-0" : "translate-y-full"}`}
      >
        <BookingForm {...form} onClose={() => setOpen(false)} />
      </div>
    </>
  );
}
