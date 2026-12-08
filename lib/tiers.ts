/**
 * Explanation tiers and plain-language copy.
 *
 * The same evidence has to be readable by three different people in the same
 * workflow: a citizen checking their own document, a branch officer making a
 * decision, and an auditor or forensic examiner reviewing the case. Rather than
 * build three products, every check carries its own translations and the UI
 * chooses a tier.
 *
 * Translation rule used throughout: Hindi/Hinglish strings are short, everyday
 * phrases. They are labels, not legal text, and the English sentence next to
 * them is always the authoritative wording.
 */

export type Tier = 'simple' | 'officer' | 'expert'

export const TIER_LABELS: Record<Tier, { name: string; blurb: string }> = {
  simple: {
    name: 'Simple',
    blurb: 'Plain words, no jargon. The next step is spelled out.',
  },
  officer: {
    name: 'Officer',
    blurb: 'Every check, what it found, and what to do about it.',
  },
  expert: {
    name: 'Expert',
    blurb: 'Raw measurements, weights and the exact technique detected.',
  },
}

/** Short bilingual copy for the citizen view. Hindi is a label, not legalese. */
export const BILINGUAL = {
  checkDocument: 'Check a document',
  checkDocumentHi: 'डॉक्यूमेंट जाँचें',
  whatHappened: 'What we found',
  whatHappenedHi: 'हमें क्या मिला',
  whatToDo: 'What you should do',
  whatToDoHi: 'आपको क्या करना है',
  whatWeCannot: 'What this check cannot tell you',
  whatWeCannotHi: 'यह जाँच क्या नहीं बता सकती',
  uploadHint: 'Take a clear photo in good light, with all four corners visible.',
  uploadHintHi: 'अच्छी रोशनी में पूरा दस्तावेज़, चारों कोने दिखाते हुए फोटो लें।',
  noAccount: 'No account needed to check one document',
  noAccountHi: 'एक दस्तावेज़ जाँचने के लिए खाता ज़रूरी नहीं',
  privacyNote:
    'Your file is processed in memory and discarded with the response. Only a hash is kept so the same file is not counted twice.',
  privacyNoteHi: 'आपकी फ़ाइल सिर्फ़ जाँच के लिए खुलती है और तुरंत मिट जाती है। सिर्फ़ एक कोड (hash) याद रखा जाता है।',
} as const

/** Document names as a citizen would say them. */
export const CITIZEN_DOCUMENTS: Array<{ id: string; label: string; hindi: string }> = [
  { id: 'aadhaar', label: 'Aadhaar card', hindi: 'आधार कार्ड' },
  { id: 'pan-card', label: 'PAN card', hindi: 'पैन कार्ड' },
  { id: 'driving-license', label: 'Driving licence', hindi: 'ड्राइविंग लाइसेंस' },
  { id: 'voter-id', label: 'Voter ID', hindi: 'वोटर आईडी' },
  { id: 'passport', label: 'Passport', hindi: 'पासपोर्ट' },
  { id: 'other', label: 'Some other document', hindi: 'कोई दूसरा दस्तावेज़' },
]

/**
 * Which checks a tier shows. `simple` shows only the checks that change the
 * decision and the words that explain them; `expert` shows everything including
 * informational measurements.
 */
export function visibleChecks<T extends { outcome: 'pass' | 'fail' | 'info'; severity: string }>(checks: T[], tier: Tier): T[] {
  if (tier === 'expert') return checks
  if (tier === 'officer') return checks.filter((check) => check.outcome !== 'info')
  return checks.filter((check) => check.outcome === 'fail' || check.severity === 'high')
}

