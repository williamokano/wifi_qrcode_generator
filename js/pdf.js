// Page layout and a minimal PDF writer: one page with one lossless image on it.
const Pdf = (() => {
  const PAPERS = { A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [215.9, 279.4] };
  const MARGIN = 10; // mm; most printers can't print closer to the edge
  const MIN_WIDTH = 20;

  // aspect is the design's width / height. All sizes are in mm; the design is centred.
  function layout({ paper, landscape, width, aspect }) {
    const [short, long] = PAPERS[paper];
    const pageW = landscape ? long : short;
    const pageH = landscape ? short : long;
    const maxWidth = Math.min(pageW - MARGIN * 2, (pageH - MARGIN * 2) * aspect);
    const minWidth = Math.min(MIN_WIDTH, maxWidth);
    const w = Math.min(Math.max(width, minWidth), maxWidth);
    const h = w / aspect;
    return { pageW, pageH, minWidth, maxWidth, w, h, x: (pageW - w) / 2, y: (pageH - h) / 2 };
  }

  async function deflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // image: { width, height, data } with RGBA pixels, as returned by getImageData.
  async function create(page, image) {
    const rgb = new Uint8Array(image.width * image.height * 3);
    for (let from = 0, to = 0; from < image.data.length; from += 4) {
      rgb[to++] = image.data[from];
      rgb[to++] = image.data[from + 1];
      rgb[to++] = image.data[from + 2];
    }
    const pixels = await deflate(rgb);
    const pt = (mm) => ((mm * 72) / 25.4).toFixed(3);
    const content = `q ${pt(page.w)} 0 0 ${pt(page.h)} ${pt(page.x)} ${pt(page.pageH - page.y - page.h)} cm /Im0 Do Q`;

    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [];
    let length = 0;
    const write = (part) => {
      const bytes = typeof part === "string" ? encoder.encode(part) : part;
      parts.push(bytes);
      length += bytes.length;
    };
    const object = (dictionary, stream) => {
      offsets.push(length);
      write(`${offsets.length} 0 obj\n${dictionary}\n`);
      if (stream) {
        write("stream\n");
        write(stream);
        write("\nendstream\n");
      }
      write("endobj\n");
    };

    write("%PDF-1.4\n");
    object("<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
    object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(page.pageW)} ${pt(page.pageH)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${pixels.length} >>`, pixels);
    object(`<< /Length ${content.length} >>`, content);

    const xref = length;
    write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
    for (const offset of offsets) write(`${String(offset).padStart(10, "0")} 00000 n \n`);
    write(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  return { PAPERS, layout, create };
})();

if (typeof module !== "undefined") module.exports = Pdf;
