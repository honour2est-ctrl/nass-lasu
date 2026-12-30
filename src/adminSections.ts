// ============================================================================
// ADMIN SECTIONS CONFIG
// ----------------------------------------------------------------------------
// This file is the single source of truth for what shows up in the Admin
// Panel. Each entry in BUILT_IN_SECTIONS describes one manageable part of the
// website: which Firestore collection it reads/writes, what fields it has,
// and how those fields should be edited (plain text, long text, a single
// image, or a multi-photo gallery).
//
// TO ADD A NEW BUILT-IN SECTION TO THE SITE (requires a code change):
//   1. Add a new object to BUILT_IN_SECTIONS below.
//   2. That's it — the Admin Panel automatically gets a new tab, a form,
//      image/gallery upload, bulk actions, CSV export, etc. No other file
//      needs to change.
//
// TO ADD A NEW SECTION WITHOUT TOUCHING CODE:
//   Admins can also do this live from the Admin Panel itself via
//   "+ New Section" — those are stored in the `adminSectionConfigs`
//   Firestore collection and merged in at runtime (see AdminPanel.tsx).
// ============================================================================

export type AdminFieldType =
  | 'text'
  | 'textarea'
  | 'richtext'   // long textarea, used for bios/summaries
  | 'number'
  | 'url'
  | 'select'
  | 'image'      // single image, uploaded via FileUploadZone
  | 'gallery';   // multiple images, stored as a comma-separated string

export interface AdminField {
  key: string;
  label: string;
  type: AdminFieldType;
  options?: string[];      // required for 'select'
  placeholder?: string;
  required?: boolean;
}

export interface AdminSection {
  key: string;              // stable internal id, also used as the tab key
  label: string;             // shown on the tab button
  collection: string;        // Firestore collection name
  fields: AdminField[];
  titleField: string;        // which field is used as the card's heading
  subtitleField?: string;    // which field is used as the card's subheading
  isCustom?: boolean;        // true for sections created live from the UI
}

// ----------------------------------------------------------------------------
// Reusable option lists
// ----------------------------------------------------------------------------
export const DEPARTMENT_OPTIONS = [
  'Department of Biochemistry',
  'Department of Botany',
  'Department of Chemistry',
  'Department of Fisheries and Aquatic Biology',
  'Department of Mathematics',
  'Department of Microbiology',
  'Department of Physics',
  'Department of Science Laboratory Technology',
  'Department of Zoology and Environment Biology',
];

export const LEVEL_OPTIONS = ['100 Level', '200 Level', '300 Level', '400 Level'];
export const SPORT_OPTIONS = ['Football', 'Basketball', 'Track & Field', 'Indoor Games', 'Other'];
const SEMESTER_OPTIONS = ['First Semester', 'Second Semester'];

// A stable content key is used in code (see App.tsx) to look up specific
// blocks by meaning, independent of the human-readable label. Pick the key
// that matches the spot on the site you want this text to control.
export const RECOGNIZED_CONTENT_KEYS = [
  'hero_tagline',
  'hero_subtitle',
  'executive_arm_text',
  'legislative_arm_text',
  'footer_tagline',
  'social_instagram',  // full web address
  'social_tiktok',     // full web address
  'social_youtube',    // full web address
  'secretariat_description_1',
  'secretariat_description_2',
  'secretariat_phone',
  'secretariat_email',
  'secretariat_signatory_name',
  'secretariat_signatory_title',
];

