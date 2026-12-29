'use strict';
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

function fixture() {
  class Element {
    constructor() { this.attrs = {}; this.listeners = {}; this.style = {}; this.textContent = ""; this.disabled = false; this.classList = { toggle() {} }; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    setAttribute(name, value) { this.attrs[name] = value; }
    getAttribute(name) { return this.attrs[name] ?? null; }
    removeAttribute(name) { delete this.attrs[name]; }
    querySelectorAll() { return []; }
    click() { this.listeners.click?.call(this); }
  }
  const ids = new Map();
  const btns = ["Pizza", "Cold Coffee"].map(name => {
    const button = new Element();
    button.textContent = "+ Demo add";
    button.closest = () => ({ querySelector: () => ({textContent: name}) });
    return button;
  });
  const document = {
    getElementById(id) {
      if (!ids.has(id)) ids.set(id, new Element());
      return ids.get(id);
    },
    querySelectorAll(selector) { return selector === ".add-btn" ? btns : []; },
    addEventListener() {}
  };
  const timers = [];
  const window = { matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {} };
  vm.runInNewContext(source, {document, window, setTimeout: fn => timers.push(fn), clearTimeout() {}});
  return {btns, timers, status: ids.get("menuStatus")};
}

test("repeated add buttons have distinct item-specific accessible names", () => {
  const {btns} = fixture();
  assert.deepEqual(btns.map(b => b.getAttribute("aria-label")), ["Demo add Pizza", "Demo add Cold Coffee"]);
});
test("a demo click announces the selected item without disabling native focus", () => {
  const {btns, status} = fixture();
  btns[0].click();
  assert.equal(btns[0].disabled, false);
  assert.equal(btns[0].getAttribute("aria-disabled"), "true");
  assert.equal(btns[0].getAttribute("aria-label"), "Demo added Pizza");
  assert.equal(status.textContent, "Pizza selected in the demo. No order was placed.");
});
test("repeat clicks suppressed; timer restores label and separate buttons work", () => {
  const {btns, timers, status} = fixture();
  btns[0].click();
  btns[0].click();
  assert.equal(timers.length, 1);
  btns[1].click();
  assert.equal(timers.length, 2);
  timers[0]();
  assert.equal(btns[0].getAttribute("aria-disabled"), null);
  assert.equal(btns[0].getAttribute("aria-label"), "Demo add Pizza");
  assert.equal(btns[1].getAttribute("aria-disabled"), "true");
  assert.equal(status.textContent, "Cold Coffee selected in the demo. No order was placed.");
  btns[0].click();
  assert.equal(timers.length, 3);
});
test("menu markup declares demo-only behavior and live region", () => {
  assert.match(html, /Demo menu only\. These buttons do not place an order\./);
  assert.match(html, /id="menuStatus" role="status" aria-atomic="true"/);
  const buttons = html.match(/<button[^>]*class="add-btn"[^>]*>[^<]*<\/button>/g);
  assert.equal(buttons.length, 8);
  assert.ok(buttons.every(button => button.includes('type="button"') && button.includes("+ Demo add")));
});

test("the menu feedback text stays legible in default and active states", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const hex = name => css.match(new RegExp("--" + name + ":\\s*(#[a-f0-9]{6});", "i"))[1];
  function luminance(color) {
    return color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  }
  const ratio = (a,b) => {
    const values = [luminance(a),luminance(b)].sort((x,y)=>y-x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const normal = css.match(/\.add-btn \{[^}]*?\bcolor:\s*(#[a-f0-9]{6});/i);
  assert.ok(normal && ratio(normal[1],hex("cream")) >= 4.5);
  assert.match(css,/\.add-btn\[aria-disabled="true"\] \{ background: var\(--gold\); color: var\(--dark\); \}/);
  assert.ok(ratio(hex("dark"),hex("gold")) >= 4.5);
  const status = css.match(/\.menu-note, \.menu-status \{ color: (#[a-f0-9]{6});/i);
  assert.ok(status && ratio(status[1],hex("cream")) >= 4.5);
});
