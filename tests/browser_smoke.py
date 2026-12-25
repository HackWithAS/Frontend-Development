"""Offline UI smoke checks; all external requests are blocked."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent


def page_with_mail(browser, mode):
    page = browser.new_page(viewport={"width": 390, "height": 844},
                            reduced_motion="reduce")
    page.route("https://**", lambda route: route.abort())
    page.route("http://**", lambda route: route.abort())
    if mode != "missing":
        page.add_init_script(
            "window.emailjs={init(){}, send(){window.sent=(window.sent||0)+1;"
            + ("return Promise.reject(new Error('offline test'))" if mode == "fail"
               else "return Promise.resolve()")
            + "}}"
        )
    page.goto((root / "index.html").as_uri())
    return page


def fill_contact(page):
    page.locator("#name").fill("Sample Name")
    page.locator("#email").fill("person@example.test")
    page.locator("#message").fill("Synthetic enquiry")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME"),
                                 args=["--no-sandbox"])

    page = page_with_mail(browser, "missing")
    page.locator("#hamburger").click()
    assert page.locator("#hamburger").get_attribute("aria-expanded") == "true"
    page.keyboard.press("Escape")
    assert page.locator("#hamburger").get_attribute("aria-expanded") == "false"
    page.locator('[data-filter="veg"]').click()
    assert page.locator('.menu-card[data-category="nonveg"].hidden').count() > 0
    assert page.locator('[data-filter="veg"]').get_attribute("aria-pressed") == "true"
    page.locator("#submitBtn").click()
    assert page.locator("#name").get_attribute("aria-invalid") == "true"
    fill_contact(page)
    page.locator("#submitBtn").click()
    assert "Message not sent" in page.locator("#formMsg").inner_text()
    assert page.locator("#message").input_value() == "Synthetic enquiry"
    assert page.locator(".about-text").evaluate("e => getComputedStyle(e).opacity") == "1"
    page.close()

    page = page_with_mail(browser, "fail")
    fill_contact(page)
    page.locator("#submitBtn").click()
    page.locator("#formMsg.error").wait_for()
    assert page.locator("#message").input_value() == "Synthetic enquiry"
    assert page.locator("#submitBtn").is_enabled()
    assert page.evaluate("window.sent") == 1
    page.close()

    page = page_with_mail(browser, "success")
    fill_contact(page)
    page.locator("#submitBtn").click()
    page.locator("#formMsg.success").wait_for()
    assert page.locator("#message").input_value() == ""
    assert page.evaluate("window.sent") == 1
    browser.close()

print("PASS: offline SDK fallback, filtering, mobile navigation, form validation, failure retention and mocked successful send")