// ----------------------------------------------------------------------------
// Built-in sections — mirrors what the site currently reads from Firestore
// ----------------------------------------------------------------------------
export const BUILT_IN_SECTIONS: AdminSection[] = [
  {
    key: 'executives',
    label: 'Executives',
    collection: 'executives',
    titleField: 'name',
    subtitleField: 'office',
    fields: [
      { key: 'name', label: 'Full Name', type: 'text', required: true },
      { key: 'nickname', label: 'Nickname', type: 'text' },
      { key: 'office', label: 'Office / Position', type: 'text', required: true },
      { key: 'department', label: 'Department', type: 'text' },
      { key: 'summary', label: 'Bio / Summary', type: 'richtext' },
      { key: 'imageUrl', label: 'Photo', type: 'image' },
    ],
  },
  {
    key: 'ssrc',
    label: 'SSRC Members',
    collection: 'ssrcMembers',
    titleField: 'name',
    subtitleField: 'duty',
    fields: [
      { key: 'name', label: 'Full Name', type: 'text', required: true },
      { key: 'duty', label: 'Duty / Role', type: 'text', required: true },
      { key: 'department', label: 'Department', type: 'text' },
      { key: 'imageUrl', label: 'Photo', type: 'image' },
    ],
  },
  {
    key: 'brands',
    label: 'Student Brands',
    collection: 'studentBrands',
    titleField: 'name',
    subtitleField: 'category',
    fields: [
      { key: 'name', label: 'Brand Name', type: 'text', required: true },
      { key: 'owner', label: 'Owner', type: 'text', required: true },
      { key: 'category', label: 'Category (use the same word for the same kind of business, e.g. Food, Fashion, Tech, Services)', type: 'text', required: true },
      { key: 'productName', label: 'Main product or service (shown on the card and in the WhatsApp order message)', type: 'text', placeholder: 'e.g. Jollof rice pack' },
      { key: 'description', label: 'Description', type: 'textarea', required: true },
      { key: 'contact', label: 'Contact Number', type: 'text' },
      { key: 'whatsappNumber', label: 'WhatsApp Number (e.g. 08012345678)', type: 'text', required: true },
      { key: 'price', label: 'Price (e.g. ₦2,500 or From ₦1,500)', type: 'text' },
      { key: 'website', label: 'Website', type: 'url' },
      { key: 'imageUrl', label: 'Brand Image', type: 'image', required: true },
      { key: 'productImageUrl', label: 'Product Image', type: 'image' },
      { key: 'verified', label: 'Verified student seller? (choose Verified only after you have confirmed they are a LASU student)', type: 'select', options: ['Not verified', 'Verified'] },
      { key: 'status', label: 'Visibility on the marketplace (choose Hidden to keep a listing off the site while you finish it)', type: 'select', options: ['Published', 'Hidden'] },
    ],
  },
  {
    key: 'sellerApplications',
    label: 'Seller Applications',
    collection: 'sellerApplications',
    titleField: 'brandName',
    subtitleField: 'status',
    fields: [
      { key: 'status', label: 'Status', type: 'select', options: ['Pending', 'Approved', 'Rejected'] },
      { key: 'brandName', label: 'Brand Name', type: 'text', required: true },
      { key: 'ownerName', label: 'Owner', type: 'text', required: true },
      { key: 'category', label: 'Category', type: 'text' },
      { key: 'productName', label: 'Main product or service', type: 'text' },
      { key: 'price', label: 'Price', type: 'text' },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'whatsappNumber', label: 'WhatsApp Number', type: 'text' },
      { key: 'website', label: 'Website', type: 'text' },
      { key: 'department', label: 'Department', type: 'text' },
      { key: 'level', label: 'Level', type: 'text' },
      { key: 'matricNo', label: 'Matric Number', type: 'text' },
    ],
  },
  {
    key: 'announcements',
    label: 'Announcements',
    collection: 'announcements',
    titleField: 'title',
    subtitleField: 'description',
    fields: [
      { key: 'tag', label: 'Tag', type: 'text' },
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'event1Date', label: 'Event 1 Date', type: 'text' },
      { key: 'event1Text', label: 'Event 1 Label', type: 'text' },
      { key: 'event2Date', label: 'Event 2 Date', type: 'text' },
      { key: 'event2Text', label: 'Event 2 Label', type: 'text' },
    ],
  },
  {
    key: 'events',
    label: 'Events & Galleries',
    collection: 'events',
    titleField: 'title',
    subtitleField: 'category',
    fields: [
      { key: 'title', label: 'Event Title', type: 'text', required: true },
      { key: 'category', label: 'Category', type: 'text', required: true },
      { key: 'image', label: 'Cover Image', type: 'image', required: true },
      { key: 'images', label: 'Photo Gallery', type: 'gallery' },
    ],
  },
  {
    key: 'newsFlash',
    label: 'News Flash',
    collection: 'newsFlash',
    titleField: 'headline',
    subtitleField: 'details',
    fields: [
      { key: 'headline', label: 'News Headline', type: 'text', required: true, placeholder: 'e.g. Science Week 2026 Registration Is Now Open' },
      { key: 'details', label: 'Details (optional)', type: 'textarea' },
      { key: 'images', label: 'Photos (optional - you can select several at once)', type: 'gallery' },
      { key: 'date', label: 'Date shown on the post (optional)', type: 'text', placeholder: 'e.g. 30 Oct 2026' },
      { key: 'status', label: 'Visibility (choose Hidden to take a post down without deleting it)', type: 'select', options: ['Published', 'Hidden'] },
    ],
  },
  {
    key: 'heroPhotos',
    label: 'Hero Photos',
    collection: 'heroPhotos',
    titleField: 'caption',
    fields: [
      { key: 'imageUrl', label: 'Photo (landscape photos work best)', type: 'image', required: true },
      { key: 'caption', label: 'Short description (for you to recognise it, and for screen readers)', type: 'text', placeholder: 'e.g. Faculty of Science Relaxation Center' },
    ],
  },
  {
    key: 'sportsPhotos',
    label: 'Sports Photos',
    collection: 'sportsPhotos',
    titleField: 'caption',
    subtitleField: 'sport',
    fields: [
      { key: 'imageUrl', label: 'Photo', type: 'image', required: true },
      { key: 'caption', label: 'Short caption (optional)', type: 'text', placeholder: 'e.g. Chemistry vs Physics, final whistle' },
      { key: 'sport', label: 'Sport', type: 'select', options: SPORT_OPTIONS },
      { key: 'event', label: 'Event (optional)', type: 'text', placeholder: "e.g. Dean's Cup 2026" },
    ],
  },
  {
    key: 'vaultItems',
    label: 'Academic Vault',
    collection: 'vaultItems',
    titleField: 'title',
    subtitleField: 'department',
    fields: [
      { key: 'title', label: 'Document Title', type: 'text', required: true },
      { key: 'department', label: 'Department', type: 'select', options: DEPARTMENT_OPTIONS },
      { key: 'level', label: 'Level', type: 'select', options: LEVEL_OPTIONS },
      { key: 'semester', label: 'Semester', type: 'select', options: SEMESTER_OPTIONS },
      { key: 'year', label: 'Year', type: 'text' },
      { key: 'link', label: 'Document Link (Google Drive, etc.)', type: 'url' },
    ],
  },
  {
    key: 'knowledgeBase',
    label: 'Knowledge Base',
    collection: 'knowledgeBase',
    titleField: 'title',
    subtitleField: 'content',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'content', label: 'Content', type: 'richtext', required: true },
    ],
  },
  {
    key: 'hallOfFame',
    label: 'Hall of Fame',
    collection: 'hallOfFame',
    titleField: 'name',
    subtitleField: 'position',
    fields: [
      { key: 'name', label: 'Full Name', type: 'text', required: true },
      { key: 'nickname', label: 'Nickname', type: 'text' },
      { key: 'position', label: 'Position / Title', type: 'text', required: true, placeholder: 'e.g. 30th NASS LASU President' },
      { key: 'subtitle', label: 'Subtitle', type: 'text', placeholder: 'e.g. [1st President with First Class Honours]' },
      { key: 'tagline', label: 'Tagline', type: 'text', placeholder: 'e.g. Researcher | Chemist | Education Advocate' },
      { key: 'bio', label: 'Full Biography (for featured card)', type: 'richtext' },
      { key: 'quote', label: 'Short Quote (for honoree card)', type: 'textarea' },
      { key: 'cardType', label: 'Card Style', type: 'select', options: ['Featured', 'Honoree'] },
      { key: 'imageUrl', label: 'Photo', type: 'image' },
    ],
  },
  {
    key: 'corePillars',
    label: 'Core Pillars',
    collection: 'corePillars',
    titleField: 'title',
    subtitleField: 'desc',
    fields: [
      { key: 'icon', label: 'Icon (emoji)', type: 'text', placeholder: '🗳️' },
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'desc', label: 'Description', type: 'textarea', required: true },
    ],
  },
  {
    key: 'emergencyReports',
    label: 'Emergency Reports',
    collection: 'emergency_reports',
    titleField: 'emergencyType',
    subtitleField: 'location',
    fields: [
      { key: 'studentName', label: 'Student Name', type: 'text' },
      { key: 'department', label: 'Department', type: 'text' },
      { key: 'matricNo', label: 'Matric Number', type: 'text' },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'emergencyType', label: 'Emergency Type', type: 'text' },
      { key: 'urgency', label: 'Urgency', type: 'text' },
      { key: 'description', label: 'Details', type: 'textarea' },
      { key: 'status', label: 'Status', type: 'select', options: ['pending', 'in progress', 'resolved'] },
    ],
  },
  {
    key: 'feedback',
    label: 'Visitor Feedback',
    collection: 'feedback',
    titleField: 'subject',
    subtitleField: 'message',
    fields: [
      { key: 'subject', label: 'Subject', type: 'text' },
      { key: 'message', label: 'Message', type: 'textarea' },
    ],
  },
  {
    key: 'siteContent',
    label: 'Page Text & Content',
    collection: 'siteContent',
    titleField: 'label',
    subtitleField: 'value',
    fields: [
      { key: 'contentKey', label: 'Which part of the site', type: 'select', options: RECOGNIZED_CONTENT_KEYS, required: true },
      { key: 'label', label: 'Content Block Name (for your reference)', type: 'text', required: true, placeholder: 'e.g. Hero Tagline' },
      { key: 'value', label: 'Text', type: 'richtext', required: true },
    ],
  },
];
// admins can arrange items by typing a number (lower = shown first). This is
// applied centrally rather than added to each section by hand.
// ----------------------------------------------------------------------------
export const withOrderField = (section: AdminSection): AdminSection => {
  if (section.fields.some((f) => f.key === 'order')) return section;
  return {
    ...section,
    fields: [
      ...section.fields,
      { key: 'order', label: 'Display Order (lower shows first)', type: 'number' },
    ],
  };
};

export const sortByOrder = (a: any, b: any): number => {
  const ao = typeof a?.order === 'number' ? a.order : 0;
  const bo = typeof b?.order === 'number' ? b.order : 0;
  return ao - bo;
};

// ----------------------------------------------------------------------------
// Blank "new item" builder — every field gets a sensible empty default so the
// form always has a stable, predictable shape when creating a new document.
// ----------------------------------------------------------------------------
export const blankItemFor = (section: AdminSection): Record<string, any> => {
  const item: Record<string, any> = {};
  section.fields.forEach((f) => {
    if (f.type === 'number') item[f.key] = 0;
    else if (f.type === 'select') item[f.key] = f.options?.[0] || '';
    else item[f.key] = '';
  });
  return item;
};
