// Bundled to ../assets/qr.min.js (IIFE). Exposes window.GNQR.
import QRCode from 'qrcode';

function matrix(text, ecc = 'M') {
  const qr = QRCode.create(text, { errorCorrectionLevel: ecc });
  const size = qr.modules.size;
  const data = qr.modules.data; // Uint8Array, row-major, 1 = dark
  return { size, get: (x, y) => data[y * size + x] === 1 };
}

// One <path> with a rect per dark module; quiet zone = 4 modules.
function svgPath(m, quiet = 4) {
  let d = '';
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (m.get(x, y)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  return { d, viewBox: `0 0 ${m.size + quiet * 2} ${m.size + quiet * 2}` };
}

function renderInto(svgEl, text) {
  const { d, viewBox } = svgPath(matrix(text));
  svgEl.setAttribute('viewBox', viewBox);
  svgEl.setAttribute('shape-rendering', 'crispEdges');
  svgEl.innerHTML = `<rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="${d}"/>`;
}

const api = { matrix, svgPath, renderInto };
if (typeof window !== 'undefined') window.GNQR = api;
export default api;
