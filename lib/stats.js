// The four boxes shown on the home page banner. Admin can change them in /admin.
// These are only the starting values (used until you save your own).
export const DEFAULT_STATS = [
  { value: '19', label: 'जिल्ला कार्यक्षेत्र' },
  { value: '34000', label: 'सदस्य संख्या' },
  { value: '13000', label: 'ऋणी सदस्य संख्या' },
  { value: '170', label: 'कर्मचारी संख्या' },
];

export const MAX_STATS = 6;

// Checks what the admin typed -> { error } or { data }
export function cleanStats(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_STATS) {
    return { error: `१ देखि ${MAX_STATS} वटा बक्स मात्र राख्न मिल्छ।` };
  }
  const out = [];
  for (const it of items) {
    const value = String(it?.value ?? '').trim();
    const label = String(it?.label ?? '').trim();
    if (!value || !label) return { error: 'हरेक बक्समा संख्या र नाम दुवै लेख्नुहोस्।' };
    if (value.length > 20 || label.length > 60) {
      return { error: 'संख्या २० अक्षर र नाम ६० अक्षरभन्दा लामो हुनुहुँदैन।' };
    }
    out.push({ value, label });
  }
  return { data: out };
}
