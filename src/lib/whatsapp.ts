// WhatsApp links need the number in full international form without a plus sign.
// 08012345678, +234 801 234 5678 and 2348012345678 all become 2348012345678.
export const toWhatsAppNumber = (raw: unknown): string => {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('234')) return '234' + digits.slice(3).replace(/^0/, '');
  if (digits.startsWith('0')) return '234' + digits.slice(1);
  if (digits.length === 10) return '234' + digits;
  return digits; // already an international number from somewhere else
};
