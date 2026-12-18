// Loads one verified zero-guard module and calls it on a byte string.
// Every module exports `memory` (1 page, max 1) and `leaf_main(ptr, len) -> i32`.
// Bytes 0..4095 of memory hold the module's data segment (lookup tables, if any); input goes at INPUT_BASE.
export const INPUT_BASE = 4096;
export const MAX_INPUT = 4096; // the verifier proves behaviour for len <= 4096

const encoder = new TextEncoder();

export function load(source) {
  const module = source instanceof WebAssembly.Module ? source : new WebAssembly.Module(source);
  const { memory, leaf_main } = new WebAssembly.Instance(module, {}).exports;
  const heap = new Uint8Array(memory.buffer);
  return {
    /** Runs on raw bytes. Returns the module's i32 result, or -1 when the input is longer than 4096 bytes. */
    bytes(input) {
      if (input.length > MAX_INPUT) return -1;
      heap.set(input, INPUT_BASE);
      return leaf_main(INPUT_BASE, input.length);
    },
    /** Runs on the UTF-8 bytes of a string. */
    text(s) {
      if (s.length > MAX_INPUT) return -1; // UTF-8 is never shorter than the UTF-16 length
      return this.bytes(encoder.encode(s));
    },
  };
}
