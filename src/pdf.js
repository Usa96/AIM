// Mozilla's PDF.js draws the real letters of a page, so they stay sharp at any size. Loaded only when a page needs it.
let lib;
const docs = new Map();

const load = () => (lib ||= Promise.all([
  import('pdfjs-dist/legacy/build/pdf.min.mjs'),
  import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
]).then(([pdf, worker]) => { pdf.GlobalWorkerOptions.workerSrc = worker.default; return pdf; }).catch((e) => { lib = null; throw e; }));

/** One chapter as an open PDF. The last two are kept, so turning back is instant. */
export function chapterFile(book, chapter) {
  const key = `${book}/${chapter}`;
  if (!docs.has(key)) {
    const doc = load().then(async (pdf) => {
      const r = await fetch(`/api/files/${key}`);
      if (!r.ok) throw new Error(`file ${r.status}`);
      return pdf.getDocument({ data: new Uint8Array(await r.arrayBuffer()) }).promise;
    });
    doc.catch(() => docs.delete(key));
    docs.set(key, doc);
    if (docs.size > 2) { const [old, d] = docs.entries().next().value; docs.delete(old); d.then((x) => x.loadingTask.destroy()).catch(() => {}); }
  }
  return docs.get(key);
}

/** Draws one area of a page (in PDF points) on a canvas that is `width` CSS pixels wide. */
export async function draw(canvas, doc, number, [x0, y0, x1, y1], width, signal) {
  const page = await doc.getPage(number);
  if (signal.aborted) return;
  const w = x1 - x0;
  const h = y1 - y0;
  // At least twice the screen's detail, so a pinch zoom stays sharp, but never more than a phone can hold.
  const scale = Math.min((width * Math.max(2, Math.min(3, devicePixelRatio || 1))) / w, Math.sqrt(12e6 / (w * h)));
  const viewport = page.getViewport({ scale });
  const [left, top] = viewport.convertToViewportPoint(x0, y1);
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * scale);
  sheet.height = Math.round(h * scale);
  const task = page.render({ canvas: sheet, canvasContext: sheet.getContext('2d'), viewport, transform: [1, 0, 0, 1, -left, -top] });
  signal.addEventListener('abort', () => task.cancel());
  await task.promise;
  if (signal.aborted) return;
  // Drawn aside first, so a page never flashes empty.
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  canvas.getContext('2d').drawImage(sheet, 0, 0);
  sheet.width = 0;
}
