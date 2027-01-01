"""Offline Chromium regression for responsive navigation; no messages sent."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def new_page(browser, viewport, reduced_motion="reduce"):
    page=browser.new_page(viewport=viewport,reduced_motion=reduced_motion)
    page.route("https://**",lambda route:route.abort())
    page.route("http://**",lambda route:route.abort())
    page.goto((root/"index.html").as_uri())
    return page


def closed_mobile_tab_order(browser):
    page=new_page(browser,{"width":390,"height":844})
    try:
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.id")=="hamburger","Hidden menu link took first keyboard focus"
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('#navLinks')===null")
        assert page.locator("#hamburger").bounding_box()["width"]>=44
    finally: page.close()


def mobile_open_tab_and_escape(browser):
    page=new_page(browser,{"width":390,"height":844})
    try:
        page.locator("#hamburger").focus()
        page.keyboard.press("Enter")
        assert page.locator("#hamburger").get_attribute("aria-expanded")=="true"
        page.locator("#navLinks a").first.wait_for(state="visible")
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.hash")== "#home","Tab skipped open navigation"
        page.keyboard.press("Shift+Tab")
        assert page.evaluate("document.activeElement.id")=="hamburger"
        page.keyboard.press("Escape")
        assert page.locator("#hamburger").get_attribute("aria-expanded")=="false"
        assert page.evaluate("document.activeElement.id")=="hamburger"
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('#navLinks')===null")
    finally: page.close()


def desktop_breakpoint_reset(browser):
    page=new_page(browser,{"width":390,"height":844})
    try:
        page.locator("#hamburger").click()
        page.set_viewport_size({"width":1024,"height":768})
        page.wait_for_function("document.querySelector('#hamburger').getAttribute('aria-expanded')==='false'",timeout=2000)
        assert page.locator("#navLinks a").first.is_visible()
        assert page.locator("#navLinks").evaluate("e => !e.inert")
        assert not page.locator("#navLinks").evaluate("e=>e.classList.contains('open')")
        page.locator("#navLinks a").first.focus()
        page.set_viewport_size({"width":390,"height":844})
        page.wait_for_function("document.querySelector('#navLinks').inert && document.activeElement.id==='hamburger'",timeout=2000)
        assert page.locator("#hamburger").get_attribute("aria-expanded")=="false"
    finally: page.close()


def scrolled_close_control_contrast(browser):
    page=new_page(browser,{"width":390,"height":844})
    try:
        page.evaluate("window.scrollTo(0,600)")
        page.locator("#navbar.scrolled").wait_for()
        page.locator("#hamburger").click()
        # Style transitions finish on a browser frame, even with reduced motion.
        page.wait_for_function("getComputedStyle(document.querySelector('#hamburger span')).backgroundColor === 'rgb(255, 255, 255)'", timeout=2000)
        page.keyboard.press("Escape")
        page.wait_for_function("getComputedStyle(document.querySelector('#hamburger span')).backgroundColor === 'rgb(26, 16, 8)'", timeout=2000)
    finally: page.close()


def short_landscape_keyboard_scroll(browser):
    page=new_page(browser,{"width":600,"height":240})
    try:
        page.locator("#hamburger").click()
        assert page.locator("#navLinks").evaluate("e=>e.scrollHeight>e.clientHeight")
        assert page.locator("#navLinks").evaluate("e=>getComputedStyle(e).overflowY")=="auto"
        for _ in range(5): page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.hash")=="#contact"
        rect=page.evaluate("document.activeElement.getBoundingClientRect().toJSON()")
        assert 6<=rect["top"] and rect["bottom"]<=234, "Keyboard focus outline was clipped"
    finally: page.close()


def anchor_focus_and_offset(browser):
    page=new_page(browser,{"width":390,"height":844})
    try:
        page.locator("#hamburger").click()
        page.locator('#navLinks a[href="#menu"]').click()
        assert page.locator("#hamburger").get_attribute("aria-expanded")=="false"
        assert page.evaluate("document.activeElement.id")=="menu"
        assert page.evaluate("document.querySelector('#menu').getBoundingClientRect().top >= document.querySelector('#navbar').getBoundingClientRect().bottom - 1")
    finally: page.close()


def animated_close_has_no_focusable_hidden_links(browser):
    page=new_page(browser,{"width":390,"height":844},reduced_motion="no-preference")
    try:
        page.locator("#hamburger").click()
        page.keyboard.press("Escape")
        # Inert is set immediately, not after the CSS exit transition.
        assert page.locator("#navLinks").evaluate("e=>e.inert")
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('#navLinks')===null")
    finally: page.close()


checks=[
 closed_mobile_tab_order,mobile_open_tab_and_escape,desktop_breakpoint_reset,
 scrolled_close_control_contrast,short_landscape_keyboard_scroll,
 anchor_focus_and_offset,animated_close_has_no_focusable_hidden_links]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROME"),args=["--no-sandbox"])
    failures=[]
    for check in checks:
        try:
            check(browser)
        except Exception as exc:
            failures.append(check.__name__)
            print("FAIL",check.__name__,str(exc))
        else:
            print("PASS",check.__name__)
    browser.close()
assert not failures,failures
print(f"PASS {len(checks)}/{len(checks)} responsive navigation cases")
