# Offline payslip OCR

All recognition assets are packaged with Směny. No cloud endpoint is used.

- Tesseract.js 7.0.0: https://github.com/naptha/tesseract.js (Apache-2.0). Browser bundle `tesseract.min.js`, dedicated Worker `worker.min.js`; LICENSE in `TESSERACT-LICENSE.txt`. Bundled dependency notices in the adjacent `*.LICENSE.txt` files.
- Tesseract.js-core 7.0.0: https://github.com/naptha/tesseract.js-core (Apache-2.0). `tesseract-core-lstm.wasm.js` contains the portable non-SIMD LSTM WebAssembly binary. LICENSE in `CORE-LICENSE.txt`.
- Czech LSTM recognition data `ces.traineddata`: https://github.com/tesseract-ocr/tessdata_fast (Apache-2.0), retrieved 2026-11-01 from `main/ces.traineddata`. LICENSE in `TRAINEDDATA-LICENSE.txt`.

The source archive includes these exact assets. Runtime language downloads, CDN fallback and recognition data caching are disabled by the application.

Asset checksums (SHA-256):

- `ces.traineddata`: `934bcaf97ef3348413263331131c9fa7f55f30db333c711929c124fb635f7e1b`
- `tesseract-core-lstm.wasm.js`: `eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680`
