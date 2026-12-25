import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/build/pdf.mjs'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc=worker
export { getDocument }
export { PDFWorker } from 'pdfjs-dist/build/pdf.mjs'
