#!/usr/bin/env node
/**
 * Generates the demo fixture files used by docs/DEMO-SCRIPT.md and the edge-case
 * suite. Everything is synthesised here so no real document ever enters the repo.
 *
 *   node scripts/fixtures.mjs
 *
 * Output: scripts/fixtures/*.jpg|pdf  (git-ignored; regenerate at will)
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), 'fixtures')
mkdirSync(out, { recursive: true })

/** A JPEG with a valid header chain, optionally carrying an EXIF Software tag. */
function jpeg({ editor = null, size = 60_000, ratio = null } = {}) {
  const exif = editor
    ? Buffer.concat([
        Buffer.from('Exif\0\0', 'latin1'),
        Buffer.from('II*\0', 'latin1'),
        Buffer.from([8, 0, 0, 0, 0, 0]),
        Buffer.from(`Software\0${editor}`, 'latin1'),
      ])
    : Buffer.alloc(0)
  const app1 = exif.length
    ? Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([(exif.length + 2) >> 8, (exif.length + 2) & 0xff]), exif])
    : Buffer.alloc(0)
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00])
  const dqt = Buffer.concat([Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]), Buffer.alloc(64, 16)])
  // 1200 × 800 keeps a document-like ratio and a photographic byte budget.
  const sof = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x04, 0xb0, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ])
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x02])
  const bodySize = ratio ? Math.round(1200 * 800 * ratio) : size
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, app1, dqt, sof, sos, Buffer.alloc(bodySize, 0x2a)])
}

function pdf({ revisions = 1, producer = 'Government Certificate Printing System 4.2', script = false }) {
  const head = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    `2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj`,
    `/Producer (${producer})`,
    script ? '/JavaScript (app.alert("verify"))' : '',
    '',
  ].join('\n')
  return Buffer.from(head + '%%EOF\n'.repeat(revisions), 'latin1')
}

const files = {
  'clean-photo.jpg': jpeg({ size: 64_000 }),
  'forged-exif.jpg': jpeg({ editor: 'Adobe Photoshop 25.0 (Windows)' }),
  'template-flat.jpg': jpeg({ ratio: 0.012 }),
  'edited-certificate.pdf': pdf({ revisions: 3, producer: 'Adobe Photoshop 25.0', script: true }),
  'clean-certificate.pdf': pdf({ revisions: 1 }),
}

for (const [name, buffer] of Object.entries(files)) {
  writeFileSync(join(out, name), buffer)
  console.log(`${name.padEnd(26)} ${buffer.length} bytes`)
}

console.log(`\nWritten to ${out}`)
console.log('These are synthetic. Never commit a real identity document.')
