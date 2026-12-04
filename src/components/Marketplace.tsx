import React, { useEffect, useMemo, useState } from 'react';
import { Search, X, CheckCircle, PhoneCall, MapPin, MessageCircle } from 'lucide-react';
import { ShareButton } from './ShareButton';
import { ShowMoreButton } from './ShowMoreButton';
import { track } from '../lib/analytics';
import { toWhatsAppNumber } from '../lib/whatsapp';
import { SellerApplication } from './SellerApplication';

const PAGE_SIZE = 6; // brands shown before "Show all"
const SECRETARIAT_WHATSAPP = '2348141693252';

export { toWhatsAppNumber };

const isVerified = (brand: any): boolean => {
  const v = brand?.verified;
  return v === true || ['verified', 'yes', 'true'].includes(String(v ?? '').trim().toLowerCase());
};

const orderMessage = (brand: any): string => {
  const product = String(brand.productName ?? '').trim();
  const price = String(brand.price ?? '').trim();
  return `Hello ${brand.name || 'there'}, I saw your brand on the NASS LASU Online Marketplace and I'd like to order${
    product ? ` your ${product}` : ''
  }${price ? ` (${price})` : ''}. Is it available?`;
};

interface MarketplaceProps {
  brands: any[];
  /** true once the list has been loaded from the database */
  ready: boolean;
  isDarkMode: boolean;
}

