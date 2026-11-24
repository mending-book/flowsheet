---
status: accepted
---

# URL format version 1 compresses with raw DEFLATE

URL format version 1 takes the compact JSON form of a Bundle (each Item ID listed once and referred to by index), compresses it with raw DEFLATE (RFC 1951, `deflate-raw` in the browser's `CompressionStream`), and writes the result as base64url. A released format never changes (ADR-0004), so every version-1 URL depends on this algorithm forever. Every major browser decompresses raw DEFLATE natively, so the app needs no compression library. Because raw DEFLATE is a public standard, the code that produces it can be replaced without breaking old URLs. It is the same compression as gzip, minus gzip's 18-byte header and trailer, which saves 24 URL characters.

## Considered Options

- **gzip.** The same compression, plus a header and trailer that carry nothing the URL needs.
- **Brotli or zstd.** Usually smaller, but we can't rely on every browser decompressing them natively. The app would then have to ship a decompression library for as long as version-1 URLs exist.
- **lz-string.** Common for putting data in URLs, but it isn't a standard format, so the app would be tied to that one library forever, and it typically compresses less well than DEFLATE.
