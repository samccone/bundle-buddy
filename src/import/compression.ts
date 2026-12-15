export function compressJson(value: object): Promise<Blob> {
  const stream = new Blob([JSON.stringify(value)], {
    type: "application/json",
  })
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Response(stream, {
    headers: { "content-type": "application/json" },
  }).blob();
}

export function decompressJson(blob: Blob): Promise<unknown> {
  const stream = blob
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  return new Response(stream).json();
}
