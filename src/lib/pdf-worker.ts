let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

/** Loads PDF.js only when a user actually opens a PDF import. */
export function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist")
      .then((pdfjsLib) => {
        // Resolve the worker shipped with the installed pdfjs-dist version.
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        return pdfjsLib;
      })
      .catch((error) => {
        pdfjsPromise = null;
        throw error;
      });
  }
  return pdfjsPromise;
}
