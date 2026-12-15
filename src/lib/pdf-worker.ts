import * as pdfjsLib from "pdfjs-dist";

// Resolve the worker shipped with the installed pdfjs-dist version (Vite bundles it)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export { pdfjsLib };
