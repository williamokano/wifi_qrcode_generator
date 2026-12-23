const { test } = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const Pdf = require("../js/pdf.js");

test("centres the design at the requested width", () => {
  const p = Pdf.layout({ paper: "A4", landscape: false, width: 100, aspect: 0.8 });
  assert.deepEqual([p.w, p.h, p.x, p.y], [100, 125, 55, 86]);
});

test("keeps the design inside the printable area", () => {
  for (const paper of Object.keys(Pdf.PAPERS))
    for (const landscape of [true, false])
      for (const aspect of [0.1, 0.8, 1, 2, 10]) {
        const p = Pdf.layout({ paper, landscape, width: 9999, aspect });
        assert.ok(p.x >= 9.999 && p.y >= 9.999, `${paper} ${landscape} ${aspect}`);
      }
});

test("writes a PDF with correct offsets, size and pixels", async () => {
  const page = Pdf.layout({ paper: "A4", landscape: false, width: 100, aspect: 2 });
  const data = Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 255, 255]);
  const bytes = Buffer.from(await (await Pdf.create(page, { width: 2, height: 1, data })).arrayBuffer());
  const text = bytes.toString("latin1");
  assert.match(text, /MediaBox \[0 0 595\.276 841\.890\]/);
  assert.match(text, /q 283\.465 0 0 141\.732 /);
  const xref = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.ok(text.startsWith("xref", xref));
  [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, Number(m[1]))));
  const start = text.indexOf("stream\n") + 7;
  const size = Number(text.match(/FlateDecode \/Length (\d+)/)[1]);
  assert.deepEqual([...zlib.inflateSync(bytes.subarray(start, start + size))], [255, 0, 0, 0, 0, 255]);
});
