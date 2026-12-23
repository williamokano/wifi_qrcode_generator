const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildText, validate } = require("../js/wifi.js");

const net = (o) => ({ ssid: "Home", password: "password1", security: "WPA", hidden: false, ...o });

test("builds each security type", () => {
  assert.equal(buildText(net()), "WIFI:T:WPA;S:Home;P:password1;;");
  assert.equal(buildText(net({ security: "WEP", password: "abcde" })), "WIFI:T:WEP;S:Home;P:abcde;;");
  assert.equal(buildText(net({ security: "nopass" })), "WIFI:T:nopass;S:Home;;");
});

test("marks hidden networks", () => {
  assert.equal(buildText(net({ hidden: true })), "WIFI:T:WPA;S:Home;P:password1;H:true;;");
});

test("escapes special characters and keeps spaces", () => {
  assert.equal(buildText(net({ ssid: ' a;b,c:d"e\\f ', password: "p;:,\\\"12" })), 'WIFI:T:WPA;S: a\\;b\\,c\\:d\\"e\\\\f ;P:p\\;\\:\\,\\\\\\"12;;');
});

test("validates the network name", () => {
  assert.ok(validate(net({ ssid: "" })).ssid);
  assert.ok(!validate(net({ ssid: "a".repeat(32) })).ssid);
  assert.ok(validate(net({ ssid: "a".repeat(33) })).ssid);
  assert.ok(validate(net({ ssid: "é".repeat(17) })).ssid, "counts bytes");
});

test("validates passwords by security type", () => {
  const bad = (security, password) => Boolean(validate(net({ security, password })).password);
  assert.ok(bad("WPA", "") && bad("WPA", "1234567") && bad("WPA", "z".repeat(64)));
  assert.ok(!bad("WPA", "12345678") && !bad("WPA", "z".repeat(63)) && !bad("WPA", "a".repeat(64)));
  assert.ok(bad("WEP", "") && bad("WEP", "abcdef") && !bad("WEP", "abcde") && !bad("WEP", "0123456789"));
  assert.ok(!bad("nopass", ""));
});
