// Convert a rendered ticket image into ESC/POS raster bytes (works for Arabic since text is drawn as an image)
const net = require('net');

function rasterFromBitmap(bgra, width, height, threshold = 160) {
  const bytesPerRow = Math.ceil(width / 8);
  const out = [Buffer.from([0x1b, 0x40])]; // init
  const BAND = 255;
  for (let y0 = 0; y0 < height; y0 += BAND) {
    const h = Math.min(BAND, height - y0);
    const band = Buffer.alloc(bytesPerRow * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < width; x++) {
      const i = ((y0 + y) * width + x) * 4;
      const lum = 0.114 * bgra[i] + 0.587 * bgra[i + 1] + 0.299 * bgra[i + 2];
      if (lum < threshold && bgra[i + 3] > 64) band[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
    out.push(Buffer.from([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 255, bytesPerRow >> 8, h & 255, h >> 8]), band);
  }
  return Buffer.concat(out);
}
const FEED_CUT = Buffer.from([0x1b, 0x64, 0x04, 0x1d, 0x56, 0x42, 0x00]);
const DRAWER = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]);

function sendRaw(ip, port, buf, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host: ip, port: port || 9100 });
    const t = setTimeout(() => { s.destroy(); reject(new Error('انتهت مهلة الاتصال بالطابعة ' + ip)); }, timeoutMs);
    s.on('connect', () => s.end(buf));
    s.on('close', () => { clearTimeout(t); resolve(true); });
    s.on('error', e => { clearTimeout(t); reject(new Error('تعذر الاتصال بالطابعة ' + ip + ': ' + e.code)); });
  });
}
module.exports = { rasterFromBitmap, sendRaw, FEED_CUT, DRAWER };
