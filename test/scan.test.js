// Renders every design to pixels and reads the QR code back.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Resvg } = require("@resvg/resvg-js");
const jsQR = require("jsqr");
const qrcode = require("../vendor/qrcode.js");
const Wifi = require("../js/wifi.js");
const Frames = require("../js/frames.js");

const networks = {
  typical: { ssid: "My Home WiFi", password: "correct-horse", security: "WPA", hidden: false },
  "special characters": { ssid: 'Café ☕;:,"\\', password: "p;:,\\\"<&>é12", security: "WPA", hidden: true },
  longest: { ssid: "N".repeat(32), password: "x".repeat(63), security: "WPA", hidden: true },
};

function scan(svg) {
  const image = new Resvg(svg, { fitTo: { mode: "width", value: 900 } }).render();
  const result = jsQR(new Uint8ClampedArray(image.pixels), image.width, image.height);
  return result && Buffer.from(result.binaryData).toString("utf8");
}

for (const [name, net] of Object.entries(networks)) {
  const text = Wifi.buildText(net);
  const matrix = Wifi.toMatrix(text, qrcode);
  for (const frame of Frames.LIST) {
    test(`${frame.id} scans (${name})`, () => {
      const options = { frameColor: "#0b5d4e", qrColor: "#12355b", caption: 'Scan <me> & "go"!', credentials: net };
      assert.equal(scan(Frames.renderFrame(frame.id, matrix, options).svg), text);
      assert.equal(scan(Frames.renderFrame(frame.id, matrix).svg), text);
    });
  }

  test(`uploaded design scans on a busy background (${name})`, () => {
    let stripes = "";
    for (let i = 0; i < 100; i++) stripes += `<rect x="${i * 10}" width="5" height="700" fill="hsl(${i * 37},80%,30%)"/>`;
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700">${stripes}</svg>`;
    const href = "data:image/svg+xml;base64," + Buffer.from(source).toString("base64");
    for (const place of [{ cx: 0.5, cy: 0.5, size: 0.5 }, { cx: 0, cy: 1, size: 0.6 }]) {
      assert.equal(scan(Frames.renderCustom({ href, w: 1000, h: 700 }, matrix, place).svg), text);
    }
  });
}

test("the QR code stays inside the uploaded design", () => {
  assert.deepEqual(Frames.customBox({ w: 1000, h: 500 }, { cx: 0.5, cy: 0.5, size: 0.4 }), [400, 150, 200]);
  assert.deepEqual(Frames.customBox({ w: 1000, h: 500 }, { cx: 2, cy: -1, size: 0.4 }), [800, 0, 200]);
});
