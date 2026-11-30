"use client";
// app/page.tsx

import { useState, useEffect } from "react";
import Link from "next/link";
import { Product } from "@/lib/api";

function formatPrice(cents: number) {
  return `R${(cents / 100).toLocaleString("en-ZA", { minimumFractionDigits: 0 })}`;
}

const colors = {
  bg: "bg-[#F1F1F1]", bgAlt: "bg-white", textMuted: "text-[#333333]",
  textLight: "text-[#666666]", borderLight: "border-black/5",
  divider: "from-transparent via-black/20 to-transparent",
};

// Default Shop by Type cards shown if none are configured in the admin
const DEFAULT_COLLECTIONS = [
  { id: "default-1", title: "HD Lace",     subtitle: "Undetectable. Unmatched.",           href: "/shop?category=hd-lace-wigs",     imageUrl: "https://res.cloudinary.com/phgagmub/image/upload/v1790882371/IMG_6257.JPG_wivu2v.jpg" },
  { id: "default-2", title: "Glueless",    subtitle: "Install in minutes, no glue needed", href: "/shop?category=glueless-wigs",    imageUrl: "https://res.cloudinary.com/phgagmub/image/upload/v1793176451/IMG_3610.JPG_sbe0rk.jpg" },
  { id: "default-3", title: "Bundles and Closures",   subtitle: "Versatile styling, all day wear",    href: "/shop?category=full-lace-wigs",   imageUrl: "https://res.cloudinary.com/phgagmub/image/upload/v1790869220/WhatsApp_Image_2026-09-30_at_6.43.24_AM_nwwgb8.jpg" },
  { id: "default-4", title: "Transparent Lace Front",  subtitle: "Natural hairline, effortless style", href: "/shop?category=lace-front-wigs",  imageUrl: "https://res.cloudinary.com/phgagmub/image/upload/v1790882371/IMG_6254.JPG_mvnmyv.jpg" },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <span className="text-xs tracking-[0.3em] uppercase text-black/60 font-medium">{children}</span>
      <div className="h-px flex-1 bg-black/10" />
    </div>
  );
}

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[...Array(5)].map((_, i) => (
        <svg key={i} className={`w-3.5 h-3.5 ${i < Math.floor(rating) ? "text-black" : "text-black/20"}`}
          viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
      ))}
    </div>
  );
}

// ── Product card skeleton ──────────────────────────────────
function ProductSkeleton() {
  return (
    <div className="bg-white border border-black/5 rounded-sm overflow-hidden animate-pulse">
      <div className="aspect-[3/4] bg-black/5" />
      <div className="p-5 space-y-2">
        <div className="h-3 bg-black/5 w-1/2 rounded" />
        <div className="h-4 bg-black/5 w-3/4 rounded" />
        <div className="h-6 bg-black/5 w-1/3 rounded" />
      </div>
    </div>
  );
}

