"use client";
// components/MaintenanceGate.tsx
// Covers the whole storefront with an "under construction" screen while maintenance mode is on.
// Admin pages, login pages and logged-in admins are never blocked.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuthStore } from "@/store/authStore";

export default function MaintenanceGate() {
  const pathname = usePathname() ?? "";
  const { user } = useAuthStore();
  const [state, setState] = useState<{ on: boolean; message: string }>({ on: false, message: "" });

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/site-status", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => { if (alive) setState({ on: !!j.maintenance, message: j.message ?? "" }); })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const exempt = pathname.startsWith("/admin") || pathname.startsWith("/auth") || user?.role === "ADMIN";
  if (!state.on || exempt) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[#F1F1F1] flex items-center justify-center px-6 text-center overflow-y-auto">
      <div className="max-w-lg">
        <p className="font-serif text-4xl md:text-5xl tracking-[0.15em] text-black mb-8" style={{ fontFamily: "'Cormorant Garamond', serif" }}>novaa</p>
        <div className="w-12 h-px bg-black/30 mx-auto mb-8" />
        <h1 className="text-xs tracking-[0.3em] uppercase text-black/60 mb-4">Under construction</h1>
        <p className="text-black text-xl md:text-2xl font-light leading-relaxed" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
          {state.message}
        </p>
        <p className="text-[#666] text-sm mt-8">Orders and bookings are paused for now.</p>
        <a href="/auth/login" className="inline-block mt-10 text-[0.65rem] tracking-[0.2em] uppercase text-black/40 hover:text-black transition-colors">
          Admin login
        </a>
      </div>
    </div>
  );
}