# Apna Cafe website

A small frontend learning project demonstrating a restaurant menu, gallery,
responsive navigation, category filters and email enquiry form.

## Preview safely

Open [index.html](index.html) in a browser, or serve the repository folder
on loopback with Python and navigate to `http://127.0.0.1:8000`:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

The interface is in [index.html](index.html), [style.css](style.css), and
[script.js](script.js); no frontend build or npm install is required.
The ordinary preview can contact third-party asset and EmailJS endpoints.
Do not submit actual personal details or test messages through the configured
service; use the mocked tests below for contact-form checks. The contact form uses the configured public
EmailJS client identifiers; these are not private account passwords. If the SDK
or service is unavailable, the page still works and reports that the enquiry
was not sent, leaving the entered text intact. Do not assume a submitted enquiry
was delivered until the success message appears. If a request fails after it
starts, delivery is unconfirmed rather than definitively not sent. The form keeps the current draft, accurately distinguishes changed or cleared
fields, and warns about duplicate retries. After 30 seconds without a provider
response, the form becomes usable again and delivery remains unconfirmed. The
deadline does not cancel the provider request; it may still arrive later. No
automatic retry occurs, and late responses no longer alter newer form state. Name, email and text have
client-side limits of 100, 254 and 2000 characters; these are UX safeguards,
not backend abuse protection.

The quick Demo add interaction announces its illustrative selection without
creating a food order or checkout. It keeps focus on the same button during
its short feedback state. Menu and restaurant details are illustrative; do not use them as a
real booking service.

The page references CDN fonts, icons and photographs. The layout uses fallback
fonts and remains functional without the email SDK.

## Offline smoke test

In an isolated Python environment, install Playwright and its Chromium browser:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
python tests/navigation_smoke.py
python tests/contact_lifecycle_smoke.py
```

The scripts also accept `CHROME` as an optional executable override (e.g.
`CHROME=/path/to/chromium python tests/browser_smoke.py` in a POSIX shell).
Dependency/browser installation may need internet access; the tests themselves
block external HTTP requests.

The contact smoke test mocks EmailJS success/failure; it never sends a real
message. The results establish local UI behavior, not real delivery or the
availability of CDN resources. The lifecycle test additionally checks that a slow
response preserves newer edits, the first invalid field receives focus, previous
success feedback does not persist into a new invalid submission, and a failing
SDK initialization does not break navigation.

The responsive navigation browser test covers Tab/Escape focus, mobile and
desktop breakpoint changes, short landscape scrolling, the fixed-header anchor
offset and close-button contrast. The optional Node.js logic test uses a
synthetic DOM to check state and focus-handler behavior without Chromium. Current-section navigation sets aria-current="location", keeps a visible underline, retains the preceding link through unlinked sections, and refreshes on page restoration and viewport changes. The
reveal test also simulates observer callbacks, keyboard focus and a changed
reduced-motion preference:

```sh
node tests/navigation_logic.cjs
node --test tests/reveal_logic.cjs tests/demo_add_logic.cjs tests/contact_validation.cjs
```
