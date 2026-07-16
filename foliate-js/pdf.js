// PDF support stub - requires pdfjs-dist vendor files (vendor/pdfjs/)
// Install pdfjs-dist and copy vendor files to enable PDF reading
// For now, this provides a graceful error when trying to open PDFs

console.warn('Folio: PDF support not available. To enable, add vendor/pdfjs/ files from pdfjs-dist.')

const pdfjsPath = path => new URL(`./vendor/pdfjs/${path}`, import.meta.url).toString()

// No-op export for compatibility
export {}