/** Plain-language restatement of a forensic check id, for the simple tier. */
export const SIMPLE_CHECK_COPY: Record<string, { label: string; hindi: string }> = {
  'jpeg-segments': { label: 'The photo file looks complete', hindi: 'फ़ोटो फ़ाइल पूरी लग रही है' },
  'jpeg-quantisation': { label: 'The photo was not re-saved by a computer', hindi: 'फ़ोटो कंप्यूटर से दोबारा सेव नहीं हुई' },
  'jpeg-adobe': { label: 'No editing software mark in the file', hindi: 'फ़ाइल में एडिटिंग सॉफ़्टवेयर का निशान नहीं' },
  'png-editor': { label: 'Made by a camera, not an editor', hindi: 'कैमरा से बना, एडिटर से नहीं' },
  'png-trailing': { label: 'Nothing hidden after the image', hindi: 'तस्वीर के बाद कुछ छिपा नहीं है' },
  'webp-xmp': { label: 'No editing history attached', hindi: 'कोई एडिटिंग इतिहास नहीं जुड़ा' },
  'pdf-revisions': { label: 'The PDF was not modified after issue', hindi: 'PDF जारी होने के बाद बदला नहीं गया' },
  'pdf-producer': { label: 'The PDF came from a document system', hindi: 'PDF सरकारी सिस्टम से बना है' },
  'pdf-active': { label: 'The PDF has no hidden programs', hindi: 'PDF में कोई छिपा प्रोग्राम नहीं' },
  'exif-editor': { label: 'The file does not name photo-editing software', hindi: 'फ़ाइल में फ़ोटो एडिटिंग सॉफ़्टवेयर का नाम नहीं' },
  'exif-software': { label: 'The camera information is present', hindi: 'कैमरे की जानकारी मौजूद है' },
  'exif-date': { label: 'The photo date matches the document', hindi: 'फ़ोटो की तारीख़ दस्तावेज़ से मेल खाती है' },
  'screen-ratio': { label: 'This is a real photo, not a screenshot', hindi: 'यह असली फ़ोटो है, स्क्रीनशॉट नहीं' },
  'compression-flatness': { label: 'The photo has real texture, not a template', hindi: 'फ़ोटो असली है, टेम्पलेट नहीं' },
  'polyglot-html': { label: 'The file does not contain a hidden program', hindi: 'फ़ाइल में छिपा प्रोग्राम नहीं' },
  'polyglot-pdf': { label: 'The file is exactly the type it claims', hindi: 'फ़ाइल वही है जो वह बताती है' },
  'polyglot-zip': { label: 'No other file is hidden inside', hindi: 'अंदर कोई दूसरी फ़ाइल नहीं छिपी' },
  'duplicate-exact': { label: 'This exact file has not come before', hindi: 'यही फ़ाइल पहले नहीं आई' },
  'duplicate-near': { label: 'A copy of this file has not come before', hindi: 'इसकी नकल पहले नहीं आई' },
  'aadhaar-prefix': { label: 'The Aadhaar number can exist', hindi: 'आधार नंबर सही बनावट का है' },
  'pan-holder-type': { label: 'The PAN holder type matches', hindi: 'पैन कार्ड का प्रकार मेल खाता है' },
  'mrz-crosscheck': { label: 'The machine-readable line adds up', hindi: 'मशीन-रीड लाइन सही है' },
  'filename-sample': { label: 'This is not marked as a sample file', hindi: 'यह नमूना फ़ाइल नहीं है' },
  'text-tamper': { label: 'No editing words were found on the page', hindi: 'पेज पर एडिटिंग के शब्द नहीं' },
}

/** A plain-language "what to do" instruction per detected technique. */
export const TECHNIQUE_INSTRUCTIONS: Record<string, string> = {
  'Re-encoding / recompression':
    'Ask for the original file, not a forwarded copy. Messaging apps re-compress photos and destroy the evidence.',
  'Splicing or layered edits':
    'Ask to see the physical document. Something was added or changed after the file was created.',
  'Screen capture instead of original':
    'A screenshot cannot be verified. Ask for a photo of the physical document, or a live capture in the app.',
  'Editor signature in metadata':
    'The file names the software that last saved it. If a photo editor was used, ask why.',
  'Document geometry': 'The file shape suggests a screen capture rather than a photo. Ask for a fresh photo.',
  'Reused or near-identical file':
    'This file, or a copy of it, was screened before. Ask the applicant why the same file is being submitted again.',
  'Internally inconsistent data': 'The document contradicts itself. A supervisor or the issuing office must confirm it.',
}

/** Language for the three layman outcomes, shared by every screen. */
export const OUTCOME_COPY = {
  'looks-untampered': {
    title: 'No tampering found in this file',
    hindi: 'इस फ़ाइल में छेड़छाड़ नहीं मिली',
    tone: 'ok' as const,
  },
  'needs-check': {
    title: 'A human should check this before it is used',
    hindi: 'इस्तेमाल से पहले किसी व्यक्ति को जाँच करनी चाहिए',
    tone: 'warn' as const,
  },
  'do-not-accept': {
    title: 'Do not accept this document until it is explained',
    hindi: 'सफ़ाई मिलने तक यह दस्तावेज़ स्वीकार न करें',
    tone: 'danger' as const,
  },
}

/** One-line summary of a report for a table row or a notification. */
export function oneLineSummary(report: { band: string; techniques: string[] } | undefined): string {
  if (!report) return 'Forensics not run'
  if (report.band === 'clean') return 'No forgery signal'
  if (report.band === 'review') return report.techniques[0] ?? 'Needs a human check'
  return `${report.techniques.length || 1} forgery signal(s)`
}
