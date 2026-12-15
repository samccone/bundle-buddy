// @vitest-environment node
import { inflateSync } from "node:zlib";
import { compressJson, decompressJson } from "./compression";

const SAMPLE = {
  hello: "world",
  unicode: "🚀 café 日本語",
  nested: { n: 42, arr: [1, 2, 3] },
};

// Captured from pako@1.0.11 `new pako.Deflate({ level: 3 })` on JSON.stringify(SAMPLE).
const PAKO_DEFLATED_BASE64 =
  "eF6rVspIzcnJV7JSKs8vyklR0lEqzctMzk9JBYp8mD+rQSE5Me3wSoVn05c+m7Pmxap5QAV5qcUlqSlKVtVKeUpWJkY6SolFRUpW0YY6RjrGsbW1ADDYHtc=";

it("round-trips JSON with Unicode and emits standard zlib deflate bytes", async () => {
  const blob = await compressJson(SAMPLE);
  expect(blob.type).toBe("application/json");

  const bytes = new Uint8Array(await blob.arrayBuffer());
  expect(JSON.parse(inflateSync(bytes).toString("utf8"))).toEqual(SAMPLE);
  expect(await decompressJson(blob)).toEqual(SAMPLE);
});

it("decompresses existing pako.Deflate({ level: 3 }) exports", async () => {
  const bytes = Buffer.from(PAKO_DEFLATED_BASE64, "base64");
  const blob = new Blob([bytes], { type: "application/json" });
  expect(await decompressJson(blob)).toEqual(SAMPLE);
});

it("rejects corrupted deflate data", async () => {
  const bad = new Blob([new Uint8Array([0, 1, 2, 3])]);
  await expect(decompressJson(bad)).rejects.toThrow();
});
