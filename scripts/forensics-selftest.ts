/**
 * Forensic parser conformance test.
 *
 * Asserts that each parser still detects the editing signatures it was written
 * for. Exits non-zero on failure so CI blocks a refactor that silently disables
 * a forgery check.
 */
import { forensicsSelfTest, laymanSummary, runForensics } from '../lib/forensics'

const result = forensicsSelfTest()

// A second pass over the layman translator, because its wording is contractual:
// it must never claim a document is genuine.
const report = runForensics({
  documentType: 'passport',
  bytes: Buffer.from('%PDF-1.4\n/Producer (Adobe Photoshop)\n%%EOF\n%%EOF\n%%EOF\n', 'latin1'),
  declaredType: 'application/pdf',
  dimensions: null,
  filename: 'passport.pdf',
  duplicate: { exact: null, near: null, seen: 1 },
  text: 'PASSPORT P<IND',
  printedDates: [],
})
const card = laymanSummary({ report, verdict: 'MANUAL_REVIEW', confidence: 40, documentLabel: 'passport', modelAvailable: false })
const extra: string[] = []
if (/genuine|authentic(?!ity check)/i.test(card.headline)) extra.push('layman headline must not claim authenticity')
if (!card.cannotTell.length) extra.push('layman card must state its limits')
if (report.band !== 'strong') extra.push('three-revision PDF should be a strong signal')

const failed = [...result.failed, ...extra]
console.log(JSON.stringify({ passed: result.passed + (extra.length ? 0 : 3), failed }, null, 2))
if (failed.length) process.exit(1)
