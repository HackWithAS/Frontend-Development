"""Offline contact-form lifecycle checks using synthetic details and mocked email."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def new_page(browser, mode="deferred"):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.route("https://**", lambda route: route.abort())
    page.route("http://**", lambda route: route.abort())
    if mode == "init-error":
        page.add_init_script("window.emailjs={init(){throw new Error('synthetic init failure')},send(){throw new Error('unexpected send')}}")
    else:
        page.add_init_script("""window.emailjs={
            init(){},
            send(...args){
                window.testSent=(window.testSent||[]);
                window.testSent.push(args[2]);
                return new Promise(resolve=>{ window.finishSend=resolve; });
            }
        }""")
    page.goto((root / "index.html").as_uri())
    return page


def fill_contact(page):
    page.locator("#name").fill("Sample Name")
    page.locator("#email").fill("person@example.test")
    page.locator("#message").fill("Original synthetic enquiry")


def edited_draft_survives_success(browser):
    page = new_page(browser)
    try:
        fill_contact(page)
        page.locator("#submitBtn").click()
        assert page.locator("#submitBtn").is_disabled()
        page.locator("#message").fill("New draft text")
        page.evaluate("window.finishSend()")
        page.locator("#formMsg.success").wait_for()
        assert page.evaluate("window.testSent.length") == 1
        assert page.evaluate("window.testSent[0].message") == "Original synthetic enquiry"
        assert page.locator("#message").input_value() == "New draft text", "The pending response erased a newer draft"
        assert "draft" in page.locator("#formMsg").inner_text().lower()
        assert page.locator("#submitBtn").is_enabled()
    finally:
        page.close()


def invalid_focus_and_no_stale_success(browser):
    page = new_page(browser)
    try:
        page.locator("#submitBtn").click()
        assert page.evaluate("document.activeElement.id") == "name", "Invalid name was not focused"
        fill_contact(page)
        page.locator("#submitBtn").click()
        page.evaluate("window.finishSend()")
        page.locator("#formMsg.success").wait_for()
        assert page.locator("#message").input_value() == ""
        page.locator("#name").fill("Sample Name")
        page.locator("#email").fill("not-an-email")
        page.locator("#message").fill("Second synthetic enquiry")
        page.locator("#submitBtn").click()
        assert page.evaluate("document.activeElement.id") == "email"
        assert page.locator("#formMsg.success").count() == 0, "An earlier success remained after a new invalid submit"
        assert page.evaluate("window.testSent.length") == 1
    finally:
        page.close()


def sdk_init_failure_does_not_break_page(browser):
    page = new_page(browser, "init-error")
    try:
        page.locator("#hamburger").click()
        assert page.locator("#hamburger").get_attribute("aria-expanded") == "true", "SDK failure broke unrelated UI"
        page.keyboard.press("Escape")
        fill_contact(page)
        page.locator("#submitBtn").click()
        page.locator("#formMsg.error").wait_for()
        assert "unavailable" in page.locator("#formMsg").inner_text()
        assert page.locator("#message").input_value() == "Original synthetic enquiry"
        assert page.url == (root/"index.html").as_uri()
    finally:
        page.close()


checks = [edited_draft_survives_success, invalid_focus_and_no_stale_success, sdk_init_failure_does_not_break_page]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME"), args=["--no-sandbox"])
    failures = []
    for check in checks:
        try:
            check(browser)
        except Exception as exc:
            failures.append(check.__name__)
            print("FAIL", check.__name__, str(exc))
        else:
            print("PASS", check.__name__)
    browser.close()
assert not failures, failures
print(f"PASS {len(checks)}/{len(checks)} contact lifecycle cases")
