import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle, MessageCircle, X, Loader2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { DEPARTMENT_OPTIONS, LEVEL_OPTIONS } from '../adminSections';
import { toWhatsAppNumber } from '../lib/whatsapp';
import { track } from '../lib/analytics';

const LAST_SENT_KEY = 'nass_seller_apply_at';
const WAIT_MS = 10 * 60 * 1000; // one application per 10 minutes from the same phone

interface SellerApplicationProps {
  open: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  /** Categories already on the marketplace, offered as suggestions */
  categories: string[];
  /** Secretariat WhatsApp number (international form) used to send product photos */
  secretariatWhatsApp: string;
}

const EMPTY = {
  brandName: '', ownerName: '', category: '', productName: '', price: '', description: '',
  whatsapp: '', website: '', department: '', level: '', matricNo: '', confirm: false, company: '',
};
type FormState = typeof EMPTY;

const cleanWebsite = (raw: string): string => {
  const v = raw.trim();
  if (!v) return '';
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};

export function SellerApplication({ open, onClose, isDarkMode, categories, secretariatWhatsApp }: SellerApplicationProps) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { brand: string }>(null);
  const firstField = useRef<HTMLInputElement>(null);

  // Escape closes, the page behind stays still, and the first box is ready to type in
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => firstField.current?.focus(), 80);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      clearTimeout(t);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const set = (key: keyof FormState, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => { const n = { ...e }; delete n[key]; return n; });
  };

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (form.brandName.trim().length < 2) e.brandName = 'Enter your brand name.';
    if (form.ownerName.trim().length < 2) e.ownerName = 'Enter your full name.';
    if (!form.category.trim()) e.category = 'Choose or type a category, for example Food.';
    if (form.description.trim().length < 10) e.description = 'Tell buyers what you sell (at least 10 characters).';
    const digits = toWhatsAppNumber(form.whatsapp);
    if (digits.length < 10 || digits.length > 15) e.whatsapp = 'Enter a valid WhatsApp number, for example 08012345678.';
    if (!form.department) e.department = 'Choose your department.';
    if (!form.level) e.level = 'Choose your level.';
    const site = cleanWebsite(form.website);
    if (site && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(site)) e.website = 'That web address does not look right.';
    if (!form.confirm) e.confirm = 'Please confirm that you are a LASU student.';
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const found = validate();
    setErrors(found);
    setFormError('');
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      (document.getElementById(`apply-${first}`) as HTMLElement | null)?.focus();
      return;
    }
    if (form.company) { setDone({ brand: form.brandName.trim() }); return; } // a bot filled the hidden box: pretend it worked

    let last = 0;
    try { last = Number(localStorage.getItem(LAST_SENT_KEY) || 0); } catch { /* private mode: fine */ }
    if (Date.now() - last < WAIT_MS) {
      setFormError('You already sent an application a moment ago. Please wait a few minutes before sending another.');
      return;
    }

    setBusy(true);
    try {
      await addDoc(collection(db, 'sellerApplications'), {
        brandName: form.brandName.trim(),
        ownerName: form.ownerName.trim(),
        category: form.category.trim(),
        productName: form.productName.trim(),
        price: form.price.trim(),
        description: form.description.trim(),
        whatsappNumber: toWhatsAppNumber(form.whatsapp),
        website: cleanWebsite(form.website),
        department: form.department,
        level: form.level,
        matricNo: form.matricNo.trim(),
        status: 'Pending',
        createdAt: serverTimestamp(),
      });
      try { localStorage.setItem(LAST_SENT_KEY, String(Date.now())); } catch { /* private mode: fine */ }
      track('marketplace_apply_submit');
      setDone({ brand: form.brandName.trim() });
      setForm(EMPTY);
    } catch (err) {
      console.error('Seller application failed:', err);
      setFormError("We couldn't send your application. Please check your internet connection and try again, or message the Secretariat on WhatsApp.");
    } finally {
      setBusy(false);
    }
  };

  const close = () => { setDone(null); setErrors({}); setFormError(''); onClose(); };

  const dark = isDarkMode;
  const input = `w-full rounded-xl border px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-yellow-400/60 ${
    dark ? 'bg-white/5 border-white/15 text-slate-100 placeholder-slate-500' : 'bg-white border-slate-300 text-slate-900 placeholder-slate-500'
  }`;
  const label = `block text-xs font-bold uppercase tracking-wider mb-1.5 ${dark ? 'text-slate-300' : 'text-slate-700'}`;
  const err = (k: string) => errors[k] && <p role="alert" className="mt-1 text-xs font-semibold text-red-400">{errors[k]}</p>;

  const photosLink = done
    ? `https://wa.me/${secretariatWhatsApp}?text=${encodeURIComponent(`Hello NASS LASU Secretariat, I just applied to sell on the Online Marketplace (brand: ${done.brand}). Here are photos of my brand and product.`)}`
    : '';

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end md:items-center justify-center bg-black/70 p-0 md:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-title"
        className={`w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl border p-6 md:p-8 shadow-2xl ${
          dark ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h3 id="apply-title" className="font-space-grotesk text-xl md:text-2xl font-extrabold">Apply to sell on the marketplace</h3>
            <p className={`text-sm mt-1 ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
              For student-owned businesses. The Secretariat reviews every application before anything goes live.
            </p>
          </div>
          <button onClick={close} aria-label="Close" className={`shrink-0 p-2 rounded-full ${dark ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}>
            <X size={20} />
          </button>
        </div>

        {done ? (
          <div className="text-center py-4" role="status">
            <CheckCircle size={44} className="mx-auto text-emerald-500 mb-3" />
            <h4 className="text-lg font-extrabold mb-2">Application received</h4>
            <p className={`text-sm mb-5 ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
              Thank you{done.brand ? `, ${done.brand} is in the queue` : ''}. The Secretariat will review it and contact you on WhatsApp.
              To finish your listing, send 2 to 3 clear photos of your brand and product.
            </p>
            <a
              href={photosLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track('marketplace_apply_photos')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-500 text-white rounded-full text-xs font-extrabold uppercase tracking-widest"
            >
              <MessageCircle size={16} /> Send photos on WhatsApp
            </a>
            <div className="mt-4"><button onClick={close} className={`text-sm font-semibold underline ${dark ? 'text-slate-400' : 'text-slate-600'}`}>Close</button></div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {/* hidden trap for spam bots; real people never see or fill this */}
            <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.company} onChange={(e) => set('company', e.target.value)} className="absolute -left-[9999px] w-px h-px opacity-0" />

            <div>
              <label htmlFor="apply-brandName" className={label}>Brand name *</label>
              <input ref={firstField} id="apply-brandName" className={input} value={form.brandName} maxLength={100} onChange={(e) => set('brandName', e.target.value)} placeholder="e.g. Mama Put Delights" />
              {err('brandName')}
            </div>
            <div>
              <label htmlFor="apply-ownerName" className={label}>Your full name *</label>
              <input id="apply-ownerName" className={input} value={form.ownerName} maxLength={100} onChange={(e) => set('ownerName', e.target.value)} autoComplete="name" />
              {err('ownerName')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="apply-department" className={label}>Department *</label>
                <select id="apply-department" className={input} value={form.department} onChange={(e) => set('department', e.target.value)}>
                  <option value="">Choose...</option>
                  {DEPARTMENT_OPTIONS.map((d) => <option key={d} value={d}>{d.replace('Department of ', '')}</option>)}
                </select>
                {err('department')}
              </div>
              <div>
                <label htmlFor="apply-level" className={label}>Level *</label>
                <select id="apply-level" className={input} value={form.level} onChange={(e) => set('level', e.target.value)}>
                  <option value="">Choose...</option>
                  {LEVEL_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                {err('level')}
              </div>
            </div>
            <div>
              <label htmlFor="apply-matricNo" className={label}>Matric number (optional)</label>
              <input id="apply-matricNo" className={input} value={form.matricNo} maxLength={50} onChange={(e) => set('matricNo', e.target.value)} />
              <p className={`mt-1 text-xs ${dark ? 'text-slate-500' : 'text-slate-600'}`}>Only the Secretariat sees this. It helps us verify you faster and earn the Verified badge.</p>
            </div>
            <div>
              <label htmlFor="apply-category" className={label}>Category *</label>
              <input id="apply-category" list="apply-categories" className={input} value={form.category} maxLength={50} onChange={(e) => set('category', e.target.value)} placeholder="Food, Fashion, Tech, Services..." />
              <datalist id="apply-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              {err('category')}
            </div>
            <div>
              <label htmlFor="apply-productName" className={label}>Main product or service</label>
              <input id="apply-productName" className={input} value={form.productName} maxLength={120} onChange={(e) => set('productName', e.target.value)} placeholder="e.g. Jollof rice pack" />
            </div>
            <div>
              <label htmlFor="apply-price" className={label}>Price (optional)</label>
              <input id="apply-price" className={input} value={form.price} maxLength={60} onChange={(e) => set('price', e.target.value)} placeholder="e.g. ₦2,500 or From ₦1,500" />
            </div>
            <div>
              <label htmlFor="apply-description" className={label}>What do you sell? *</label>
              <textarea id="apply-description" rows={4} className={input} value={form.description} maxLength={600} onChange={(e) => set('description', e.target.value)} placeholder="A short description buyers will read on your card" />
              <p className={`mt-1 text-xs text-right ${dark ? 'text-slate-500' : 'text-slate-600'}`}>{form.description.length}/600</p>
              {err('description')}
            </div>
            <div>
              <label htmlFor="apply-whatsapp" className={label}>WhatsApp number for orders *</label>
              <input id="apply-whatsapp" type="tel" inputMode="tel" className={input} value={form.whatsapp} maxLength={20} onChange={(e) => set('whatsapp', e.target.value)} placeholder="08012345678" autoComplete="tel" />
              {err('whatsapp')}
            </div>
            <div>
              <label htmlFor="apply-website" className={label}>Website or Instagram link (optional)</label>
              <input id="apply-website" className={input} value={form.website} maxLength={300} onChange={(e) => set('website', e.target.value)} placeholder="instagram.com/yourbrand" />
              {err('website')}
            </div>
            <div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input id="apply-confirm" type="checkbox" checked={form.confirm} onChange={(e) => set('confirm', e.target.checked)} className="mt-1 w-5 h-5 accent-yellow-400" />
                <span className={`text-sm ${dark ? 'text-slate-300' : 'text-slate-700'}`}>I confirm that I am a student of Lagos State University and that the information above is true.</span>
              </label>
              {err('confirm')}
            </div>

            {formError && <p role="alert" className="rounded-xl bg-red-500/10 border border-red-500/40 p-3 text-sm font-semibold text-red-400">{formError}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-60 text-slate-900 text-sm font-extrabold uppercase tracking-widest cursor-pointer"
            >
              {busy ? <><Loader2 size={18} className="animate-spin" /> Sending...</> : 'Send application'}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