export function Marketplace({ brands: allBrands, ready, isDarkMode }: MarketplaceProps) {
  // Brands the Secretariat has set to Hidden (for example a new application still being finished) are not shown
  const brands = useMemo(() => allBrands.filter((b) => String(b?.status ?? '').trim().toLowerCase() !== 'hidden'), [allBrands]);
  const [applyOpen, setApplyOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [showAll, setShowAll] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    brands.forEach((b) => {
      const c = String(b.category ?? '').trim();
      if (c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [brands]);

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    return brands
      .filter((b) => {
        const inCategory = category === 'All' || String(b.category ?? '').trim().toLowerCase() === category.toLowerCase();
        const inSearch =
          !q || [b.name, b.owner, b.category, b.description, b.productName].some((v) => String(v ?? '').toLowerCase().includes(q));
        return inCategory && inSearch;
      })
      .sort((a, b) => Number(isVerified(b)) - Number(isVerified(a))); // verified sellers first, otherwise your order
  }, [brands, category, q]);

  const visible = showAll ? matches : matches.slice(0, PAGE_SIZE);
  const showFilters = brands.length >= 4; // not worth the space for a handful of brands
  const filtering = q !== '' || category !== 'All';

  // A shared link like /#brand-abc123 opens the marketplace right at that brand
  useEffect(() => {
    if (!ready || brands.length === 0) return;
    const hash = window.location.hash;
    if (!hash.startsWith('#brand-')) return;
    const id = decodeURIComponent(hash.slice('#brand-'.length));
    if (!brands.some((b) => String(b.id) === id)) return;
    setQuery('');
    setCategory('All');
    setShowAll(true);
    setHighlightId(id);
    const t = setTimeout(() => {
      const el = document.getElementById(`brand-${id}`);
      if (el) {
        el.style.scrollMarginTop = '5rem';
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 350);
    const off = setTimeout(() => setHighlightId(null), 4500);
    return () => { clearTimeout(t); clearTimeout(off); };
  }, [ready, brands]);

  const clearFilters = () => { setQuery(''); setCategory('All'); };
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-600';
  const sellerMessage = encodeURIComponent(
    "Hello NASS LASU Secretariat, I'd like to list my student business on the Online Marketplace.\n\nBrand name:\nCategory:\nWhat I sell:"
  );

  return (
    <section id="brands" className="px-4 max-w-7xl mx-auto w-full relative">
      <div className="text-center mb-8">
        <h2 className={`font-space-grotesk text-3xl md:text-5xl font-extrabold mb-4 bg-gradient-to-r ${isDarkMode ? 'from-white to-yellow-400' : 'from-slate-900 to-yellow-600'} bg-clip-text text-transparent uppercase tracking-tight`}>
          NASS LASU ONLINE MARKETPLACE
        </h2>
        <p className={`text-sm md:text-base leading-relaxed max-w-3xl mx-auto ${muted}`}>
          NASS LASU is committed to empowering student-owned businesses by providing visibility and promotional opportunities through the faculty website. By showcasing student brands, products, and services on this platform, we aim to increase their reach, enhance brand awareness, and drive sales. This initiative reflects our dedication to fostering innovation, entrepreneurship, and economic growth within the student community, ensuring that student entrepreneurs have the support they need to thrive.
        </p>
      </div>

      {/* Safety note */}
      <div
        role="note"
        className={`max-w-3xl mx-auto mb-8 flex items-start gap-3 rounded-2xl border p-4 text-left ${
          isDarkMode ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-100' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
        }`}
      >
        <MapPin size={20} className="shrink-0 mt-0.5 text-emerald-500" />
        <p className="text-xs md:text-sm leading-relaxed">
          <strong>Shop smart:</strong> meet on campus in a public place, check the item before you pay, and pay on delivery for your first order.
          Orders and payments are arranged directly between you and the seller.
        </p>
      </div>

      {/* Search and categories */}
      {showFilters && (
        <div className="mb-8 space-y-4">
          <div className="relative max-w-xl mx-auto">
            <Search size={18} className={`absolute left-4 top-1/2 -translate-y-1/2 ${muted}`} />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShowAll(false); }}
              placeholder="Search brands or products..."
              aria-label="Search the marketplace"
              className={`w-full rounded-2xl border pl-11 pr-11 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400/50 ${
                isDarkMode ? 'bg-white/5 border-white/10 text-slate-200 placeholder-slate-500' : 'bg-white border-slate-300 text-slate-900 placeholder-slate-500'
              }`}
            />
            {query && (
              <button onClick={() => setQuery('')} aria-label="Clear search" className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full ${muted}`}>
                <X size={16} />
              </button>
            )}
          </div>

          {categories.length > 1 && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 md:justify-center" role="group" aria-label="Categories">
              {['All', ...categories].map((c) => {
                const active = category === c;
                return (
                  <button
                    key={c}
                    onClick={() => { setCategory(c); setShowAll(false); }}
                    aria-pressed={active}
                    className={`shrink-0 px-4 py-2 rounded-full border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      active
                        ? 'bg-yellow-400 text-slate-900 border-yellow-400'
                        : isDarkMode
                          ? 'bg-white/5 text-slate-300 border-white/10 hover:border-yellow-400/50'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-yellow-500'
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          )}
          <p aria-live="polite" className={`text-center text-xs ${muted}`}>
            {matches.length} {matches.length === 1 ? 'brand' : 'brands'}{filtering ? ' found' : ''}
          </p>
        </div>
      )}

      {/* Loading / empty states */}
      {!ready && brands.length === 0 && (
        <div className={`text-center py-12 text-xs uppercase tracking-widest font-bold animate-pulse ${muted}`}>Loading marketplace...</div>
      )}
      {ready && brands.length === 0 && (
        <div className={`text-center py-12 px-4 border rounded-3xl ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'}`}>
          <p className={`font-bold mb-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>No brands are listed yet</p>
          <p className={`text-sm ${muted}`}>Be the first student business on the marketplace.</p>
        </div>
      )}
      {ready && brands.length > 0 && matches.length === 0 && (
        <div className={`text-center py-12 px-4 border rounded-3xl ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'}`}>
          <p className={`font-bold mb-3 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>No brands match your search</p>
          <button onClick={clearFilters} className="px-5 py-2 rounded-full bg-yellow-400 hover:bg-yellow-300 text-slate-900 text-xs font-extrabold uppercase tracking-wider cursor-pointer">
            Clear search and filters
          </button>
        </div>
      )}

      {/* Brand cards */}
      {visible.length > 0 && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((brand) => {
            const whatsapp = toWhatsAppNumber(brand.whatsappNumber);
            const contact = String(brand.contact ?? '').trim();
            const verified = isVerified(brand);
            return (
              <div
                key={brand.id}
                id={`brand-${brand.id}`}
                className={`group relative rounded-3xl border overflow-hidden transition-all flex flex-col ${
                  highlightId === String(brand.id) ? 'ring-4 ring-yellow-400' : ''
                } ${isDarkMode ? 'bg-white/5 border-white/10 hover:border-yellow-400/50' : 'bg-white border-slate-200 hover:border-yellow-500 shadow-md'}`}
              >
                <div className="aspect-[4/3] overflow-hidden relative">
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent z-10 opacity-90 pointer-events-none" />
                  <img referrerPolicy="no-referrer" src={brand.imageUrl || undefined} alt={brand.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" loading="lazy" decoding="async" />
                  <div className="absolute top-3 right-3 z-20">
                    <ShareButton
                      compact
                      headline={brand.name || 'Student brand'}
                      text={[brand.productName, brand.price].filter(Boolean).join(' - ') || brand.description}
                      section="brands"
                      anchor={`brand-${brand.id}`}
                    />
                  </div>
                  <div className="absolute bottom-4 left-4 right-4 z-20 flex gap-4 items-end">
                    {brand.productImageUrl && (
                      <div className="w-16 h-16 rounded-lg overflow-hidden border-2 border-white/20 shrink-0 shadow-lg">
                        <img referrerPolicy="no-referrer" src={brand.productImageUrl || undefined} alt={`${brand.name} product`} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        <span className="inline-block px-3 py-1 bg-yellow-400/20 border border-yellow-400/30 text-yellow-400 text-[10px] font-bold uppercase tracking-widest rounded md:backdrop-blur-md">
                          {brand.category}
                        </span>
                        {verified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold uppercase tracking-widest rounded">
                            <CheckCircle size={11} /> Verified student
                          </span>
                        )}
                      </div>
                      <h4 className="text-xl font-bold text-white tracking-tight">{brand.name}</h4>
                      <p className="text-xs text-slate-200 font-medium">Owned by: <span className="text-yellow-400">{brand.owner}</span></p>
                    </div>
                  </div>
                </div>

                <div className="p-6 flex flex-col flex-1">
                  <p className={`text-sm mb-4 leading-relaxed line-clamp-3 ${muted}`}>{brand.description}</p>
                  {brand.productName && (
                    <p className={`text-sm font-bold mb-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{brand.productName}</p>
                  )}
                  {brand.price && (
                    <p className={`text-sm font-bold mb-4 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Price: <span className="text-yellow-500 font-mono">{brand.price}</span></p>
                  )}
                  <div className="mt-auto space-y-3">
                    {brand.website && (
                      <a href={brand.website} target="_blank" rel="noopener noreferrer" className={`block w-full text-center py-2 border rounded-xl text-sm font-bold transition-colors ${isDarkMode ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'}`}>
                        Visit Website
                      </a>
                    )}
                    {whatsapp && (
                      <a
                        href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(orderMessage(brand))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => track('marketplace_order', { brand: String(brand.name || '') })}
                        className="flex items-center justify-center gap-2 w-full text-center py-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 rounded-xl text-sm font-bold transition-colors"
                      >
                        <MessageCircle size={16} /> Place an Order (WhatsApp)
                      </a>
                    )}
                    {!whatsapp && contact && (
                      <a
                        href={`tel:${contact.replace(/\s+/g, '')}`}
                        onClick={() => track('marketplace_call', { brand: String(brand.name || '') })}
                        className="flex items-center justify-center gap-2 w-full text-center py-2 bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 rounded-xl text-sm font-bold transition-colors"
                      >
                        <PhoneCall size={16} /> Call the seller
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {matches.length > PAGE_SIZE && (
        <div className="mt-8 text-center">
          <ShowMoreButton
            expanded={showAll}
            onToggle={() => { setShowAll((v) => !v); track('marketplace_toggle'); }}
            moreLabel={`Show all ${matches.length} brands`}
            lessLabel="Show fewer brands"
            isDarkMode={isDarkMode}
          />
        </div>
      )}

      {/* Invitation to sellers */}
      <div className={`mt-12 max-w-3xl mx-auto rounded-3xl border p-6 md:p-8 text-center ${isDarkMode ? 'bg-yellow-400/5 border-yellow-400/30' : 'bg-yellow-50 border-yellow-400/60'}`}>
        <h3 className={`font-space-grotesk text-xl font-extrabold mb-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Own a student business?</h3>
        <p className={`text-sm mb-4 ${muted}`}>Apply to get your brand listed so thousands of Science students can find you.</p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={() => { track('marketplace_apply_open'); setApplyOpen(true); }}
            className="px-7 py-3 bg-yellow-400 hover:bg-yellow-300 text-slate-900 rounded-full text-xs font-extrabold uppercase tracking-widest transition-colors cursor-pointer"
          >
            Apply to sell
          </button>
          <a
            href={`https://wa.me/${SECRETARIAT_WHATSAPP}?text=${sellerMessage}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('marketplace_apply_whatsapp')}
            className={`inline-flex items-center gap-2 text-xs font-bold underline ${muted}`}
          >
            <MessageCircle size={14} /> or message the Secretariat
          </a>
        </div>
      </div>

      <SellerApplication
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        isDarkMode={isDarkMode}
        categories={categories}
        secretariatWhatsApp={SECRETARIAT_WHATSAPP}
      />
    </section>
  );
}
