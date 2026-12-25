# Apna Cafe website

A small frontend learning project demonstrating a restaurant menu, gallery,
responsive navigation, category filters and email enquiry form.

Open `index.html` in a browser. The contact form uses the configured public
EmailJS client identifiers; these are not private account passwords. If the SDK
or service is unavailable, the page still works and reports that the enquiry
was not sent, leaving the entered text intact. Do not assume a submitted enquiry
was delivered until the success message appears.

The existing quick Add interaction is visual feedback only, not a food order or
checkout. Menu and restaurant details are illustrative; do not use them as a
real booking service.

The page references CDN fonts, icons and photographs. The layout uses fallback
fonts and remains functional without the email SDK.

## Offline smoke test

Install Python Playwright and a Chromium browser. Run:

```sh
CHROME=/path/to/chromium python tests/browser_smoke.py
```

The test blocks all external HTTP requests and mocks EmailJS success/failure;
it never sends a real message.