export default function HomePage() {
  const [products, setProducts]         = useState<Product[]>([]);
  const [loading, setLoading]           = useState(true);
  const [collections, setCollections]   = useState(DEFAULT_COLLECTIONS as any[]);
  const [closed, setClosed]             = useState<{ on: boolean; message: string }>({ on: false, message: "" });

  useEffect(() => {
    // Load products and collections in parallel
    Promise.all([
      // The 4 products the admin starred (falls back to newest if none are starred)
      fetch("/api/featured-products", { credentials: "include", cache: "no-store" }).then(r => r.json()).catch(() => null),
      fetch("/api/collections", { credentials: "include" }).then(r => r.json()).catch(() => null),
      fetch("/api/site-status", { cache: "no-store" }).then(r => r.json()).catch(() => null),
    ]).then(([productsRes, collectionsRes, statusRes]) => {
      // Site shut down from the admin Settings page: hide products, show the message
      if (statusRes?.maintenance) setClosed({ on: true, message: statusRes.message ?? "" });
      if (Array.isArray(productsRes?.data)) setProducts(productsRes.data.slice(0, 4));
      // Use DB collections if they exist, otherwise keep defaults
      if (collectionsRes?.data && Array.isArray(collectionsRes.data) && collectionsRes.data.length > 0) {
        setCollections(collectionsRes.data);
      }
      setLoading(false);
    });
  }, []);

  return (
    <div className={`${colors.bg} min-h-screen`}>

      {/* ── HERO ─────────────────────────────────────────── */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 z-0" style={{
          background: `linear-gradient(180deg, rgba(241,241,241,0.95) 0%, rgba(241,241,241,0.9) 100%),
            url('https://res.cloudinary.com/phgagmub/image/upload/v1793176454/IMG_3607.JPG_xjmfno.jpg') center/cover no-repeat`,
        }} />
        
        {/* Decorative elements */}
        <div className="absolute left-8 md:left-16 top-1/4 bottom-1/4 w-px bg-gradient-to-b from-black/20 to-transparent z-10" />
        <div className="absolute right-8 md:right-16 top-1/4 bottom-1/4 w-px bg-gradient-to-b from-black/20 to-transparent z-10" />

        {/* Main Content */}
        <div className="relative z-20 max-w-screen-xl mx-auto px-6 md:px-12 pt-12 pb-16 w-full">
          <div className="flex flex-col items-center text-center">
            
            <div className="mb-8 md:mb-12">
              <img 
                src="/3.png" 
                alt="novaa" 
                className="h-90 md:h-100 lg:h-135 w-auto object-contain"
                style={{ mixBlendMode: "multiply" }} 
              />
            </div>

            {/* Tagline */}
            <p className={`${colors.textMuted} text-lg md:text-2xl lg:text-3xl leading-relaxed max-w-3xl mb-4 font-light tracking-wide`}>
              Premium Human Hair Wigs
            </p>
            <p className={`${colors.textLight} text-sm md:text-base leading-relaxed max-w-2xl mb-12 font-light`}>
              Handcrafted using 100% virgin human hair. Seamless by design. Made with intention.
            </p>
            <div className="flex gap-4 flex-wrap">
              <Link href="/shop"
                className="inline-flex items-center gap-3 bg-black text-white px-10 py-4 text-xs tracking-[0.2em] uppercase font-medium hover:opacity-80 transition-opacity">
                Shop Collection
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </Link>
              <Link href="/shop?category=hd-lace-wigs"
                className="inline-flex items-center border border-black/30 text-black px-10 py-4 text-xs tracking-[0.2em] uppercase font-medium hover:bg-black hover:text-white transition-all">
                HD Lace
              </Link>
            </div>
            <div className="flex gap-12 mt-20 pt-10 border-t border-black/10 flex-wrap">
              {[
                { val: "500+", label: "Happy Customers" },
                { val: "100%", label: "Human Hair" },
                { val: "Free", label: "Shipping" },
              ].map(({ val, label }) => (
                <div key={label}>
                  <div className="font-serif text-4xl text-black font-semibold leading-none">{val}</div>
                  <div className={`${colors.textLight} text-xs tracking-[0.15em] uppercase mt-2`}>{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        
      </section>

      {/* ── FEATURED PRODUCTS ────────────────────────────── */}
      <section className="py-28">
        <div className="max-w-screen-xl mx-auto px-6 md:px-12">
          <div className="flex justify-between items-end mb-16 flex-wrap gap-6">
            <div>
              <SectionLabel>Our Collection</SectionLabel>
              <h2 className="font-serif text-5xl md:text-6xl text-black font-light">Featured Wigs</h2>
            </div>
            <Link href="/shop"
              className={`flex items-center gap-2 ${colors.textMuted} text-xs tracking-[0.15em] uppercase border-b border-transparent hover:border-black pb-1 transition-colors`}>
              View All
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            </Link>
          </div>

          {closed.on ? (
            <div className="border border-dashed border-black/20 bg-white text-center px-6 py-16">
              <p className="text-xs tracking-[0.3em] uppercase text-black/60 mb-4">Under construction</p>
              <p className="text-black text-xl md:text-2xl font-light max-w-xl mx-auto" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
                {closed.message || "We're under construction. We'll be back soon — thank you for your patience."}
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-7">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => <ProductSkeleton key={i} />)
              : products.length === 0
                ? (
                  // Fallback if no products seeded yet
                  <div className="col-span-4 text-center py-16 text-black/40 text-sm">
                    No products yet — add some in the{" "}
                    <Link href="/admin/products" className="underline hover:text-black">admin panel</Link>.
                  </div>
                )
                : products.map((product) => (
                  <Link key={product.id} href={`/shop/${product.slug}`}
                    className="group bg-white hover:-translate-y-1.5 transition-all duration-500 border border-black/5 rounded-sm overflow-hidden">
                    <div className="aspect-[3/4] overflow-hidden bg-[#F1F1F1] relative">
                      {product.images[0] ? (
                        <img src={product.images[0].url} alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                          loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-black/20 text-xs tracking-widest uppercase">
                          No Image
                        </div>
                      )}
                      {!product.inStock && (
                        <span className="absolute top-4 left-4 bg-black/60 text-white text-[0.6rem] tracking-[0.15em] uppercase px-3 py-1.5">
                          Sold Out
                        </span>
                      )}
                      <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <div className="absolute bottom-4 left-0 right-0 text-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <span className="text-black text-[0.65rem] tracking-[0.2em] uppercase font-medium">View Details</span>
                      </div>
                    </div>
                    <div className={`p-5 border-t ${colors.borderLight}`}>
                      <p className={`${colors.textLight} text-[0.65rem] tracking-[0.12em] uppercase mb-2`}>
                        {product.category.name}
                        {product.variants[0]?.length && ` · ${product.variants[0].length}"`}
                      </p>
                      <h3 className="font-serif text-black text-2xl md:text-3xl font-normal leading-tight mb-3 group-hover:opacity-70 transition-opacity">
                        {product.name}
                      </h3>
                      <div className="flex items-baseline justify-between">
                        <p className="font-serif text-[#333333] text-base md:text-lg">
                          {product.minPrice !== product.maxPrice
                            ? `${formatPrice(product.minPrice)} – ${formatPrice(product.maxPrice)}`
                            : formatPrice(product.minPrice)}
                        </p>
                        {product.avgRating && (
                          <div className="flex items-center gap-1">
                            <StarRating rating={product.avgRating} />
                            <span className={`${colors.textLight} text-xs`}>({product.reviewCount})</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </Link>
                ))
            }
          </div>
          )}
        </div>
      </section>

      {/* ── COLLECTIONS ──────────────────────────────────── */}
      <section className={`py-28 ${colors.bgAlt}`}>
        <div className="max-w-screen-xl mx-auto px-6 md:px-12">
          <div className="text-center mb-16">
            <SectionLabel>Shop By Type</SectionLabel>
            <h2 className="font-serif text-5xl md:text-6xl text-black font-light">Find Your Perfect Match</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {collections.map((col) => (
              <Link key={col.id ?? col.title} href={col.href}
                className="group relative block overflow-hidden aspect-[4/5] sm:aspect-[3/4] border border-black/10 rounded-sm">
                <img src={col.imageUrl ?? col.image} alt={col.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                  loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5 md:p-6">
                  <span className="block text-white/80 text-[0.6rem] tracking-[0.2em] uppercase mb-2">{col.subtitle}</span>
                  <h3 className="font-serif text-white text-2xl md:text-3xl font-light mb-3">{col.title}</h3>
                  <span className="text-white/90 text-xs tracking-[0.15em] uppercase inline-flex items-center gap-2">
                    Shop Now
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className={`h-px bg-gradient-to-r ${colors.divider}`} />
    </div>
  );
}