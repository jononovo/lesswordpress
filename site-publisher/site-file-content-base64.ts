/**
 * A site file's bytes in base64: Cloudflare's asset upload takes each file
 * that way, and the builder's preview puts files in data: URLs with it.
 * Node, which the CLI runs on from 22.12, has no `Uint8Array.prototype.toBase64`
 * yet, so the bytes go through `btoa`, a slice at a time, since a call
 * takes only so many arguments.
 */
export function encodeSiteFileContentAsBase64(fileContent: Uint8Array): string {
  let binaryText = "";
  for (let sliceStart = 0; sliceStart < fileContent.length; sliceStart += 0x8000) {
    binaryText += String.fromCharCode(...fileContent.subarray(sliceStart, sliceStart + 0x8000));
  }
  return btoa(binaryText);
}
