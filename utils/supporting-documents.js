// Files for the supporting documents upload, built in memory so any name, type
// and size can be used without keeping binary files in the repo.

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

const onePixelJpeg = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
)

function pdfOfSize(bytes) {
  const header = '%PDF-1.4\n'
  const trailer = '\n%%EOF\n'
  const padding = Math.max(0, bytes - header.length - trailer.length)
  return Buffer.concat([
    Buffer.from(header),
    Buffer.alloc(padding, ' '),
    Buffer.from(trailer)
  ])
}

const minimalPdf = pdfOfSize(300)

const mimeTypes = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  gif: 'image/gif'
}

function extensionOf(name) {
  return name.split('.').pop().toLowerCase()
}

const plainText = Buffer.from('Plain text that is not a supporting document\n')

function contentFor(extension) {
  switch (extension) {
    case 'png':
      return onePixelPng
    case 'jpg':
    case 'jpeg':
      return onePixelJpeg
    case 'txt':
      return plainText
    case 'gif':
      return Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1')
    // A DOCX is a ZIP file, which starts with these bytes
    case 'docx':
      return Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), plainText])
    default:
      return minimalPdf
  }
}

/**
 * A small valid file whose type follows the name's extension (PDF if unknown).
 */
export function documentFile(name) {
  const extension = extensionOf(name)
  return {
    name,
    mimeType: mimeTypes[extension] ?? 'application/pdf',
    buffer: contentFor(extension)
  }
}

/**
 * A PDF of exactly the given number of bytes.
 */
function pdfFileOfSize(name, bytes) {
  return { name, mimeType: 'application/pdf', buffer: pdfOfSize(bytes) }
}

function emptyFile(name) {
  return {
    name,
    mimeType: mimeTypes[extensionOf(name)] ?? 'application/pdf',
    buffer: Buffer.alloc(0)
  }
}

/**
 * Valid files named "<prefix>-01.<ext>" onwards, cycling through the extensions (PDF, JPEG and PNG by default).
 */
export function documentFiles(
  count,
  prefix,
  extensions = ['pdf', 'jpg', 'png']
) {
  return Array.from({ length: count }, (_, index) =>
    documentFile(
      `${prefix}-${String(index + 1).padStart(2, '0')}.${extensions[index % extensions.length]}`
    )
  )
}

// The agreed maximum file size is 10MB, which the uploader treats as 10,000,000 bytes
const maxFileSizeBytes = 10_000_000

const fileKinds = {
  valid: documentFile,
  empty: emptyFile,
  'wrong type': documentFile,
  'text renamed as PDF': (name) => ({
    name,
    mimeType: 'application/pdf',
    buffer: plainText
  }),
  'just under 10MB': (name) => pdfFileOfSize(name, maxFileSizeBytes - 1000),
  'exactly 10MB': (name) => pdfFileOfSize(name, maxFileSizeBytes),
  'exactly 10MiB': (name) => pdfFileOfSize(name, 10 * 1024 * 1024),
  'just over 10MB': (name) => pdfFileOfSize(name, maxFileSizeBytes + 1),
  'much larger than 10MB': (name) => pdfFileOfSize(name, maxFileSizeBytes * 3),
  // Over the uploader's own 100MB default whether that means 100,000,000 or 104,857,600 bytes
  'over 100MB': (name) => pdfFileOfSize(name, 105_000_000)
}

/**
 * A file described by a kind used in feature tables, such as "empty" or "just over 10MB".
 * "wrong type" relies on the name, for example "notes.txt".
 */
export function fileOfKind(name, kind = 'valid') {
  const make = fileKinds[kind]
  if (!make) {
    throw new Error(
      `No test file kind is called "${kind}". Use one of: ${Object.keys(fileKinds).join(', ')}`
    )
  }
  return make(name)
}

// The wrong-type message is "The selected file must be a" followed by the configured types (FISB-79)
const failureReasons = {
  empty: 'The selected file is empty',
  'just over 10MB': 'The selected file must be smaller than 10MB',
  'wrong type': 'The selected file must be a PDF, JPEG or PNG'
}

/**
 * 20 files in one selection: 10 valid (PDF, JPEG and PNG) and 10 invalid
 * (4 empty, 3 just over 10MB, 3 wrong type), alternating, each with the
 * status and reason expected for it.
 */
export function mixedSelection(prefix) {
  const valid = [
    'pdf',
    'jpg',
    'png',
    'pdf',
    'jpg',
    'png',
    'pdf',
    'jpg',
    'png',
    'pdf'
  ]
  const invalid = [
    ['empty', 'pdf'],
    ['just over 10MB', 'pdf'],
    ['wrong type', 'txt'],
    ['empty', 'png'],
    ['just over 10MB', 'pdf'],
    ['wrong type', 'txt'],
    ['empty', 'jpg'],
    ['just over 10MB', 'pdf'],
    ['wrong type', 'txt'],
    ['empty', 'pdf']
  ]
  const number = (index) => String(index + 1).padStart(2, '0')
  return valid.flatMap((extension, index) => {
    const [kind, invalidExtension] = invalid[index]
    const name = `${prefix}-valid-${number(index)}.${extension}`
    const invalidName = `${prefix}-invalid-${number(index)}.${invalidExtension}`
    return [
      { file: fileOfKind(name), status: 'Uploaded', reason: '' },
      {
        file: fileOfKind(invalidName, kind),
        status: 'Failed',
        reason: failureReasons[kind]
      }
    ]
  })
}

const ukDateTime = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/London'
})

/**
 * The date and time as DD/MM/YYYY HH:mm in UK time.
 */
function ukUploadDate(date) {
  const part = Object.fromEntries(
    ukDateTime.formatToParts(date).map(({ type, value }) => [type, value])
  )
  return `${part.day}/${part.month}/${part.year} ${part.hour}:${part.minute}`
}

/**
 * Every DD/MM/YYYY HH:mm value from the start to the end, so a time captured
 * around a selection can be checked even if the minute changes during it.
 */
export function ukUploadDatesBetween(start, end) {
  const minute = 60 * 1000
  const dates = new Set()
  for (
    let time = Math.floor(start.getTime() / minute) * minute;
    time <= end.getTime();
    time += minute
  ) {
    dates.add(ukUploadDate(new Date(time)))
  }
  return [...dates]
}
