// Frame designs and SVG rendering. Pure string functions, no DOM.
//
// To add a design, append to LIST:
//   w, h     size of the drawing
//   qr       [x, y, size] of the QR square; it brings its own white quiet zone
//   draw     returns the SVG drawn behind the QR code, given
//            { fg: frame colour, on: readable colour on top of fg, caption }
//   caption  false if the design ignores the caption
const Frames = (() => {
  const PAD = 20;
  const QUIET = 4; // modules of white margin required by the QR standard
  const SANS = "'Arial Rounded MT Bold', 'Helvetica Neue', Arial, sans-serif";
  const MONO = "Menlo, Consolas, 'Courier New', monospace";

  const escapeXml = (s) =>
    String(s)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // ---- colours ----
  function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const contrastWithWhite = (hex) => 1.05 / (luminance(hex) + 0.05);
  const readableOn = (hex) => (contrastWithWhite(hex) >= 3 ? "#ffffff" : "#000000");

  // ---- drawing helpers ----
  // Rough width in em, erring on the wide side so text never leaves its box.
  const emWidth = (s) => [...s].reduce((sum, c) => sum + (c.codePointAt(0) > 0x2e7f ? 1.15 : /[A-ZMWmw@%]/.test(c) ? 0.82 : 0.6), 0);

  function text(str, x, y, maxWidth, size, color, extra = "") {
    if (!str) return "";
    const px = Math.min(size, maxWidth / emWidth(str));
    return `<text x="${x}" y="${(y + px * 0.35).toFixed(1)}" font-size="${px.toFixed(1)}" font-family="${SANS}" font-weight="700" text-anchor="middle" fill="${color}" ${extra}>${escapeXml(str)}</text>`;
  }

  // Splits at the space nearest the middle; stays on one line if there is none.
  function twoLines(str, x, y, maxWidth, size, color) {
    const spaces = [...str.matchAll(/ /g)].map((m) => m.index);
    if (!spaces.length) return text(str, x, y, maxWidth, size, color);
    const mid = str.length / 2;
    const at = spaces.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
    return text(str.slice(0, at), x, y - size * 0.55, maxWidth, size, color) + text(str.slice(at + 1), x, y + size * 0.55, maxWidth, size, color);
  }

  const box = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  const outline = (x, y, w, h, r, stroke, width) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#fff" stroke="${stroke}" stroke-width="${width}"/>`;
  const line = (d, stroke, width, fill = "none") =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

  // WiFi symbol, 100 wide and 74 tall at scale 1, centred on x, y.
  const wifi = (x, y, scale, color) =>
    `<g transform="translate(${x} ${y}) scale(${scale})">${line("M-44 -10A62 62 0 0 1 44 -10M-27 8A38 38 0 0 1 27 8", color, 11)}${dot(0, 27, 10, color)}</g>`;

  function perforation(w, h, r, gap) {
    let out = "";
    for (let x = 0; x <= w; x += gap) out += dot(x, 0, r, "#fff") + dot(x, h, r, "#fff");
    for (let y = gap; y < h; y += gap) out += dot(0, y, r, "#fff") + dot(w, y, r, "#fff");
    return out;
  }

  // ---- designs ----
  const LIST = [
    { id: "none", name: "No frame", w: 400, h: 400, qr: [0, 0, 400], caption: false, draw: () => "" },
    {
      id: "banner", name: "WiFi banner", w: 640, h: 340, qr: [320, 20, 300], caption: false,
      draw: ({ fg, on }) => box(0, 0, 640, 340, 28, fg) + wifi(160, 118, 1.7, on) + text("WiFi", 160, 245, 260, 92, on),
    },
    {
      id: "badge", name: "WiFi badge", w: 400, h: 476, qr: [28, 116, 344], caption: false,
      draw: ({ fg, on }) => outline(7, 101, 386, 368, 32, fg, 14) + box(105, 0, 190, 114, 38, fg) + wifi(200, 40, 0.68, on) + text("WiFi", 200, 87, 150, 36, on),
    },
    {
      id: "phone", name: "Phone", w: 340, h: 620, qr: [22, 140, 296],
      draw: ({ fg, caption }) =>
        wifi(170, 34, 0.7, fg) + outline(8, 82, 324, 530, 44, fg, 16) + box(135, 108, 70, 10, 5, fg) +
        text(caption, 170, 480, 280, 40, fg) + `<circle cx="170" cy="566" r="20" fill="none" stroke="${fg}" stroke-width="8"/>`,
    },
    {
      id: "house", name: "House", w: 440, h: 540, qr: [62, 200, 316],
      draw: ({ fg, caption }) => line("M220 10L310 87V40H355V126L430 190H392V530H48V190H10Z", fg, 14, "#fff") + text(caption, 220, 156, 220, 44, fg),
    },
    {
      id: "label", name: "Label below", w: 400, h: 500, qr: [14, 14, 372],
      draw: ({ fg, on, caption }) => box(0, 0, 400, 500, 22, fg) + text(caption, 200, 443, 350, 52, on),
    },
    {
      id: "bubble", name: "Speech bubble", w: 400, h: 530, qr: [20, 20, 360],
      draw: ({ fg, on, caption }) => outline(7, 7, 386, 386, 26, fg, 14) + `<path d="M160 392H240L200 436Z" fill="${fg}"/>` + box(30, 444, 340, 86, 16, fg) + text(caption, 200, 487, 310, 52, on),
    },
    {
      id: "corners", name: "Corner brackets", w: 400, h: 490, qr: [46, 46, 308],
      draw: ({ fg, caption }) =>
        line("M7 80V37Q7 7 37 7H80M320 7H363Q393 7 393 37V80M393 320V363Q393 393 363 393H320M80 393H37Q7 393 7 363V320", fg, 12) +
        outline(36, 36, 328, 328, 24, fg, 8) + text(caption, 200, 448, 380, 54, fg, 'font-style="italic"'),
    },
    {
      id: "side", name: "Side label", w: 640, h: 340, qr: [18, 18, 304],
      draw: ({ fg, on, caption }) => box(300, 80, 340, 180, 20, fg) + outline(7, 7, 326, 326, 24, fg, 14) + twoLines(caption, 488, 170, 270, 70, on),
    },
    {
      id: "folder", name: "Folder", w: 420, h: 472, qr: [20, 72, 380],
      draw: ({ fg, on, caption }) => box(0, 0, 250, 110, 26, fg) + box(0, 52, 420, 420, 26, fg) + text(caption, 125, 36, 210, 36, on),
    },
    {
      id: "rounded", name: "Rounded", w: 400, h: 480, qr: [30, 30, 340],
      draw: ({ fg, on, caption }) => box(0, 0, 400, 480, 64, fg) + text(caption, 200, 422, 310, 48, on),
    },
    {
      id: "stamp", name: "Stamp", w: 400, h: 480, qr: [28, 28, 344],
      draw: ({ fg, on, caption }) => box(0, 0, 400, 480, 0, fg) + perforation(400, 480, 7, 20) + text(caption, 200, 418, 330, 48, on),
    },
    {
      id: "ticket", name: "Ticket", w: 400, h: 510, qr: [18, 18, 364],
      draw: ({ fg, on, caption }) =>
        box(0, 0, 400, 510, 16, fg) + dot(0, 404, 16, "#fff") + dot(400, 404, 16, "#fff") +
        `<path d="M28 404H372" stroke="${on}" stroke-width="4" stroke-dasharray="12 9"/>` + text(caption, 200, 458, 340, 50, on),
    },
    {
      id: "tray", name: "Serving tray", w: 440, h: 580, qr: [66, 66, 308],
      draw: ({ fg, caption }) =>
        text(caption, 220, 26, 400, 44, fg) + outline(60, 60, 320, 324, 14, fg, 10) + box(20, 384, 400, 18, 9, fg) +
        `<path d="M70 402H370Q345 426 300 426H140Q95 426 70 402Z" fill="${fg}"/>` +
        line("M306 444H204M306 444Q290 466 236 466M236 466Q214 500 160 506L116 540L64 486L118 446Q128 438 146 438H204", fg, 10, "#fff") +
        `<path d="M48 476L128 552L98 580H0V520Z" fill="${fg}"/>`,
    },
    {
      id: "mug", name: "Coffee mug", w: 480, h: 590, qr: [48, 126, 304],
      draw: ({ fg, caption }) =>
        line("M140 82q-18-18 0-36t0-36M200 82q-18-18 0-36t0-36M260 82q-18-18 0-36t0-36", fg, 11) +
        line("M366 190H400Q455 190 455 245V290Q455 345 400 345H366", fg, 22) +
        line("M30 112H370V400Q370 470 300 470H100Q30 470 30 400Z", fg, 14, "#fff") +
        box(0, 488, 400, 20, 10, fg) + text(caption, 200, 556, 390, 50, fg),
    },
    {
      id: "clipboard", name: "Clipboard", w: 400, h: 550, qr: [24, 92, 352],
      draw: ({ fg, on, caption }) =>
        box(0, 40, 400, 510, 26, fg) + dot(200, 24, 24, fg) + dot(200, 22, 9, "#fff") +
        `<rect x="120" y="26" width="160" height="50" rx="14" fill="${fg}" stroke="#fff" stroke-width="6"/>` + text(caption, 200, 497, 350, 50, on),
    },
  ];

  // ---- rendering ----
  // The QR code in module units, white margin included. data-qr lets the page move it.
  function qrGroup(matrix, [x, y, size], color) {
    const n = matrix.length;
    const total = n + QUIET * 2;
    let d = "";
    matrix.forEach((row, r) => {
      for (let c = 0; c < n; c++) {
        if (!row[c]) continue;
        const start = c;
        while (c + 1 < n && row[c + 1]) c++;
        const run = c - start + 1;
        d += `M${start + QUIET} ${r + QUIET}h${run}v1h-${run}z`;
      }
    });
    return `<g data-qr="${total}" transform="${qrTransform([x, y, size], total)}"><rect width="${total}" height="${total}" rx="1.5" fill="#fff"/><path d="${d}" fill="${color}" shape-rendering="crispEdges"/></g>`;
  }
  const qrTransform = ([x, y, size], total) => `translate(${x} ${y}) scale(${size / total})`;

  // Network name and password as readable text. Monospace, so l, I, 0 and O differ.
  function details({ ssid, password }, w, top) {
    const rows = [];
    const add = (label, value) => {
      const chars = [...value];
      for (let i = 0; i < chars.length; i += 32) rows.push([i ? "" : label, chars.slice(i, i + 32).join("")]);
    };
    add("Network", ssid);
    if (password) add("Password", password);
    const unit = w / 400;
    let y = top + 8 * unit;
    let svg = "";
    for (const [label, value] of rows) {
      if (label) {
        y += 18 * unit;
        svg += `<text x="${w / 2}" y="${y}" font-size="${13 * unit}" font-family="${SANS}" text-anchor="middle" fill="#555">${label}</text>`;
      }
      y += 24 * unit;
      const px = Math.min(22 * unit, (w * 0.96) / Math.max(1, emWidth(value)));
      svg += `<text x="${w / 2}" y="${y}" font-size="${px}" font-family="${MONO}" text-anchor="middle" fill="#000" xml:space="preserve">${escapeXml(value)}</text>`;
    }
    return { svg, height: y + 14 * unit - top };
  }

  function wrap(w, h, body) {
    return { width: w, height: h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>` };
  }

  // credentials: { ssid, password } to print below the design, or null
  function renderFrame(id, matrix, { frameColor = "#000000", qrColor = "#000000", caption = "", credentials = null } = {}) {
    const frame = LIST.find((f) => f.id === id);
    const w = frame.w + PAD * 2;
    let h = frame.h + PAD * 2;
    let body = `<g transform="translate(${PAD} ${PAD})">${frame.draw({ fg: frameColor, on: readableOn(frameColor), caption })}${qrGroup(matrix, frame.qr, qrColor)}</g>`;
    if (credentials) {
      const extra = details(credentials, w, h - PAD);
      body += extra.svg;
      h += extra.height - PAD;
    }
    return wrap(w, h, `<rect width="${w}" height="${h}" fill="#fff"/>${body}`);
  }

  // image: { href, w, h }. place: { cx, cy, size }, where cx and cy are fractions of
  // the image and size is a fraction of its shorter side.
  // href may be null, to get only the layer that goes on top of the image.
  function renderCustom(image, matrix, place, { qrColor = "#000000", credentials = null } = {}) {
    const { w, h } = image;
    let height = h;
    let body = "";
    if (credentials) {
      const extra = details(credentials, w, h);
      height += extra.height;
      body += `<rect y="${h}" width="${w}" height="${extra.height}" fill="#fff"/>${extra.svg}`;
    }
    if (image.href) body = `<rect width="${w}" height="${height}" fill="#fff"/><image href="${escapeXml(image.href)}" width="${w}" height="${h}"/>${body}`;
    return wrap(w, height, body + qrGroup(matrix, customBox(image, place), qrColor));
  }

  // Keeps the QR square fully inside the image.
  function customBox({ w, h }, { cx, cy, size }) {
    const s = Math.min(w, h) * size;
    const clamp = (v, max) => Math.min(Math.max(v, 0), max);
    return [clamp(cx * w - s / 2, w - s), clamp(cy * h - s / 2, h - s), s];
  }

  return { LIST, QUIET, renderFrame, renderCustom, customBox, qrTransform, contrastWithWhite };
})();

if (typeof module !== "undefined") module.exports = Frames;
