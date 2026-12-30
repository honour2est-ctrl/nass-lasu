import React, { useMemo, useState } from 'react';
import { ShowMoreButton } from './ShowMoreButton';
import { track } from '../lib/analytics';

const PAGE_SIZE = 8; // photos shown before "Show all"
const SPORT_ORDER = ['Football', 'Basketball', 'Track & Field', 'Indoor Games', 'Other'];

interface SportsGalleryProps {
  /** Rows from the sportsPhotos collection: imageUrl, caption, sport, event, order, createdAt */
  photos: any[];
  /** true once the list has been loaded from the database */
  ready: boolean;
  isDarkMode: boolean;
  /** Opens the full-screen viewer (the same one the Events photos use) */
  onOpen: (images: string[], title: string) => void;
}

const timeOf = (v: any): number =>
  typeof v?.toMillis === 'function' ? v.toMillis() : typeof v === 'string' ? Date.parse(v) || 0 : v?.seconds ? v.seconds * 1000 : 0;

export function SportsGallery({ photos, ready, isDarkMode, onOpen }: SportsGalleryProps) {
  const [sport, setSport] = useState('All');
  const [showAll, setShowAll] = useState(false);

  // Usable photos: your own order first (lower number first), then newest first
  const all = useMemo(() => {
    return photos
      .map((p) => ({
        id: String(p.id),
        url: String(p.imageUrl || p.image || '').trim(),
        caption: String(p.caption || '').trim(),
        sport: String(p.sport || '').trim() || 'Other',
        event: String(p.event || '').trim(),
        order: typeof p.order === 'number' ? p.order : 0,
        when: timeOf(p.createdAt),
      }))
      .filter((p) => p.url)
      .sort((a, b) => a.order - b.order || b.when - a.when);
  }, [photos]);

  const sports = useMemo(() => {
    const found = Array.from(new Set(all.map((p) => p.sport)));
    return found.sort((a, b) => {
      const ia = SPORT_ORDER.indexOf(a), ib = SPORT_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
  }, [all]);

  if (!ready || all.length === 0) return null; // nothing uploaded yet: the section looks exactly as before

  const filtered = sport === 'All' ? all : all.filter((p) => p.sport === sport);
  const visible = showAll ? filtered : filtered.slice(0, PAGE_SIZE);
  const muted = isDarkMode ? 'text-slate-400' : 'text-slate-600';

  const open = (index: number) => {
    // the viewer starts at the first photo, so the tapped one is moved to the front
    const urls = filtered.map((p) => p.url);
    const rotated = [...urls.slice(index), ...urls.slice(0, index)];
    const chosen = filtered[index];
    track('sports_photo_open', { sport: chosen.sport });
    onOpen(rotated, chosen.event ? `${chosen.event}` : sport === 'All' ? 'NASS LASU Sports' : `NASS LASU ${sport}`);
  };

  return (
    <div id="sports-gallery" className="mb-12">
      <div className="text-center mb-6">
        <h3 className={`font-space-grotesk text-2xl md:text-3xl font-extrabold uppercase tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
          Sports Gallery
        </h3>
        <p className={`text-sm mt-1 ${muted}`}>Moments from the field, the court and the track.</p>
      </div>

      {sports.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-6 md:justify-center" role="group" aria-label="Sports">
          {['All', ...sports].map((s) => {
            const active = sport === s;
            return (
              <button
                key={s}
                onClick={() => { setSport(s); setShowAll(false); }}
                aria-pressed={active}
                className={`shrink-0 px-4 py-2 rounded-full border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? 'bg-yellow-400 text-slate-900 border-yellow-400'
                    : isDarkMode
                      ? 'bg-white/5 text-slate-300 border-white/10 hover:border-yellow-400/50'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-yellow-500'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
        {visible.map((p, i) => (
          <button
            key={p.id}
            onClick={() => open(i)}
            aria-label={`Open photo${p.caption ? `: ${p.caption}` : ''}`}
            className={`group relative aspect-square overflow-hidden rounded-2xl border cursor-pointer ${isDarkMode ? 'border-white/10 bg-slate-900' : 'border-slate-200 bg-slate-100'}`}
          >
            <img
              referrerPolicy="no-referrer"
              src={p.url}
              alt={p.caption || `${p.sport} photo`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            />
            <div className="absolute inset-x-0 bottom-0 p-3 pt-10 bg-gradient-to-t from-slate-950/85 to-transparent text-left">
              <span className="inline-block px-2 py-0.5 mb-1 bg-yellow-400/25 border border-yellow-400/40 text-yellow-300 text-[9px] font-bold uppercase tracking-widest rounded">
                {p.sport}
              </span>
              {(p.caption || p.event) && (
                <p className="text-[11px] md:text-xs font-semibold text-white leading-snug line-clamp-2">{p.caption || p.event}</p>
              )}
            </div>
          </button>
        ))}
      </div>

      <p aria-live="polite" className={`text-center text-xs mt-4 ${muted}`}>
        {filtered.length} {filtered.length === 1 ? 'photo' : 'photos'}
      </p>

      {filtered.length > PAGE_SIZE && (
        <div className="mt-4 text-center">
          <ShowMoreButton
            expanded={showAll}
            onToggle={() => { setShowAll((v) => !v); track('sports_gallery_toggle'); }}
            moreLabel={`Show all ${filtered.length} photos`}
            lessLabel="Show fewer photos"
            isDarkMode={isDarkMode}
          />
        </div>
      )}
    </div>
  );
}
