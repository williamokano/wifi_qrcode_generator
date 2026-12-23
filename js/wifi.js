// Turns WiFi details into the text a phone camera understands, and into a QR matrix.
const Wifi = (() => {
  const byteLength = (s) => new TextEncoder().encode(s).length;
  const escapeValue = (s) => s.replace(/[\\;,:"]/g, "\\$&");

  // security: "WPA" (WPA/WPA2/WPA3 personal), "WEP" or "nopass"
  function buildText({ ssid, password, security, hidden }) {
    let text = `WIFI:T:${security};S:${escapeValue(ssid)};`;
    if (security !== "nopass") text += `P:${escapeValue(password)};`;
    if (hidden) text += "H:true;";
    return text + ";";
  }

  // Returns { ssid?, password? } with a message for each invalid field.
  function validate({ ssid, password, security }) {
    const errors = {};
    if (!ssid) errors.ssid = "Enter your network name.";
    else if (byteLength(ssid) > 32) errors.ssid = "Network names can't be longer than 32 bytes (accents and emoji count for more than one).";

    const length = byteLength(password);
    if (security === "WPA") {
      const isRawKey = /^[0-9a-f]{64}$/i.test(password);
      if (!password) errors.password = "Enter the WiFi password.";
      else if ((length < 8 || length > 63) && !isRawKey) errors.password = "WPA passwords have 8 to 63 characters.";
    } else if (security === "WEP") {
      const isText = [5, 13, 16, 29].includes(length);
      const isHex = /^[0-9a-f]+$/i.test(password) && [10, 26, 32, 58].includes(length);
      if (!password) errors.password = "Enter the WiFi password.";
      else if (!isText && !isHex) errors.password = "WEP keys have 5 or 13 characters, or 10 or 26 hex digits.";
    }
    return errors;
  }

  // Square array of booleans; true is a dark module.
  function toMatrix(text, qrcode) {
    qrcode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s));
    const qr = qrcode(0, "M");
    qr.addData(text, "Byte");
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  }

  return { buildText, validate, toMatrix };
})();

if (typeof module !== "undefined") module.exports = Wifi;
