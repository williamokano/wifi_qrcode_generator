# WiFi QR code maker

A static web page that makes printable QR codes for joining a WiFi network. Enter the network name, password and security type, pick a frame or upload your own design, then download a PDF, PNG or SVG, or print it. Everything runs in the browser: nothing is sent or saved.

## Publish on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Choose **Deploy from a branch**, then your main branch and the `/ (root)` folder.

There is no build step. You can also open `index.html` directly.

## Printing at the exact size

Choose **Actual size** or **100%** in the print window. "Fit to page" changes the size.

## Add a frame

Add an entry to `LIST` in `js/frames.js`; the comment at the top explains the fields. The tests check that every frame scans.

## Tests

```sh
npm install
npm test
```

The packages are only used by the tests.

QR encoding is by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT), stored in `vendor/`.
