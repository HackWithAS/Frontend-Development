'use strict';
// Synthetic DOM/observer tests exercise the real reveal handlers without a browser.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");

function fixture(startReduced = false, supported = true) {
  class Element {
    constructor() {
      this.style = {};
      this.listeners = {};
      this.classList = { toggle() {} };
    }
    addEventListener(type, handler) { this.listeners[type] = handler; }
    setAttribute() {}
    querySelectorAll() { return []; }
  }
  const els = [new Element(), new Element(), new Element()];
  const ids = new Map();
  const media = {
    matches: startReduced,
    addEventListener(type, handler) { this[type] = handler; }
  };
  const document = {
    getElementById(id) {
      if (!ids.has(id)) ids.set(id, new Element());
      return ids.get(id);
    },
    querySelectorAll(selector) { return selector.includes(".service-card") ? els : []; },
    addEventListener() {}
  };
  let observer;
  class Observer {
    constructor(callback, options) {
      observer = this;
      this.callback = callback;
      this.options = options;
      this.observed = new Set();
      this.unobserves = 0;
    }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); this.unobserves += 1; }
    disconnect() { this.observed.clear(); this.disconnected = true; }
  }
  const window = { matchMedia(query) {
    return query.includes("reduced-motion") ? media : { matches: false, addEventListener() {} };
  }, addEventListener() {} };
  if (supported) window.IntersectionObserver = Observer;
  vm.runInNewContext(source, {document, window, IntersectionObserver: Observer, setTimeout, clearTimeout});
  const intersect = (el, isIntersecting) => observer.callback([{target: el, isIntersecting}]);
  const focus = el => el.listeners.focusin?.();
  const reduce = () => { media.matches = true; media.change?.({ matches: true }); };
  return {els, observer, intersect, focus, reduce};
}

test("focused card appears immediately before its first observer event", () => {
  const {els:[card], observer, focus, intersect} = fixture();
  assert.equal(card.style.opacity, "0");
  focus(card);
  assert.equal(card.style.opacity, "1");
  assert.equal(card.style.transform, "translateY(0)");
  assert.equal(card.style.transition, "none");
  assert.equal(observer.observed.has(card), false);
  intersect(card, true); // a queued observer callback must not re-hide/re-animate.
  assert.equal(observer.unobserves, 1);
});
test("focus during a scroll reveal skips the remaining animation", () => {
  const {els:[card], observer, focus, intersect} = fixture();
  intersect(card, true);
  assert.equal(card.style.opacity, "1");
  assert.equal(card.style.transition.includes("opacity"), true);
  focus(card);
  assert.equal(card.style.transition, "none");
  assert.equal(observer.unobserves, 1);
});
test("changing to reduced motion releases all unrevealed content", () => {
  const {els, observer, intersect, reduce} = fixture();
  intersect(els[0], true);
  reduce();
  assert.deepEqual(els.map(el => el.style.opacity), ["1","1","1"]);
  assert.equal(els[1].style.transition, "none");
  assert.equal(observer.disconnected, true);
  assert.equal(observer.observed.size, 0);
});
test("normal scroll still reveals once; threshold does not require a large fraction", () => {
  const {els:[card], observer, intersect} = fixture();
  assert.ok(observer.options.threshold <= 0.01);
  intersect(card, false);
  assert.equal(card.style.opacity, "0");
  intersect(card, true);
  assert.equal(card.style.opacity, "1");
  intersect(card, true);
  assert.equal(observer.unobserves, 1);
});
test("content is visible by default for reduced motion and missing observer", () => {
  for (const settings of [[true, true], [false, false]]) {
    const {els, observer} = fixture(...settings);
    assert.equal(observer, undefined);
    assert.ok(els.every(el => el.style.opacity !== "0"));
  }
});
