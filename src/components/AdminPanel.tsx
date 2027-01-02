import React, { useState, useEffect, useMemo } from 'react';
import { collection, addDoc, deleteDoc, updateDoc, doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from '../lib/firebase';
import {
  Shield, Plus, Trash2, Edit, Search, Eye, Upload, Loader2, FolderKanban,
  X, Save, Image as ImageIcon, LogOut, AlertTriangle, Globe, Sparkles, Megaphone, ShieldCheck
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { AdminField, AdminSection, BUILT_IN_SECTIONS, blankItemFor, withOrderField, sortByOrder } from '../adminSections';
import { isAuthorizedAdmin, isLimitedOfficer as isLimitedOfficerEmail } from '../adminAuth';

// ============================================================================
// FILE / IMAGE UPLOAD HELPERS
// ============================================================================

const compressImageToBlob = (file: File, maxDim = 1280, quality = 0.8): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = (e) => { img.src = e.target?.result as string; };
    reader.onerror = reject;
    img.onload = () => {
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
        else { width = Math.round((width * maxDim) / height); height = maxDim; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(file); return; }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => (blob ? resolve(blob) : resolve(file)), 'image/jpeg', quality);
    };
    img.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
};

const uploadFile = async (file: File): Promise<string> => {
  const isImage = file.type.startsWith('image/');
  const uploadBody: Blob = isImage ? await compressImageToBlob(file) : file;
  const wasCompressed = isImage && uploadBody !== file;
  const ext = wasCompressed ? 'jpg' : (file.name.split('.').pop() || 'bin');
  const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.[a-zA-Z0-9]+$/, '')}.${ext}`;
  const storageRef = ref(storage, `uploads/${fileName}`);
  // File names are unique (timestamped), so browsers can safely cache them for a year.
  await uploadBytes(storageRef, uploadBody, {
    contentType: uploadBody.type || file.type || undefined,
    cacheControl: 'public,max-age=31536000',
  });
  return await getDownloadURL(storageRef);
};

const parseGallery = (value: any): string[] => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) return value.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
};

// ============================================================================
// REUSABLE INPUT WIDGETS
// ============================================================================

const FileUploadZone = ({ value, onChange, label, highContrast }: { value: string; onChange: (val: string) => void; label: string; highContrast: boolean; }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');

  const processFile = async (file: File) => {
    setIsUploading(true);
    setError('');
    try {
      onChange(await uploadFile(file));
    } catch (err) {
      console.error('Error uploading file:', err);
      setError('Upload failed. Check your internet connection and Firebase Storage/billing, then try again.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className={`w-full rounded-xl border-2 border-dashed transition-colors flex flex-col items-center justify-center p-6 text-center cursor-pointer ${
        isDragging ? 'border-yellow-400 bg-yellow-400/10' : highContrast ? 'border-white/50 bg-black hover:border-white' : 'border-white/10 bg-slate-900/50 hover:border-white/30'
      }`}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
      onDrop={async (e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files?.[0]) await processFile(e.dataTransfer.files[0]); }}
      onClick={() => !isUploading && document.getElementById(`file-upload-${label}`)?.click()}
    >
      <input
        type="file"
        id={`file-upload-${label}`}
        className="hidden"
        onChange={async (e) => { if (e.target.files?.[0]) { const f = e.target.files[0]; e.target.value = ''; await processFile(f); } }}
        accept="image/*,.pdf,.doc,.docx"
      />
      {isUploading ? (
        <>
          <Loader2 size={32} className="mb-3 text-yellow-400 animate-spin" />
          <p className="text-sm text-white font-bold mb-1">Uploading...</p>
        </>
      ) : (
        <>
          <Upload size={32} className={`mb-3 ${isDragging ? 'text-yellow-400' : 'text-slate-400'}`} />
          <p className="text-sm text-white font-bold mb-1">{value ? 'File Ready' : `Upload ${label}`}</p>
          <p className="text-xs text-slate-400 max-w-full truncate px-2">
            {value ? (value.startsWith('data:') ? 'Image processed & saved' : value.split('/').pop()) : 'Drag & drop, or click to browse'}
          </p>
          {value && (value.startsWith('data:') || value.startsWith('http')) && (
            <div className="mt-3 w-20 h-20 rounded-lg overflow-hidden border border-white/20 shadow-md">
              <img src={value} alt="Preview" className="w-full h-full object-cover" />
            </div>
          )}
        </>
      )}
      {error && <p className="mt-3 text-xs font-bold text-red-400">{error}</p>}
    </div>
  );
};

const GalleryUploadZone = ({ value, onChange, highContrast }: { value: string; onChange: (val: string) => void; highContrast: boolean; }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState('');
  const images = parseGallery(value);

  const handleFiles = async (files: FileList) => {
    if (!files.length) return;
    setIsUploading(true);
    setProgress({ current: 0, total: files.length });
    setError('');
    const uploaded: string[] = [];
    let failed = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        try {
          uploaded.push(await uploadFile(files[i]));
        } catch (err) {
          failed++;
          console.error('Error uploading gallery image:', err);
        }
        setProgress({ current: i + 1, total: files.length });
      }
      if (uploaded.length > 0) onChange(Array.from(new Set([...images, ...uploaded])).join(','));
      if (failed > 0) setError(`${failed} of ${files.length} photos failed to upload. Check your internet connection and Firebase Storage/billing, then try those again.`);
    } finally {
      setIsUploading(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="p-4 rounded-xl border-2 border-dashed border-yellow-400/30 bg-yellow-400/5 flex flex-col items-center justify-center text-center space-y-3">
        <label className="cursor-pointer flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-slate-900 px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-lg shadow-yellow-400/20">
          {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          {isUploading ? `Uploading (${progress ? `${progress.current}/${progress.total}` : '...'})` : 'Batch Upload Photos'}
          <input type="file" multiple accept="image/*" className="hidden" disabled={isUploading} onChange={(e) => e.target.files && handleFiles(e.target.files)} />
        </label>
        <span className="text-[11px] text-slate-400">Select multiple photos at once</span>
        {error && <p className="text-xs font-bold text-red-400">{error}</p>}
        {progress && (
          <div className="w-full bg-slate-900/90 p-3 rounded-xl border border-yellow-400/30 space-y-2 mt-2 text-left">
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-white/10">
              <div className="h-full bg-gradient-to-r from-yellow-500 to-yellow-300 transition-all duration-300 rounded-full" style={{ width: `${(progress.current / progress.total) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
      {images.length > 0 && (
        <div>
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-slate-300">Gallery ({images.length} photos)</span>
            <button type="button" onClick={() => onChange('')} className="text-[10px] text-red-400 hover:text-red-300 font-bold">Clear All</button>
          </div>
          <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2 bg-slate-900/60 rounded-xl border border-white/5">
            {images.map((img, idx) => (
              <div key={idx} className="relative group w-14 h-14 rounded-lg overflow-hidden border border-white/20 shrink-0">
                <img src={img} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                <button type="button" onClick={() => onChange(images.filter((_, i) => i !== idx).join(','))} className="absolute top-0.5 right-0.5 bg-red-600 text-white p-0.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// HERO PHOTOS BATCH UPLOADER
// Each uploaded image becomes its own document in the existing heroPhotos
// collection. The document schema remains: imageUrl + caption.
// ============================================================================
const HeroPhotosBatchUploader = ({ highContrast }: { highContrast: boolean }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleBatchUpload = async (fileList: File[] | null) => {
    if (!fileList?.length) return;

    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    if (!files.length) {
      setError('Please select valid image files.');
      return;
    }

    setIsUploading(true);
    setError('');
    setSuccess('');
    setProgress({ current: 0, total: files.length });

    let uploaded = 0;
    const failures: string[] = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      try {
        const imageUrl = await uploadFile(file);
        const caption = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

        await addDoc(collection(db, 'heroPhotos'), {
          imageUrl,
          caption,
          createdAt: new Date().toISOString(),
        });
        uploaded++;
      } catch (uploadError) {
        console.error(`Failed to upload hero photo: ${file.name}`, uploadError);
        failures.push(file.name);
      } finally {
        setProgress({ current: index + 1, total: files.length });
      }
    }

    if (uploaded) {
      setSuccess(`${uploaded} of ${files.length} hero photo(s) uploaded successfully.`);
    }
    if (failures.length) {
      setError(`${failures.length} photo(s) failed: ${failures.join(', ')}. You can select them again to retry.`);
    }

    setIsUploading(false);
  };

  return (
    <div className={`mb-6 p-5 rounded-2xl border ${highContrast ? 'bg-black border-white' : 'bg-slate-900/80 border-yellow-400/30'}`}>
      <div className="flex items-center gap-2 mb-2">
        <ImageIcon size={18} className="text-yellow-400" />
        <h4 className="text-sm font-bold text-white">Batch Upload Hero Photos</h4>
      </div>
      <p className="text-xs text-slate-400 mb-4">
        Select multiple images at once. Each photo is uploaded to Firebase Storage and saved as a separate record in Hero Photos.
      </p>

      <label className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${isUploading ? 'bg-slate-700 text-slate-300 cursor-not-allowed' : 'bg-yellow-400 hover:bg-yellow-300 text-slate-900'}`}>
        {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
        {isUploading ? `Uploading ${progress.current}/${progress.total}...` : 'Choose Multiple Photos'}
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={isUploading}
          className="hidden"
          onChange={(event) => {
            // copy the chosen photos BEFORE clearing the box (in Chrome, clearing the box also empties the list)
            const selectedFiles = Array.from(event.target.files ?? []);
            event.target.value = '';
            void handleBatchUpload(selectedFiles);
          }}
        />
      </label>

      {isUploading && (
        <div className="mt-4">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Upload progress</span>
            <span>{progress.current} / {progress.total}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-yellow-400 transition-all duration-300"
              style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {success && <p className="mt-3 text-xs font-bold text-green-400">{success}</p>}
      {error && <p className="mt-3 text-xs font-bold text-red-400">{error}</p>}
    </div>
  );
};

// ============================================================================
// Sports Photos: upload many photos at once. Everything in one batch gets the sport (and optional
// event) chosen above the button. Each photo becomes one record in the sportsPhotos collection.
// ============================================================================
// Same list as SPORT_OPTIONS in adminSections.ts (kept here so this file never depends on that file being updated first)
const SPORT_CHOICES = ['Football', 'Basketball', 'Track & Field', 'Indoor Games', 'Other'];

const SportsPhotosBatchUploader = ({ highContrast }: { highContrast: boolean }) => {
  const [sport, setSport] = useState<string>(SPORT_CHOICES[0]);
  const [eventName, setEventName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleBatchUpload = async (fileList: File[] | null) => {
    if (!fileList?.length) return;

    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/') && file.size <= 25 * 1024 * 1024);
    if (!files.length) {
      setError('Please select photos (JPG, PNG or WebP), up to 25 MB each.');
      return;
    }

    setIsUploading(true);
    setError('');
    setSuccess('');
    setProgress({ current: 0, total: files.length });

    let uploaded = 0;
    const failures: string[] = [];

    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      try {
        const imageUrl = await uploadFile(file);
        const caption = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();

        await addDoc(collection(db, 'sportsPhotos'), {
          imageUrl,
          caption,
          sport,
          event: eventName.trim(),
          createdAt: new Date().toISOString(),
        });
        uploaded++;
      } catch (uploadError) {
        console.error(`Failed to upload sports photo: ${file.name}`, uploadError);
        failures.push(file.name);
      } finally {
        setProgress({ current: index + 1, total: files.length });
      }
    }

    if (uploaded) {
      setSuccess(`${uploaded} of ${files.length} photo(s) added to ${sport}.`);
    }
    if (failures.length) {
      setError(`${failures.length} photo(s) failed: ${failures.join(', ')}. You can select them again to retry.`);
    }

    setIsUploading(false);
  };

  const field = 'rounded-xl px-3 py-2.5 text-xs bg-slate-800 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-yellow-400/50';

  return (
    <div className={`mb-6 p-5 rounded-2xl border ${highContrast ? 'bg-black border-white' : 'bg-slate-900/80 border-yellow-400/30'}`}>
      <div className="flex items-center gap-2 mb-2">
        <ImageIcon size={18} className="text-yellow-400" />
        <h4 className="text-sm font-bold text-white">Batch Upload Sports Photos</h4>
      </div>
      <p className="text-xs text-slate-400 mb-4">
        Choose the sport first, then select as many photos as you like. Every photo in this batch gets that sport (and the event name, if you type one).
        The photo's file name becomes its caption, and you can edit it afterwards.
      </p>

      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <label className="block">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Sport</span>
          <select aria-label="Sport for this batch" value={sport} disabled={isUploading} onChange={(e) => setSport(e.target.value)} className={`w-full ${field}`}>
            {SPORT_CHOICES.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Event (optional)</span>
          <input aria-label="Event for this batch" value={eventName} disabled={isUploading} onChange={(e) => setEventName(e.target.value)} maxLength={80} placeholder="e.g. Dean's Cup 2026" className={`w-full ${field}`} />
        </label>
      </div>

      <label className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${isUploading ? 'bg-slate-700 text-slate-300 cursor-not-allowed' : 'bg-yellow-400 hover:bg-yellow-300 text-slate-900'}`}>
        {isUploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
        {isUploading ? `Uploading ${progress.current}/${progress.total}...` : 'Choose Multiple Photos'}
        <input
          id="sports-bulk-upload"
          type="file"
          accept="image/*"
          multiple
          disabled={isUploading}
          className="hidden"
          onChange={(event) => {
            // copy the chosen photos BEFORE clearing the box (in Chrome, clearing the box also empties the list)
            const selectedFiles = Array.from(event.target.files ?? []);
            event.target.value = '';
            void handleBatchUpload(selectedFiles);
          }}
        />
      </label>

      {isUploading && (
        <div className="mt-4">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span>Upload progress</span>
            <span>{progress.current} / {progress.total}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-yellow-400 transition-all duration-300"
              style={{ width: `${progress.total ? (progress.current / progress.total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {success && <p role="status" className="mt-3 text-xs font-bold text-green-400">{success}</p>}
      {error && <p role="alert" className="mt-3 text-xs font-bold text-red-400">{error}</p>}
    </div>
  );
};

const AdminFieldInput = ({ field, value, onChange, highContrast }: { field: AdminField; value: any; onChange: (val: any) => void; highContrast: boolean; }) => {
  switch (field.type) {
    case 'textarea':
    case 'richtext':
      return (
        <textarea
          className="w-full bg-slate-900/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-yellow-400"
          rows={field.type === 'richtext' ? 10 : 4}
          value={value || ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'select':
      return (
        <select className="w-full bg-slate-900/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-yellow-400" value={value || ''} onChange={(e) => onChange(e.target.value)}>
          {(field.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      );
    case 'number':
      return (
        <input type="number" className="w-full bg-slate-900/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-yellow-400" value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
      );
    case 'url':
      return (
        <input type="url" placeholder={field.placeholder || 'https://...'} className="w-full bg-slate-900/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-yellow-400" value={value || ''} onChange={(e) => onChange(e.target.value)} />
      );
    case 'image':
      return <FileUploadZone label={field.label} value={value || ''} onChange={onChange} highContrast={highContrast} />;
    case 'gallery':
      return <GalleryUploadZone value={value || ''} onChange={onChange} highContrast={highContrast} />;
    case 'text':
    default:
      return (
        <input type="text" placeholder={field.placeholder} className="w-full bg-slate-900/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:outline-none focus:border-yellow-400" value={value || ''} onChange={(e) => onChange(e.target.value)} />
      );
  }
};

// ============================================================================
// NEW SECTION MODAL
// ============================================================================

const NewSectionModal = ({ onClose, onCreate, highContrast }: { onClose: () => void; onCreate: (section: AdminSection) => void; highContrast: boolean; }) => {
  const [label, setLabel] = useState('');
  const [fields, setFields] = useState<AdminField[]>([{ key: 'title', label: 'Title', type: 'text' }]);

  const addField = () => setFields([...fields, { key: '', label: '', type: 'text' }]);
  const updateField = (idx: number, patch: Partial<AdminField>) => setFields(fields.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  const removeField = (idx: number) => setFields(fields.filter((_, i) => i !== idx));

  const canSave = label.trim().length > 0 && fields.every((f) => f.key.trim() && f.label.trim());

  const handleCreate = () => {
    const collectionName = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || `section_${Date.now()}`;
    const section: AdminSection = {
      key: `custom_${collectionName}`,
      label: label.trim(),
      collection: collectionName,
      titleField: fields[0]?.key || 'title',
      subtitleField: fields[1]?.key,
      fields: fields.map((f) => ({ ...f, key: f.key.trim().replace(/\s+/g, '_') })),
      isCustom: true,
    };
    onCreate(section);
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={`w-full max-w-lg rounded-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto ${highContrast ? 'bg-black border-2 border-white' : 'bg-slate-900 border border-white/10'}`}>
        <div className="flex justify-between items-center">
          <h4 className="text-lg font-bold text-white">New Section</h4>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
        </div>
        <p className="text-xs text-slate-400">
          This creates a new tab in the Admin Panel backed by its own Firestore collection — no code needed. Add whatever fields this section should have.
        </p>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Section Name (e.g. "Gallery Album", "Volunteers")</label>
          <input className="w-full bg-slate-800 border border-white/10 rounded-lg p-2.5 text-sm text-white" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Volunteers" />
        </div>

        <div className="space-y-2">
          <label className="block text-xs text-slate-400">Fields</label>
          {fields.map((f, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input className="flex-1 bg-slate-800 border border-white/10 rounded-lg p-2 text-xs text-white" placeholder="Field label (e.g. Name)" value={f.label} onChange={(e) => updateField(idx, { label: e.target.value, key: e.target.value.trim().toLowerCase().replace(/\s+/g, '_') })} />
              <select className="bg-slate-800 border border-white/10 rounded-lg p-2 text-xs text-white" value={f.type} onChange={(e) => updateField(idx, { type: e.target.value as any })}>
                <option value="text">Text</option>
                <option value="textarea">Long Text</option>
                <option value="image">Image</option>
                <option value="gallery">Photo Gallery</option>
                <option value="url">Link</option>
                <option value="number">Number</option>
              </select>
              <button type="button" onClick={() => removeField(idx)} className="text-red-400 hover:text-red-300 p-1"><X size={16} /></button>
            </div>
          ))}
          <button type="button" onClick={addField} className="text-xs text-yellow-400 hover:text-yellow-300 font-bold flex items-center gap-1"><Plus size={14} /> Add Field</button>
        </div>

        <div className="flex gap-3 pt-2">
          <button disabled={!canSave} onClick={handleCreate} className="bg-yellow-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-bold px-5 py-2.5 rounded-xl text-sm">Create Section</button>
          <button onClick={onClose} className="bg-white/10 text-white font-bold px-5 py-2.5 rounded-xl text-sm">Cancel</button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// PARTNERS & SPONSORS CONFIGURATION
// ============================================================================

// Full-admin tab for the scrolling ticker and the OLD single bulletin.
// News updates themselves now live in the 'News Flash' list (see adminSections.ts).
const NEWS_SECTION: AdminSection = {
  key: 'site_content',
  label: 'Ticker & Old Bulletin',
  collection: 'siteContent',
  titleField: 'label',
  fields: [],
};

const PARTNERS_SECTION: AdminSection = {
  key: 'partners',
  label: 'Partners',
  collection: 'partners',
  titleField: 'name',
  subtitleField: 'partnershipType',
  fields: [
    { key: 'name', label: 'Organization Name', type: 'text', required: true, placeholder: 'e.g. Magna Collective, AI Society' },
    { key: 'partnershipType', label: 'Partnership Type', type: 'text', placeholder: 'e.g. Official Tech Partner, Media Enabler' },
    { key: 'logoUrl', label: 'Partner Logo', type: 'image' },
    { key: 'bio', label: 'Partner Bio / Overview', type: 'textarea', placeholder: 'Brief summary of the partner...' },
    { key: 'services', label: 'Services / Focus Areas (Comma separated)', type: 'text', placeholder: 'e.g. Cloud Credits, Mentorship, Hackathons' },
    { key: 'website', label: 'Website Link', type: 'url', placeholder: 'https://...' },
    { key: 'instagram', label: 'Instagram Link', type: 'url', placeholder: 'https://instagram.com/...' },
    { key: 'twitter', label: 'Twitter / X Link', type: 'url', placeholder: 'https://x.com/...' },
    { key: 'linkedin', label: 'LinkedIn Link', type: 'url', placeholder: 'https://linkedin.com/company/...' },
  ],
};

const SPONSORS_SECTION: AdminSection = {
  key: 'sponsors',
  label: 'Sponsors',
  collection: 'sponsors',
  titleField: 'name',
  subtitleField: 'tier',
  fields: [
    { key: 'name', label: 'Sponsor / Company Name', type: 'text', required: true, placeholder: 'e.g. Prospera Finance, CWAY' },
    { key: 'tier', label: 'Sponsorship Tier', type: 'text', placeholder: 'e.g. Headline Sponsor, Platinum, Gold' },
    { key: 'logoUrl', label: 'Sponsor Logo', type: 'image' },
    { key: 'bio', label: 'Corporate Bio / Statement', type: 'textarea', placeholder: 'Message or remark from sponsor...' },
    { key: 'products', label: 'Featured Products / Student Offers (Comma separated)', type: 'text', placeholder: 'e.g. 20% Discount, Free SIMs, Energy Drinks' },
    { key: 'website', label: 'Website Link', type: 'url', placeholder: 'https://...' },
    { key: 'instagram', label: 'Instagram Link', type: 'url', placeholder: 'https://instagram.com/...' },
    { key: 'twitter', label: 'Twitter / X Link', type: 'url', placeholder: 'https://x.com/...' },
    { key: 'linkedin', label: 'LinkedIn Link', type: 'url', placeholder: 'https://linkedin.com/company/...' },
  ],
};

// ============================================================================
// MAIN ADMIN PANEL
// ============================================================================

// ---- Seller applications: newest pending ones first ----
const timeOf = (v: any): number =>
  typeof v?.toMillis === 'function' ? v.toMillis() : typeof v === 'string' ? Date.parse(v) || 0 : v?.seconds ? v.seconds * 1000 : 0;
const pendingFirst = (a: any, b: any): number => {
  const rank = (x: any) => (x.status === 'Pending' || !x.status ? 0 : 1);
  return rank(a) - rank(b) || timeOf(b.createdAt) - timeOf(a.createdAt);
};

export const AdminPanel = () => {
  const [user, setUser] = useState<any>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [customSections, setCustomSections] = useState<AdminSection[]>([]);
  const [activeSectionKey, setActiveSectionKey] = useState<string>('events');
  const [data, setData] = useState<any[]>([]);
  const [vaultData, setVaultData] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [highContrast, setHighContrast] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showNewSection, setShowNewSection] = useState(false);

  // Marquee Ticker State
  const [marqueeInput, setMarqueeInput] = useState('');
  const [isSavingMarquee, setIsSavingMarquee] = useState(false);
  const [marqueeSuccess, setMarqueeSuccess] = useState(false);

  // News Flash Bulletin State
  const [newsFlashText, setNewsFlashText] = useState('');
  const [newsFlashStatus, setNewsFlashStatus] = useState('Active');
  const [newsFlashHeadline, setNewsFlashHeadline] = useState('');
  const [newsFlashImages, setNewsFlashImages] = useState('');
  const [savingNewsFlash, setSavingNewsFlash] = useState(false);
  const [newsFlashSuccess, setNewsFlashSuccess] = useState(false);
  const [oldBulletinBusy, setOldBulletinBusy] = useState(false);

  // Email Normalization & Officer Checks
  const userEmailNormalized = user?.email?.toLowerCase().trim() || '';
  const isLimitedOfficer = isLimitedOfficerEmail(userEmailNormalized);

  // Combine built-ins and custom sections
  const allSections = useMemo(() => {
    const rawList = [
      PARTNERS_SECTION,
      SPONSORS_SECTION,
      ...BUILT_IN_SECTIONS,
      NEWS_SECTION,
      ...customSections
    ].map(withOrderField);

    if (isLimitedOfficer) {
      // Media officers only get the Events and News Flash tabs
      return rawList.filter((sec) => sec.key === 'events' || sec.key === 'newsFlash');
    }

    return rawList;
  }, [customSections, isLimitedOfficer]);

  // Adjust default active section key if current key isn't allowed
  useEffect(() => {
    if (isLimitedOfficer && activeSectionKey !== 'events' && activeSectionKey !== 'newsFlash') {
      setActiveSectionKey('events');
    }
  }, [isLimitedOfficer, activeSectionKey]);

  const activeSection = useMemo(() => {
    return allSections.find((s) => s.key === activeSectionKey) || allSections[0];
  }, [allSections, activeSectionKey]);

  // --- Auth Listener ---
  useEffect(() => {
    try {
      const unsubscribe = auth.onAuthStateChanged(
        (u) => setUser(u),
        (err) => {
          console.warn('Firebase Auth error:', err);
          if (err?.message?.includes('configuration-not-found') || (err as any)?.code === 'auth/configuration-not-found') {
            setAuthError("Firebase Authentication is not enabled for this project. Enable it in Firebase Console -> Authentication.");
          }
        }
      );
      return () => unsubscribe();
    } catch (e) {
      console.warn('Auth listener error:', e);
    }
  }, []);

  const authorized = isAuthorizedAdmin(user?.email) || isLimitedOfficer;

  const handleLogin = async () => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      const res = await signInWithPopup(auth, provider);
      setUser(res.user);
    } catch (err: any) {
      console.error('Login error:', err);
      if (err?.code === 'auth/configuration-not-found' || err?.message?.includes('configuration-not-found')) {
        setAuthError("Firebase Authentication is not enabled. Enable it in Firebase Console -> Authentication.");
      } else {
        setAuthError(err?.message || 'Login failed. Please check connection.');
      }
    }
  };

  const handleLogout = async () => {
    try { await signOut(auth); } catch (e) { /* ignored */ }
    setUser(null);
  };

  // --- Custom Section Configurations ---
  useEffect(() => {
    if (!user || !authorized || isLimitedOfficer) return;
    const unsub = onSnapshot(collection(db, 'adminSectionConfigs'), (snap) => {
      setCustomSections(snap.docs.map((d) => ({ ...(d.data() as AdminSection), key: `custom_${d.id}` })));
    }, (err) => console.warn('adminSectionConfigs listener error:', err.message));
    return () => unsub();
  }, [user, authorized, isLimitedOfficer]);

  // --- Live Data for active section ---
  useEffect(() => {
    setSelectedIds([]);
    setSearch('');
    if (!user || !authorized || !activeSection) return;
    const q = collection(db, activeSection.collection);
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (error) => console.warn('Firestore error in AdminPanel:', error.message));
    return () => unsubscribe();
  }, [user, authorized, activeSection]);

  // --- Vault items listener for Analytics Chart (Super Admin Only) ---
  useEffect(() => {
    if (!user || !authorized || isLimitedOfficer) return;
    const unsub = onSnapshot(collection(db, 'vaultItems'), (snapshot) => {
      setVaultData(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (error) => console.warn('Firestore error on vaultItems:', error.message));
    return () => unsub();
  }, [user, authorized, isLimitedOfficer]);

  // --- Sync Marquee & News Flash content on Site Content tab ---
  useEffect(() => {
    if (!user || !authorized) return;

    const fetchMarquee = async () => {
      try {
        const docRef = doc(db, 'siteContent', 'marquee_text');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          setMarqueeInput(snap.data().value || '');
        }
      } catch (e) {
        console.warn('Error fetching marquee text:', e);
      }
    };

    const unsubNewsFlash = onSnapshot(doc(db, 'siteContent', 'news_flash_content'), (docSnap) => {
      if (docSnap.exists()) {
        const d = docSnap.data();
        setNewsFlashText(d.text || '');
        setNewsFlashStatus(d.status || 'Active');
        setNewsFlashHeadline(d.headline || '');
        setNewsFlashImages(Array.isArray(d.images) ? d.images.join(',') : (d.images || ''));
      }
    });

    fetchMarquee();
    return () => unsubNewsFlash();
  }, [user, authorized, activeSectionKey]);

  const handleSaveMarquee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!marqueeInput.trim()) return;
    setIsSavingMarquee(true);
    setMarqueeSuccess(false);
    try {
      await setDoc(doc(db, 'siteContent', 'marquee_text'), {
        value: marqueeInput.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: user.email
      }, { merge: true });
      setMarqueeSuccess(true);
      setTimeout(() => setMarqueeSuccess(false), 3000);
    } catch (e) {
      console.error('Failed to save marquee:', e);
    } finally {
      setIsSavingMarquee(false);
    }
  };

  const handleSaveNewsFlash = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNewsFlash(true);
    setNewsFlashSuccess(false);
    try {
      await setDoc(doc(db, 'siteContent', 'news_flash_content'), {
        contentKey: 'news_flash_content',
        text: newsFlashText,
        headline: newsFlashHeadline.trim(),
        images: parseGallery(newsFlashImages),
        status: newsFlashStatus,
        updatedAt: new Date().toISOString(),
        updatedBy: user.email
      }, { merge: true });

      const hasNewsContent = newsFlashText.trim() || newsFlashHeadline.trim() || parseGallery(newsFlashImages).length > 0;

      await setDoc(doc(db, 'siteContent', 'news_flash_status'), {
        contentKey: 'news_flash_status',
        value: hasNewsContent ? newsFlashStatus : 'Inactive'
      }, { merge: true });

      setNewsFlashSuccess(true);
      setTimeout(() => setNewsFlashSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save news flash:', err);
    } finally {
      setSavingNewsFlash(false);
    }
  };

  // ---- The older single bulletin (published before News Flash became a list) ----
  const hasOldBulletin = !!(newsFlashText.trim() || newsFlashHeadline.trim() || parseGallery(newsFlashImages).length > 0);

  const clearOldBulletin = async () => {
    await setDoc(doc(db, 'siteContent', 'news_flash_content'), {
      contentKey: 'news_flash_content',
      text: '',
      headline: '',
      images: [],
      status: 'Inactive',
      updatedAt: new Date().toISOString(),
      updatedBy: user?.email || ''
    }, { merge: true });
    await setDoc(doc(db, 'siteContent', 'news_flash_status'), {
      contentKey: 'news_flash_status',
      value: 'Inactive'
    }, { merge: true });
  };

  const handleDeleteOldBulletin = async () => {
    if (!window.confirm('Delete the old bulletin from the website? This cannot be undone.')) return;
    setOldBulletinBusy(true);
    try {
      await clearOldBulletin();
    } catch (err) {
      console.error('Failed to delete old bulletin:', err);
      window.alert('Could not delete it. Please check your connection and try again.');
    } finally {
      setOldBulletinBusy(false);
    }
  };

  const handleMoveOldBulletin = async () => {
    setOldBulletinBusy(true);
    try {
      const lines = newsFlashText.trim().split('\n');
      const hasHeadline = !!newsFlashHeadline.trim();
      await addDoc(collection(db, 'newsFlash'), {
        headline: hasHeadline ? newsFlashHeadline.trim() : ((lines[0] || '').slice(0, 150) || 'News update'),
        details: hasHeadline ? newsFlashText.trim() : lines.slice(1).join('\n').trim(),
        images: parseGallery(newsFlashImages).join(','),
        date: '',
        status: 'Published',
        createdAt: new Date().toISOString()
      });
      await clearOldBulletin();
    } catch (err) {
      console.error('Failed to move old bulletin:', err);
      window.alert('Could not move it. Please check your connection and try again.');
    } finally {
      setOldBulletinBusy(false);
    }
  };

  const handleCreateSection = async (section: AdminSection) => {
    try {
      await setDoc(doc(db, 'adminSectionConfigs', section.collection), section);
      setShowNewSection(false);
      setActiveSectionKey(section.key);
    } catch (err) {
      console.error('Error creating section:', err);
    }
  };

  const handleDeleteSection = async (section: AdminSection) => {
    if (!window.confirm(`Remove the "${section.label}" tab? (Documents remain in Firestore).`)) return;
    try {
      await deleteDoc(doc(db, 'adminSectionConfigs', section.collection));
      setActiveSectionKey(allSections[0].key);
    } catch (err) {
      console.error('Error deleting section:', err);
    }
  };

  const filteredData = useMemo(() => {
    const base = !search.trim() ? data : data.filter((item) => Object.values(item).some((v) => typeof v === 'string' && v.toLowerCase().includes(search.toLowerCase())));
    return [...base].sort(activeSectionKey === 'sellerApplications' ? pendingFirst : sortByOrder);
  }, [data, search, activeSectionKey]);

  const handleAddItem = () => setEditingItem(blankItemFor(activeSection));
  const handleEdit = (item: any) => setEditingItem(item);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !activeSection) return;
    setSaveError(null);
    try {
      const { id, ...updateData } = editingItem;
      if (id) await updateDoc(doc(db, activeSection.collection, id), updateData);
      else await addDoc(collection(db, activeSection.collection), { ...updateData, createdAt: new Date().toISOString() });
      setEditingItem(null);
    } catch (err: any) {
      console.error('Error saving item:', err);
      setSaveError(err?.message || 'Failed to save item.');
    }
  };

  // ---- Seller applications ----
  // Approving makes a HIDDEN listing in Student Brands; you then add photos, set Verified, and choose Published.
  const handleApproveApplication = async (item: any) => {
    if (!window.confirm(`Create a hidden marketplace listing for "${item.brandName}"?\n\nYou can then add photos and publish it from Student Brands.`)) return;
    try {
      await addDoc(collection(db, 'studentBrands'), {
        name: item.brandName || '',
        owner: item.ownerName || '',
        category: item.category || '',
        productName: item.productName || '',
        price: item.price || '',
        description: item.description || '',
        whatsappNumber: item.whatsappNumber || '',
        contact: '',
        website: item.website || '',
        imageUrl: '',
        productImageUrl: '',
        verified: 'Not verified',
        status: 'Hidden',
        order: 0,
        fromApplication: item.id,
        createdAt: new Date().toISOString(),
      });
      await updateDoc(doc(db, 'sellerApplications', item.id), { status: 'Approved' });
      window.alert('Done. The listing was created and is hidden.\n\nNext: open Student Brands, add photos, set Verified if you have confirmed they are a LASU student, then set Visibility to Published.');
    } catch (err) {
      console.error('Approve application failed:', err);
      window.alert('Sorry, the listing could not be created. Please try again.');
    }
  };

  const handleRejectApplication = async (item: any) => {
    if (!window.confirm(`Reject the application from "${item.brandName}"?`)) return;
    try {
      await updateDoc(doc(db, 'sellerApplications', item.id), { status: 'Rejected' });
    } catch (err) {
      console.error('Reject application failed:', err);
      window.alert('Sorry, that could not be saved. Please try again.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!activeSection) return;
    if (!window.confirm('Delete this item permanently? This cannot be undone.')) return;
    try { await deleteDoc(doc(db, activeSection.collection, id)); } catch (err) { console.error(err); }
  };

  const handleSelectToggle = (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  const handleSelectAllToggle = () => setSelectedIds(selectedIds.length === filteredData.length ? [] : filteredData.map((i) => i.id));

  const handleBulkDelete = async () => {
    if (!activeSection || !window.confirm(`Delete ${selectedIds.length} items?`)) return;
    try {
      await Promise.all(selectedIds.map((id) => deleteDoc(doc(db, activeSection.collection, id))));
      setSelectedIds([]);
    } catch (err) { console.error(err); }
  };

  const handleExportCSV = () => {
    const itemsToExport = selectedIds.length > 0 ? filteredData.filter((i) => selectedIds.includes(i.id)) : filteredData;
    if (itemsToExport.length === 0) return;
    const allKeys = Array.from(new Set(itemsToExport.flatMap(Object.keys))) as string[];
    const csvHeader = allKeys.join(',') + '\n';
    const csvRows = itemsToExport.map((item) => allKeys.map((key) => {
      const value = String((item as any)[key] ?? '');
      return value.includes(',') || value.includes('\n') || value.includes('"') ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(',')).join('\n');
    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${activeSection.collection}-export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const chartData = useMemo(() => {
    const counts: Record<string, { name: string; 'Total Documents': number; 'First Sem': number; 'Second Sem': number }> = {
      Biochem: { name: 'Biochem', 'Total Documents': 0, 'First Sem': 0, 'Second Sem': 0 },
      Microbio: { name: 'Microbio', 'Total Documents': 0, 'First Sem': 0, 'Second Sem': 0 },
      Physics: { name: 'Physics', 'Total Documents': 0, 'First Sem': 0, 'Second Sem': 0 },
      Math: { name: 'Math', 'Total Documents': 0, 'First Sem': 0, 'Second Sem': 0 },
    };
    vaultData.forEach((item) => {
      let deptName = item.department?.replace('Department of ', '') || 'Other';
      if (deptName === 'Biochemistry') deptName = 'Biochem';
      if (deptName === 'Microbiology') deptName = 'Microbio';
      if (deptName === 'Mathematics') deptName = 'Math';
      if (!counts[deptName]) counts[deptName] = { name: deptName, 'Total Documents': 0, 'First Sem': 0, 'Second Sem': 0 };
      counts[deptName]['Total Documents'] += 1;
      if (item.semester === 'First Semester') counts[deptName]['First Sem'] += 1;
      else if (item.semester === 'Second Semester') counts[deptName]['Second Sem'] += 1;
    });
    return Object.values(counts);
  }, [vaultData]);

  // --- Login Gate ---
  if (!user) {
    return (
      <div className="bg-slate-900/80 backdrop-blur-md border border-white/10 rounded-2xl p-8 text-center max-w-lg mx-auto shadow-2xl space-y-4">
        <Shield className="w-12 h-12 text-yellow-400 mx-auto" />
        <h3 className="text-xl font-bold text-white space-grotesk">Admin Access</h3>
        <p className="text-slate-400 text-sm">Sign in to manage website content and resources.</p>
        {authError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-xs text-left space-y-2">
            <p className="font-bold flex items-center gap-1.5 text-red-400">⚠️ Authentication Notice</p>
            <p className="leading-relaxed">{authError}</p>
          </div>
        )}
        <div className="pt-2 flex items-center justify-center">
          <button onClick={handleLogin} className="w-full sm:w-auto bg-yellow-400 text-slate-900 font-bold py-3 px-6 rounded-xl hover:bg-yellow-300 transition-all shadow-lg shadow-yellow-400/20 text-sm flex items-center justify-center gap-2">
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  // --- Authorization Gate ---
  if (!authorized) {
    return (
      <div className="bg-slate-900/80 backdrop-blur-md border border-red-500/30 rounded-2xl p-8 text-center max-w-lg mx-auto shadow-2xl space-y-4">
        <AlertTriangle className="w-12 h-12 text-red-400 mx-auto" />
        <h3 className="text-xl font-bold text-white space-grotesk">Not Authorized</h3>
        <p className="text-slate-400 text-sm">
          Signed in as <span className="text-white font-bold">{user.email}</span>, but this account isn't on the authorized administrator list.
        </p>
        <button onClick={handleLogout} className="text-sm text-yellow-400 hover:text-yellow-300 font-bold flex items-center gap-1.5 mx-auto">
          <LogOut size={14} /> Sign Out
        </button>
      </div>
    );
  }

  return (
    <div className={`${highContrast ? 'bg-black border-2 border-white' : 'bg-slate-900/60 backdrop-blur-md border border-white/10'} rounded-2xl p-6 md:p-8 max-w-4xl mx-auto transition-colors duration-300`}>
      <div className="flex justify-between items-center mb-8 border-b border-white/10 pb-4">
        <div>
          <h3 className="text-2xl font-bold text-white space-grotesk">Website Administration</h3>
          <p className="text-sm text-slate-400">Logged in as {user.email}</p>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={() => setHighContrast(!highContrast)} className={`p-2 rounded-full transition-colors ${highContrast ? 'bg-white text-black' : 'bg-white/10 text-slate-300 hover:bg-white/20'}`} title="Toggle High Contrast Mode">
            <Eye size={18} />
          </button>
          <button onClick={handleLogout} className="text-sm text-yellow-400 hover:text-yellow-300">Sign Out</button>
        </div>
      </div>

      {/* Role Banner */}
      <div className="mb-6 p-4 rounded-2xl bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="text-yellow-400" size={20} />
          <div>
            <span className="text-xs font-black uppercase tracking-widest text-yellow-400 block">
              Logged in as: {user.email}
            </span>
            <span className="text-[11px] text-slate-400">
              {isLimitedOfficer ? 'Limited Access Mode (Events & News Flash Only)' : 'Super Admin Full Access'}
            </span>
          </div>
        </div>
      </div>

      {/* Analytics Chart (Super Admin Only) */}
      {!isLimitedOfficer && (
        <div className={`mb-8 p-4 rounded-xl ${highContrast ? 'bg-black border-2 border-white' : 'bg-white/5 border border-white/10'}`}>
          <h4 className="text-sm font-bold text-white mb-4">Document Distribution by Department</h4>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke={highContrast ? '#ffffff' : '#94a3b8'} fontSize={11} axisLine={false} tickLine={false} />
                <YAxis stroke={highContrast ? '#ffffff' : '#94a3b8'} fontSize={11} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: highContrast ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.05)' }} contentStyle={{ backgroundColor: highContrast ? '#000000' : '#0f172a', borderColor: highContrast ? '#ffffff' : '#334155', borderRadius: '8px', color: '#fff' }} itemStyle={{ fontSize: '13px' }} labelStyle={{ color: highContrast ? '#ffffff' : '#94a3b8', fontSize: '13px', marginBottom: '4px', fontWeight: 'bold' }} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Bar dataKey="Total Documents" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="First Sem" fill="#eab308" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="Second Sem" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2.5 mb-6">
        {allSections.map((section) => (
          <button
            key={section.key}
            onClick={() => { setActiveSectionKey(section.key); setEditingItem(null); }}
            className={`px-4 py-2 rounded-lg font-bold text-sm transition-colors flex items-center gap-1.5 ${activeSectionKey === section.key ? 'bg-yellow-400 text-slate-900 shadow-md shadow-yellow-400/20' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
          >
            {section.isCustom && <FolderKanban size={14} />}
            {section.label}
          </button>
        ))}

        {!isLimitedOfficer && (
          <button onClick={() => setShowNewSection(true)} className="px-4 py-2 rounded-lg font-bold text-sm bg-white/5 text-yellow-400 hover:bg-white/10 flex items-center gap-1.5 border border-dashed border-yellow-400/30">
            <Plus size={14} /> New Section
          </button>
        )}
      </div>

      {/* Dedicated multi-image uploader for the Hero Photos collection */}
      {activeSectionKey === 'heroPhotos' && !isLimitedOfficer && (
        <HeroPhotosBatchUploader highContrast={highContrast} />
      )}

      {/* Dedicated multi-image uploader for Sports Photos */}
      {activeSectionKey === 'sportsPhotos' && !isLimitedOfficer && (
        <SportsPhotosBatchUploader highContrast={highContrast} />
      )}

      {/* News Flash Bulletin & Marquee Editor (Visible on Site Content Tab) */}
      {(activeSectionKey === 'newsFlash' || activeSectionKey === 'site_content') && !isLimitedOfficer && hasOldBulletin && (
        <div className="mb-6 p-5 rounded-2xl border border-amber-400/40 bg-amber-400/10">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-1">
            An older bulletin is still on the website{newsFlashStatus === 'Inactive' ? ' (currently hidden)' : ''}
          </p>
          <p className="text-sm font-semibold text-white break-words">
            {newsFlashHeadline.trim() || newsFlashText.trim().split('\n')[0].slice(0, 120) || `${parseGallery(newsFlashImages).length} photo(s)`}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 mb-3">
            It was published before News Flash became a list, so it is not listed below. Move it into the list to edit it like any other post, or delete it.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleMoveOldBulletin}
              disabled={oldBulletinBusy}
              className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-slate-900 text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {oldBulletinBusy ? 'Working...' : 'Move it into the list'}
            </button>
            <button
              onClick={handleDeleteOldBulletin}
              disabled={oldBulletinBusy}
              className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/40 text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              Delete it
            </button>
          </div>
        </div>
      )}

      {activeSectionKey === 'site_content' && (
        <div className="space-y-6 mb-8">
          <p className="text-[11px] text-slate-400">
            News updates are managed in the <strong className="text-yellow-400">News Flash</strong> tab. The older single bulletin below only appears on the website when there are no posts there.
          </p>
          {/* News Flash Bulletin Editor */}
          <div className={`p-5 rounded-2xl border ${highContrast ? 'bg-black border-white' : 'bg-slate-900/90 border-yellow-400/30 shadow-xl'}`}>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-yellow-400 flex items-center gap-1.5">
                <Megaphone size={14} /> Live News Flash Bulletin Editor
              </h4>
              {newsFlashSuccess && <span className="text-[11px] text-green-400 font-bold">Published Live!</span>}
            </div>
            <p className="text-xs text-slate-400 mb-4">Post, edit, or toggle official bulletin updates displayed on the main page.</p>

            <form onSubmit={handleSaveNewsFlash} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  News Headline
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={newsFlashHeadline}
                  onChange={(e) => setNewsFlashHeadline(e.target.value)}
                  placeholder="e.g. Science Week 2026 Registration Is Now Open"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Photos (optional - you can select several at once)
                </label>
                <GalleryUploadZone value={newsFlashImages} onChange={setNewsFlashImages} highContrast={highContrast} />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Details (optional)
                </label>
                <textarea
                  rows={4}
                  value={newsFlashText}
                  onChange={(e) => setNewsFlashText(e.target.value)}
                  placeholder="Type the full news story or announcement..."
                  className="w-full bg-slate-950 border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-yellow-400"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Display Status
                  </label>
                  <select
                    value={newsFlashStatus}
                    onChange={(e) => setNewsFlashStatus(e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-400"
                  >
                    <option value="Active">Active (Display Live)</option>
                    <option value="Inactive">Inactive (Hide Bulletin)</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingNewsFlash}
                className="bg-yellow-400 hover:bg-yellow-300 text-slate-900 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-50 shrink-0"
              >
                {savingNewsFlash ? 'Publishing...' : 'Publish News Flash'}
              </button>
            </form>
          </div>

          {/* Marquee Ticker Quick Editor */}
          {!isLimitedOfficer && (
          <div className={`p-5 rounded-2xl border ${highContrast ? 'bg-black border-white' : 'bg-yellow-400/5 border-yellow-400/20'}`}>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-yellow-400 flex items-center gap-1.5">
                <Sparkles size={14} /> Live Marquee Announcement Ticker
              </h4>
              {marqueeSuccess && <span className="text-[11px] text-green-400 font-bold">Updated Live!</span>}
            </div>
            <p className="text-xs text-slate-400 mb-3">Update the moving broadcast message displayed across the bottom of the website.</p>
            <form onSubmit={handleSaveMarquee} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={marqueeInput}
                onChange={(e) => setMarqueeInput(e.target.value)}
                placeholder="Type your scrolling announcement text..."
                className="flex-1 bg-slate-900/80 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={isSavingMarquee}
                className="bg-yellow-400 hover:bg-yellow-300 text-slate-900 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all disabled:opacity-50 shrink-0"
              >
                {isSavingMarquee ? 'Saving...' : 'Save Ticker'}
              </button>
            </form>
          </div>
          )}
        </div>
      )}

      {activeSection?.isCustom && !isLimitedOfficer && (
        <div className="mb-6">
          <button onClick={() => handleDeleteSection(activeSection)} className="text-[11px] text-red-400 hover:text-red-300 font-bold flex items-center gap-1">
            <Trash2 size={12} /> Remove "{activeSection.label}" tab
          </button>
        </div>
      )}

      {/* Edit / Add Form */}
      {activeSectionKey !== 'site_content' && (editingItem ? (
        <form onSubmit={handleSaveEdit} className="space-y-4 bg-slate-800/30 p-6 rounded-xl border border-white/10">
          <div className="flex justify-between items-center border-b border-white/10 pb-3 mb-2">
            <h5 className="text-white font-bold">{editingItem.id ? `Edit ${activeSection.label.replace(/s$/, '')}` : `New ${activeSection.label.replace(/s$/, '')}`}</h5>
            <button type="button" onClick={() => setEditingItem(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
          </div>
          {saveError && (
            <div className="p-3 bg-red-500/20 border border-red-500/40 rounded-xl text-red-300 text-xs font-bold flex items-center justify-between">
              <span>⚠️ {saveError}</span>
              <button type="button" onClick={() => setSaveError(null)} className="text-white hover:text-red-200"><X size={14} /></button>
            </div>
          )}
          {activeSection.fields.map((field) => (
            <div key={field.key}>
              <label className="block text-xs text-slate-400 mb-1">{field.label}{field.required && <span className="text-red-400"> *</span>}</label>
              <AdminFieldInput field={field} value={editingItem[field.key]} onChange={(val) => setEditingItem({ ...editingItem, [field.key]: val })} highContrast={highContrast} />
            </div>
          ))}
          <div className="flex gap-4 pt-4">
            <button type="submit" className="bg-yellow-400 text-slate-900 font-bold px-6 py-2 rounded-lg text-sm flex items-center gap-2"><Save size={16} /> Save</button>
            <button type="button" onClick={() => setEditingItem(null)} className="bg-white/10 text-white font-bold px-6 py-2 rounded-lg text-sm">Cancel</button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" placeholder={`Search ${activeSection.label}...`} value={search} onChange={(e) => setSearch(e.target.value)} className={`w-full rounded-xl py-2.5 pl-9 pr-4 text-xs text-white focus:outline-none transition-colors ${highContrast ? 'bg-black border-2 border-white' : 'bg-slate-900/50 border border-white/10 focus:border-yellow-400/50'}`} />
            </div>
            <div className="flex gap-2 flex-wrap">
              {selectedIds.length > 0 && (
                <button onClick={handleBulkDelete} className="flex items-center gap-1.5 bg-red-500/20 text-red-300 hover:bg-red-500/30 px-3 py-2.5 rounded-xl text-xs font-bold"><Trash2 size={14} /> Delete ({selectedIds.length})</button>
              )}
              {!isLimitedOfficer && (
                <button onClick={handleExportCSV} className="flex items-center gap-1.5 bg-white/10 text-white hover:bg-white/20 px-3 py-2.5 rounded-xl text-xs font-bold">Export CSV</button>
              )}
              <button onClick={handleAddItem} className="flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-slate-900 px-4 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-yellow-400/10 whitespace-nowrap"><Plus size={16} /> Add New</button>
            </div>
          </div>

          {filteredData.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer w-fit">
              <input type="checkbox" checked={selectedIds.length === filteredData.length} onChange={handleSelectAllToggle} className="w-3.5 h-3.5 rounded border-white/10 bg-slate-900 accent-yellow-400" />
              Select all
            </label>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <AnimatePresence>
              {filteredData.map((item) => {
                const cover = item[activeSection.fields.find((f) => f.type === 'image')?.key || ''] || item.logoUrl || item.imageUrl || item.image
                  || (Array.isArray(item.images) ? item.images[0] : (typeof item.images === 'string' ? item.images.split(',')[0]?.trim() : undefined));
                const title = item[activeSection.titleField] || item.name || 'Untitled';
                const subtitleRaw = activeSection.subtitleField ? item[activeSection.subtitleField] : '';
                const subtitle = typeof subtitleRaw === 'string' ? subtitleRaw.slice(0, 60) : '';
                return (
                  <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }} className={`${highContrast ? 'bg-black border-2' : 'dark:bg-slate-800/50 bg-slate-200/50 border'} p-4 rounded-xl flex gap-4 items-start transition-colors ${selectedIds.includes(item.id) ? (highContrast ? 'border-yellow-400' : 'border-yellow-400 bg-yellow-400/5') : (highContrast ? 'border-white/50' : 'border-white/5')}`}>
                    <div className="pt-1">
                      <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => handleSelectToggle(item.id)} className="w-4 h-4 rounded border-white/10 bg-slate-900 accent-yellow-400 cursor-pointer" />
                    </div>
                    {cover ? (
                      <img src={cover} alt={title} className="w-16 h-16 rounded-lg object-contain bg-black/20 p-1 border border-white/10 shrink-0" />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-slate-800 flex items-center justify-center text-slate-500 shrink-0"><ImageIcon size={20} /></div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-white text-sm truncate">{title}</h5>
                      {item.status === 'Hidden' && <span className="inline-block mb-1 px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-bold uppercase tracking-wider">Hidden on site</span>}
                      {subtitle && <p className="text-xs text-yellow-400 font-semibold mb-1 truncate">{subtitle}</p>}
                      {item.bio && <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">{item.bio}</p>}
                      {activeSectionKey === 'sellerApplications' && (
                        <div className="mt-2 space-y-1.5">
                          <p className="text-[11px] text-slate-300 leading-relaxed">{[item.ownerName, item.category, item.productName].filter(Boolean).join(' · ')}</p>
                          <p className="text-[11px] text-slate-400">
                            WhatsApp: <span className="text-slate-200">{item.whatsappNumber}</span> · {item.department} · {item.level}{item.matricNo ? ` · ${item.matricNo}` : ''}
                          </p>
                          {item.description && <p className="text-[11px] text-slate-400 line-clamp-3 leading-relaxed">{item.description}</p>}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              item.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-300' : item.status === 'Rejected' ? 'bg-red-500/20 text-red-300' : 'bg-yellow-400/20 text-yellow-300'
                            }`}>{item.status || 'Pending'}</span>
                            {item.status !== 'Approved' && (
                              <button onClick={() => handleApproveApplication(item)} className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold">Approve and create listing</button>
                            )}
                            {(item.status === 'Pending' || !item.status) && (
                              <button onClick={() => handleRejectApplication(item)} className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 text-[11px] font-bold">Reject</button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => handleEdit(item)} className="text-blue-400 hover:text-blue-300 p-2 bg-blue-400/10 rounded-lg transition-colors"><Edit size={16} /></button>
                      <button onClick={() => handleDelete(item.id)} className="text-red-400 hover:text-red-300 p-2 bg-red-400/10 rounded-lg transition-colors"><Trash2 size={16} /></button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {filteredData.length === 0 && <p className="text-slate-500 text-sm col-span-2 text-center py-8">No items yet. Click "Add New" to create one.</p>}
          </div>
        </div>
      ))}

      {showNewSection && !isLimitedOfficer && <NewSectionModal onClose={() => setShowNewSection(false)} onCreate={handleCreateSection} highContrast={highContrast} />}
    </div>
  );
};
