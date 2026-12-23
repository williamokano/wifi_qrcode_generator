(() => {
  const $ = (id) => document.getElementById(id);
  const SAMPLE = { ssid: "Your network", password: "password", security: "WPA", hidden: false };
  const MIN_QR_MM = 25;
  const MAX_FILE_MB = 25;
  const centred = () => ({ cx: 0.5, cy: 0.5, size: $("qr-size").value / 100 });

  const touched = new Set();
  let upload = null; // { href, w, h, element }
  let place = centred();
  let widthMm = 100;
  let design = null; // what is on screen: { svg, width, height, qrShare }
  let page = null; // see Pdf.layout
  let network = null; // the validated network, or null

  const isCustom = () => document.querySelector("[name=mode]:checked").value === "custom";
  const frameId = () => document.querySelector("[name=frame]:checked").value;

  // ---- build the static parts ----
  const sampleMatrix = Wifi.toMatrix(Wifi.buildText(SAMPLE), qrcode);
  $("frames").innerHTML = Frames.LIST.map(
    (f) => `<label class="frame" title="${f.name}"><input type="radio" name="frame" value="${f.id}" aria-label="${f.name}" ${f.id === "label" ? "checked" : ""}><span>${Frames.renderFrame(f.id, sampleMatrix, { caption: "Scan me!" }).svg}</span></label>`,
  ).join("");
  $("paper").innerHTML = Object.keys(Pdf.PAPERS).map((name) => `<option>${name}</option>`).join("");

  // ---- rendering ----
  function readNetwork() {
    const net = { ssid: $("ssid").value, password: $("password").value, security: $("security").value, hidden: $("hidden").checked };
    if (net.security === "nopass") net.password = "";
    const errors = Wifi.validate(net);
    for (const field of ["ssid", "password"]) {
      const message = touched.has(field) ? errors[field] || "" : "";
      if ($(`${field}-error`).textContent !== message) $(`${field}-error`).textContent = message;
      $(field).setAttribute("aria-invalid", String(Boolean(message)));
    }
    return Object.keys(errors).length ? null : net;
  }

  function renderDesign(withImage = true) {
    const net = network || SAMPLE;
    const matrix = Wifi.toMatrix(Wifi.buildText(net), qrcode);
    const inked = matrix.length / (matrix.length + Frames.QUIET * 2); // the code without its white margin
    const options = { qrColor: $("qr-color").value, credentials: $("credentials").checked ? net : null };
    if (isCustom() && upload) {
      const image = withImage ? upload : { ...upload, href: null };
      const result = Frames.renderCustom(image, matrix, place, options);
      return { ...result, qrShare: (Math.min(upload.w, upload.h) * place.size * inked) / result.width };
    }
    const frame = Frames.LIST.find((f) => f.id === (isCustom() ? "none" : frameId()));
    const result = Frames.renderFrame(frame.id, matrix, { ...options, frameColor: $("frame-color").value, caption: $("caption").value.trim() });
    return { ...result, qrShare: (frame.qr[2] * inked) / result.width };
  }

  function update() {
    network = readNetwork();
    const custom = isCustom();
    const ready = Boolean(network) && (!custom || Boolean(upload));

    $("password-field").hidden = $("security").value === "nopass";
    $("frame-options").hidden = custom;
    $("custom-options").hidden = !custom;
    $("frame-color-field").hidden = custom || frameId() === "none";
    $("place-options").hidden = !upload;
    $("caption-field").hidden = !custom && Frames.LIST.find((f) => f.id === frameId()).caption === false;

    const warnings = [];
    if (Frames.contrastWithWhite($("qr-color").value) < 4.5) warnings.push("This QR code colour may be too light to scan. Pick a darker one.");
    if (!$("frame-color-field").hidden && Frames.contrastWithWhite($("frame-color").value) < 2) warnings.push("This frame colour will be hard to see on white paper.");
    $("color-warning").textContent = warnings.join(" ");

    design = renderDesign();
    $("preview").innerHTML = design.svg;
    $("preview").classList.toggle("sample", !ready);
    const movable = custom && Boolean(upload);
    $("preview").classList.toggle("movable", movable);
    if (movable) $("preview").tabIndex = 0;
    else $("preview").removeAttribute("tabindex");

    $("status").textContent = ready ? "" : !network ? "This is a sample. Enter your network details to download or print." : "Choose an image to put your QR code on.";
    for (const id of ["pdf", "print", "png", "svg"]) $(id).disabled = !ready;

    $("sheet").innerHTML = design.svg;
    updatePage();
  }

  function updatePage() {
    page = Pdf.layout({ paper: $("paper").value, landscape: $("orientation").value === "landscape", width: widthMm, aspect: design.width / design.height });
    const scale = Math.min(150 / page.pageW, 190 / page.pageH);
    placeOnSheet($("sheet"), (mm) => `${mm * scale}px`);

    // Round inwards so the limits are always reachable in 0.1 cm steps.
    const min = Math.ceil(page.minWidth) / 10;
    const max = Math.floor(page.maxWidth) / 10;
    for (const input of [$("width-range"), $("width")]) {
      input.min = min;
      input.max = max;
      if (input !== document.activeElement || input.type === "range") input.value = (page.w / 10).toFixed(1);
    }
    const cm = (mm) => (mm / 10).toFixed(1);
    const qrMm = page.w * design.qrShare;
    $("size-info").textContent = `Prints at ${cm(page.w)} × ${cm(page.h)} cm. The QR code is ${cm(qrMm)} cm wide.`;
    $("size-warning").textContent = qrMm < MIN_QR_MM ? "Below 2.5 cm, some phones may struggle to scan it." : "";
  }

  function placeOnSheet(sheet, unit) {
    sheet.style.width = unit(page.pageW);
    sheet.style.height = unit(page.pageH);
    const svg = sheet.querySelector("svg");
    Object.assign(svg.style, { left: unit(page.x), top: unit(page.y), width: unit(page.w), height: unit(page.h) });
  }

  // Moves the QR code without redrawing the whole design.
  function moveQr(next) {
    const [x, y, s] = Frames.customBox(upload, next);
    place = { cx: (x + s / 2) / upload.w, cy: (y + s / 2) / upload.h, size: next.size };
    for (const group of document.querySelectorAll("#preview [data-qr], #sheet [data-qr]")) {
      group.setAttribute("transform", Frames.qrTransform([x, y, s], Number(group.dataset.qr)));
    }
    design = renderDesign();
    updatePage();
  }

  // ---- upload ----
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("This file can't be read as an image."));
      image.src = src;
    });
  }
  const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

  async function readUpload(file) {
    if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`This file is over ${MAX_FILE_MB} MB. Try a smaller one.`);
    if (file.type === "image/svg+xml") return readSvg(await file.text());
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use a PNG, JPG, WebP or SVG image.");

    // Redrawing caps huge photos, applies their rotation and drops metadata such as location.
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      const href = file.type === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.93) : canvas.toDataURL("image/png");
      return withSize(href, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Some browsers can't draw an SVG without an explicit size, so set one from its viewBox.
  async function readSvg(source) {
    const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
    if (root.nodeName !== "svg") throw new Error("This SVG file is not valid.");
    const viewBox = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    const absolute = (name) => (/^\s*[\d.]+(px)?\s*$/.test(root.getAttribute(name) || "") ? parseFloat(root.getAttribute(name)) : 0);
    const w = absolute("width") || viewBox[2];
    const h = absolute("height") || viewBox[3];
    if (!(w > 0 && h > 0)) throw new Error("This SVG has no size. Add a width and height, or a viewBox.");
    if (viewBox.length !== 4) root.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const scale = 3000 / Math.max(w, h);
    root.setAttribute("width", w * scale);
    root.setAttribute("height", h * scale);
    return withSize(svgUrl(new XMLSerializer().serializeToString(root)), w, h);
  }

  async function withSize(href, w, h) {
    const scale = 1000 / Math.max(w, h);
    return { href, w: w * scale, h: h * scale, element: await loadImage(href) };
  }

  async function useFile(file) {
    if (!file) return;
    $("file-error").textContent = "";
    try {
      upload = await readUpload(file);
      $("file-name").textContent = file.name;
      place = centred();
      update();
    } catch (error) {
      $("file-error").textContent = error.message;
    }
  }

  // ---- export ----
  async function toCanvas(longestSide) {
    // The uploaded image is drawn separately: Safari can skip images nested in an SVG.
    const custom = isCustom();
    const { svg, width, height } = renderDesign(!custom);
    const scale = longestSide / Math.max(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (custom) context.drawImage(upload.element, 0, 0, upload.w * scale, upload.h * scale);
    const sized = svg.replace(/ width="[^"]+" height="[^"]+">/, ` width="${canvas.width}" height="${canvas.height}">`);
    context.drawImage(await loadImage(svgUrl(sized)), 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  function download(blob, extension) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `wifi-${network.ssid.replace(/[^\p{L}\p{N}_-]+/gu, "-")}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  const exporters = {
    async pdf() {
      const dots = (Math.max(page.w, page.h) / 25.4) * 600; // 600 dpi for small prints
      const canvas = await toCanvas(Math.round(Math.min(4000, Math.max(1200, dots))));
      const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      download(await Pdf.create(page, pixels), "pdf");
    },
    async png() {
      const canvas = await toCanvas(2400);
      download(await new Promise((resolve) => canvas.toBlob(resolve, "image/png")), "png");
    },
    async svg() {
      download(new Blob([design.svg], { type: "image/svg+xml" }), "svg");
    },
  };
  for (const [id, run] of Object.entries(exporters)) {
    $(id).addEventListener("click", async () => {
      $("status").textContent = "";
      try {
        await run();
      } catch (error) {
        console.error(error);
        $("status").textContent = `The ${id.toUpperCase()} could not be created. Try another format or an up-to-date browser.`;
      }
    });
  }

  // Also covers printing from the browser menu.
  const pageRule = document.head.appendChild(document.createElement("style"));
  window.addEventListener("beforeprint", () => {
    const area = $("print-area");
    if ($("pdf").disabled) {
      area.textContent = "Enter your network details first, then print.";
      return;
    }
    pageRule.textContent = `@page { size: ${page.pageW}mm ${page.pageH}mm; margin: 0; }`;
    area.innerHTML = design.svg;
    placeOnSheet(area, (mm) => `${mm}mm`);
    area.style.height = `${page.pageH - 1}mm`; // avoids a blank second page from rounding
  });
  window.addEventListener("afterprint", () => $("print-area").replaceChildren());
  $("print").addEventListener("click", () => window.print());

  // ---- events ----
  $("form").addEventListener("submit", (event) => event.preventDefault());
  for (const id of ["ssid", "password", "hidden", "caption", "frame-color", "qr-color", "credentials"]) $(id).addEventListener("input", update);
  for (const id of ["ssid", "password"]) {
    $(id).addEventListener("blur", () => {
      if ($(id).value) touched.add(id);
      readNetwork();
    });
  }
  $("security").addEventListener("change", update);
  for (const radio of document.querySelectorAll("[name=mode], [name=frame]")) radio.addEventListener("change", update);
  $("toggle-password").addEventListener("click", () => {
    const show = $("password").type === "password";
    $("password").type = show ? "text" : "password";
    $("toggle-password").textContent = show ? "Hide" : "Show";
  });

  for (const id of ["paper", "orientation"]) $(id).addEventListener("change", updatePage);
  for (const id of ["width", "width-range"]) {
    $(id).addEventListener("input", () => {
      const cm = parseFloat($(id).value);
      if (!(cm > 0)) return;
      widthMm = cm * 10;
      updatePage();
    });
  }
  $("width").addEventListener("change", () => ($("width").value = (page.w / 10).toFixed(1)));
  $("fill-page").addEventListener("click", () => {
    widthMm = page.maxWidth;
    updatePage();
  });

  $("file").addEventListener("change", () => useFile($("file").files[0]));
  for (const type of ["dragover", "dragleave", "drop"]) {
    $("drop").addEventListener(type, (event) => {
      event.preventDefault();
      $("drop").classList.toggle("over", type === "dragover");
      if (type === "drop") useFile(event.dataTransfer.files[0]);
    });
  }
  $("qr-size").addEventListener("input", () => moveQr({ ...place, size: $("qr-size").value / 100 }));
  $("center").addEventListener("click", () => moveQr(centred()));

  let drag = null;
  $("preview").addEventListener("pointerdown", (event) => {
    if (!isCustom() || !upload || !event.target.closest("[data-qr]")) return;
    event.preventDefault();
    const shown = $("preview").querySelector("svg").getBoundingClientRect();
    drag = { x: event.clientX, y: event.clientY, start: place, unit: design.width / shown.width };
    $("preview").setPointerCapture(event.pointerId);
  });
  $("preview").addEventListener("pointermove", (event) => {
    if (!drag) return;
    moveQr({
      cx: drag.start.cx + ((event.clientX - drag.x) * drag.unit) / upload.w,
      cy: drag.start.cy + ((event.clientY - drag.y) * drag.unit) / upload.h,
      size: drag.start.size,
    });
  });
  for (const type of ["pointerup", "pointercancel"]) $("preview").addEventListener(type, () => (drag = null));
  $("preview").addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step || !isCustom() || !upload) return;
    event.preventDefault();
    moveQr({ ...place, cx: place.cx + step[0] * 0.01, cy: place.cy + step[1] * 0.01 });
  });

  update();
})();
