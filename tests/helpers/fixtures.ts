import { createHash } from 'node:crypto'

/**
 * Synthetic documents for tests and demos. Every byte is generated here, so the
 * repository never contains a real identity document.
 */

const JFIF = Buffer.from([
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
])

export function jpeg(
  options: { editor?: string | null; width?: number; height?: number; bodyBytes?: number; seed?: string } = {},
) {
  const { editor = null, width = 1200, height = 800, bodyBytes = 60_000, seed = 'fixture' } = options
  const exif = editor
    ? Buffer.concat([
        Buffer.from('Exif\0\0', 'latin1'),
        Buffer.from('II*\0', 'latin1'),
        Buffer.from([8, 0, 0, 0, 0, 0]),
        Buffer.from(`Software\0${editor}`, 'latin1'),
      ])
    : Buffer.alloc(0)
  const app1 = exif.length
    ? Buffer.concat([Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 0xff]), exif])
    : Buffer.alloc(0)
  const dqt = Buffer.concat([Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]), Buffer.alloc(64, 16)])
  const sof = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, 0x03, 0x01,
    0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ])
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x02])
  const body = Buffer.alloc(bodyBytes, 0x2a)
  body.write(seed, 0, 'latin1')
  return Buffer.concat([Buffer.from([0xff, 0xd8]), JFIF, app1, dqt, sof, sos, body])
}

export function pdf(
  options: { revisions?: number; producer?: string; creator?: string; script?: boolean; seed?: string } = {},
) {
  const {
    revisions = 1,
    producer = 'Government Certificate Printing System 4.2',
    creator = 'dc:creator',
    script = false,
    seed = 'fixture',
  } = options
  const head = [
    '%PDF-1.7',
    `%${seed}`,
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj',
    `/Producer (${producer})`,
    `/Creator (${creator})`,
    script ? '/JavaScript (this.exportDataObject({cName:"a",nLaunch:2}))' : '',
    '',
  ].join('\n')
  return Buffer.from(head + '%%EOF\n'.repeat(revisions), 'latin1')
}

export function png(options: { editor?: string | null; trailing?: number } = {}) {
  const { editor = null, trailing = 0 } = options
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdrData = Buffer.alloc(13)
  ihdrData.writeUInt32BE(1000, 0)
  ihdrData.writeUInt32BE(640, 4)
  ihdrData[8] = 8
  ihdrData[9] = 6
  const ihdr = chunk('IHDR', ihdrData)
  const text = editor ? chunk('tEXt', Buffer.from(`Software\0${editor}`, 'latin1')) : Buffer.alloc(0)
  const idat = chunk('IDAT', Buffer.alloc(4096, 0x11))
  return Buffer.concat([
    signature,
    ihdr,
    text,
    idat,
    chunk('IEND', Buffer.alloc(0)),
    Buffer.alloc(trailing, 0x00),
  ])
}

function chunk(type: string, data: Buffer) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body) >>> 0, 0)
  return Buffer.concat([length, body, crc])
}

let table: number[] | null = null
function crc32(buffer: Buffer) {
  if (!table) {
    table = []
    for (let i = 0; i < 256; i += 1) {
      let c = i
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[i] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of buffer) crc = (table[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function digest(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}
