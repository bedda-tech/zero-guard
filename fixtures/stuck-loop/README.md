# stuck-loop: one byte that V8 accepts and zero rejects

`luhn-stuck.hex` is `hex/luhn.hex` with one byte changed on line 27: the loop increment `41 01` (i + 1) became `41 00` (i + 0). The author comment still says `i = i + 1`, as it would after a real typo. The module is valid WebAssembly and V8 runs it, and on a valid card number it never returns.

`scripts/stuck-loop-receipt.sh` rebuilds the fixture and writes `receipts/stuck-loop.json`: V8 `WebAssembly.validate`, the run under a worker watchdog (`scripts/stuck-run.mjs`), `zero verify-wasm-leaf` (rejects with `unbounded-loop`), and `zero-equiv` (finds the hang on a 2-byte input and shows the loop it is stuck in).

Tried and not used: the same `i + 0` edit on the email leaf does not hang. The index stays at 0, the run-length counter `n` keeps growing and trips its 64 bound, so the leaf returns 0 after 65 passes. The verifier still rejects it (`unbounded-loop`), but there is no hang to show.
