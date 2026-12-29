"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartHandshake, MapPin, Navigation, PlusCircle, Truck } from "lucide-react";

const NAV_LINKS = [
  { href: "/donate", label: "Donate Food", icon: PlusCircle },
  { href: "/track", label: "Track Delivery", icon: Navigation },
  { href: "/volunteer", label: "Volunteer Queue", icon: Truck },
  { href: "/drop-points", label: "Drop Points", icon: MapPin },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-[#fdfbf7]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-saffron-500 text-white shadow-sm transition-transform group-hover:scale-105">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <div>
            <span className="block text-lg font-bold tracking-tight text-stone-900">
              Annapurna
            </span>
            <span className="block text-[11px] font-medium text-stone-500">
              Surplus Food Rescue &amp; Triage
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {NAV_LINKS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname?.startsWith(`${href}/`);
            const isPrimary = href === "/donate";
            return (
              <Link
                key={href}
                href={href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isPrimary
                    ? active
                      ? "bg-saffron-700 text-white shadow-sm"
                      : "bg-saffron-500 text-white hover:bg-saffron-600 shadow-sm"
                    : active
                    ? "bg-stone-900 text-white"
                    : "text-stone-700 hover:bg-stone-200/70"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
