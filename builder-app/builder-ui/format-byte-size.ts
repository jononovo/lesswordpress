/** A file's size as hosted shows it: `512 B`, `12.3 KB`, `4.5 MB`. */
export function formatByteSize(byteCount: number): string {
  if (byteCount < 1024) return `${byteCount} B`;
  if (byteCount < 1024 * 1024) return `${(byteCount / 1024).toFixed(1)} KB`;
  return `${(byteCount / 1024 / 1024).toFixed(1)} MB`;
}
