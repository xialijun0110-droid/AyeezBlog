import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc=worker
export { getDocument }
export { PDFWorker } from 'pdfjs-dist/legacy/build/pdf.mjs'
