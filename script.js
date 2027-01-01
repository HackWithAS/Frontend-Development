// A broken optional mail SDK must not prevent the rest of the page loading.
let contactServiceReady = false;
try {
  if (window.emailjs && typeof window.emailjs.init === "function") {
    window.emailjs.init("BivUoaD2ebVKctgTB");
    contactServiceReady = true;
  }
} catch {
  // The submit handler will show an unavailable-service message.
}

const EMAILJS_SERVICE_ID  = "service_oui3gpi";
const EMAILJS_TEMPLATE_ID = "template_frq8ffp";

const navbar = document.getElementById("navbar");
window.addEventListener("scroll", () => {
  navbar.classList.toggle("scrolled", window.scrollY > 60);
});


const hamburger = document.getElementById("hamburger");
const navLinks  = document.getElementById("navLinks");

const mobileNav = window.matchMedia("(max-width: 700px)");
function setMenuOpen(open) {
  const expanded = mobileNav.matches && open;
  hamburger.classList.toggle("open", expanded);
  navLinks.classList.toggle("open", expanded);
  hamburger.setAttribute("aria-expanded", String(expanded));
  // Off-screen links must not receive focus in the closed mobile menu.
  navLinks.inert = mobileNav.matches && !expanded;
}
setMenuOpen(false);
mobileNav.addEventListener("change", () => {
  const focusInMenu = navLinks.contains(document.activeElement);
  const focusOnToggle = document.activeElement === hamburger;
  setMenuOpen(false);
  if (mobileNav.matches && focusInMenu) hamburger.focus();
  else if (!mobileNav.matches && focusOnToggle) {
    // The desktop breakpoint hides the hamburger. Keep keyboard focus
    // on a visible navigation control, rather than on the hidden toggle.
    navLinks.querySelectorAll("a")[0]?.focus();
  }
});
hamburger.addEventListener("click", () => {
  setMenuOpen(!navLinks.classList.contains("open"));
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && navLinks.classList.contains("open")) {
    setMenuOpen(false);
    hamburger.focus();
  }
});

navLinks.querySelectorAll("a").forEach(link => {
  link.addEventListener("click", () => {
    const wasOpen = navLinks.classList.contains("open");
    setMenuOpen(false);
    if (wasOpen) {
      // Do not leave focus in an inert menu as the browser follows the anchor.
      const destination = document.getElementById(link.hash.slice(1));
      if (destination) {
        destination.setAttribute("tabindex", "-1");
        destination.focus({ preventScroll: true });
      }
    }
  });
});

const filterBtns = document.querySelectorAll(".filter-btn");
const menuCards  = document.querySelectorAll(".menu-card");

filterBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    filterBtns.forEach(b => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });

    const filter = btn.dataset.filter;
    menuCards.forEach(card => {
      const match = filter === "all" || card.dataset.category === filter;
      card.classList.toggle("hidden", !match);
      // small pop-in animation
      if (match && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        card.style.animation = "none";
        card.offsetHeight; // reflow
        card.style.animation = "fadeUp 0.35s ease both";
      }
    });
  });
});

const menuStatus = document.getElementById("menuStatus");
document.querySelectorAll(".add-btn").forEach(btn => {
  const dish = btn.closest(".menu-card").querySelector("h3").textContent.trim();
  const original = btn.textContent;
  btn.setAttribute("aria-label", "Demo add " + dish);
  btn.addEventListener("click", function () {
    // Keep focus on the same button while suppressing repeat activations.
    // A disabled native button would drop keyboard focus.
    if (this.getAttribute("aria-disabled") === "true") return;
    this.setAttribute("aria-disabled", "true");
    this.textContent = "✓ Demo added";
    this.setAttribute("aria-label", "Demo added " + dish);
    menuStatus.textContent = dish + " selected in the demo. No order was placed.";
    setTimeout(() => {
      this.textContent = original;
      this.removeAttribute("aria-disabled");
      this.setAttribute("aria-label", "Demo add " + dish);
    }, 1500);
  });
});

const form      = document.getElementById("contactForm");
const nameInput = document.getElementById("name");
const emailInput= document.getElementById("email");
const msgInput  = document.getElementById("message");
const nameErr   = document.getElementById("nameErr");
const emailErr  = document.getElementById("emailErr");
const msgErr    = document.getElementById("msgErr");
const formMsg   = document.getElementById("formMsg");
const submitBtn = document.getElementById("submitBtn");
const btnText   = document.getElementById("btnText");

const contactFields = [
  { input: nameInput, error: nameErr, limit: 100, label: "name",
    missing: "Please enter your name." },
  { input: emailInput, error: emailErr, limit: 254, label: "email",
    missing: "Please enter your email.", pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  { input: msgInput, error: msgErr, limit: 2000, label: "message",
    missing: "Please write a message." },
];

function showFieldError(field, message) {
  field.error.textContent = message;
  field.input.classList.toggle("invalid", Boolean(message));
  if (message) field.input.setAttribute("aria-invalid", "true");
  else field.input.removeAttribute("aria-invalid");
}

function validateField(field) {
  const value = field.input.value.trim();
  let message = "";
  if (!value) message = field.missing;
  else if (value.length > field.limit) message = "Please keep your " + field.label + " within " + field.limit + " characters.";
  else if (field.pattern && !field.pattern.test(value)) message = "Please enter a valid email address.";
  showFieldError(field, message);
  return !message;
}

function validate() {
  // Validate every field, including the ones after the first invalid input.
  return contactFields.map(validateField).every(Boolean);
}

let contactDraftRevision = 0;
for (const field of contactFields) {
  field.input.addEventListener("input", () => {
    contactDraftRevision++;
    if (field.input.getAttribute("aria-invalid") === "true") validateField(field);
  });
}
form.addEventListener("reset", () => {
  contactDraftRevision++;
  for (const field of contactFields) showFieldError(field, "");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (submitBtn.disabled) return;
  clearFeedback();
  if (!validate()) {
    [nameInput, emailInput, msgInput]
      .find(input => input.getAttribute("aria-invalid") === "true")
      ?.focus();
    return;
  }
  if (!contactServiceReady || !window.emailjs || typeof window.emailjs.send !== "function") {
    showFeedback("Message not sent: the contact service is unavailable. Try again later.", "error");
    return;
  }

  // Loading state
  submitBtn.disabled = true;
  btnText.textContent = "Sending…";

  // Capture precisely what was submitted. A slow response must not erase
  // changes made to the form while the request is in progress.
  const submittedDraft = [nameInput.value, emailInput.value, msgInput.value];
  const submittedRevision = contactDraftRevision;
  const templateParams = {
    from_name:    submittedDraft[0].trim(),
    from_email:   submittedDraft[1].trim(),
    message:      submittedDraft[2].trim(),
  };

  // The mail provider may never settle. A UI deadline is not a cancellation
  // or a delivery failure: do not retry automatically or let a late
  // completion overwrite feedback/drafts belonging to later submissions.
  let deadline;
  const timedOut = Symbol("contact-deadline");
  function currentDraftState() {
    const values = [nameInput.value, emailInput.value, msgInput.value];
    // Reset/retype or edit/undo can produce the same text in a newer draft.
    if (contactDraftRevision === submittedRevision && values.every((value, index) => value === submittedDraft[index])) return "same";
    if (values.every(value => !value.trim())) return "cleared";
    return "changed";
  }
  function uncertainFeedback() {
    const state = currentDraftState();
    const detail = state === "same" ? "Your submitted text is still in the form."
      : state === "cleared" ? "The form has been cleared."
      : "Your newer draft is still in the form.";
    showFeedback("Could not confirm delivery; the submitted message may still be delivered. "
      + detail + " Check before retrying to avoid duplicates.", "error");
  }
  try {
    const response = window.emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, templateParams);
    const result = await Promise.race([
      response,
      new Promise(resolve => { deadline = setTimeout(() => resolve(timedOut), 30000); }),
    ]);
    if (result === timedOut) {
      uncertainFeedback();
    } else {
      const state = currentDraftState();
      if (state === "changed") {
        showFeedback("✓ Message sent! Your newer draft is still in the form.", "success");
      } else if (state === "cleared") {
        showFeedback("✓ Message sent! The form has already been cleared.", "success");
      } else {
        form.reset();
        showFeedback("✓ Message sent! We'll get back to you soon.", "success");
      }
    }
  } catch {
    uncertainFeedback();
  } finally {
    clearTimeout(deadline);
    submitBtn.disabled = false;
    btnText.textContent = "Send Message";
  }
});

let feedbackTimer;
function clearFeedback() {
  clearTimeout(feedbackTimer);
  formMsg.textContent = "";
  formMsg.className = "form-feedback";
}
function showFeedback(msg, type) {
  clearTimeout(feedbackTimer);
  formMsg.textContent = msg;
  formMsg.className = "form-feedback " + type;
  if (type === "success") {
    feedbackTimer = setTimeout(clearFeedback, 5000);
  }
}

const revealEls = document.querySelectorAll(
  ".menu-card, .service-card, .about-text, .about-img, .contact-info, .contact-form-wrap, .g-item"
);

// Visible by default if the browser does not support reveal animations.
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
if ("IntersectionObserver" in window && !motionPreference.matches) {
  const pendingReveal = new Set(revealEls);
  const reveal = (el, immediate = false) => {
    const wasPending = pendingReveal.delete(el);
    if (!wasPending && !immediate) return;
    if (immediate) el.style.transition = "none";
    el.style.opacity = "1";
    el.style.transform = "translateY(0)";
    if (wasPending) observer.unobserve(el);
  };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) reveal(entry.target);
    });
  }, { threshold: 0.01 });

  revealEls.forEach(el => {
    el.style.opacity = "0";
    el.style.transform = "translateY(24px)";
    el.style.transition = "opacity 0.55s ease, transform 0.55s ease";
    // A keyboard user may focus a control before the observer delivers
    // its first intersection. Do not leave the focused content invisible.
    el.addEventListener("focusin", () => reveal(el, true));
    observer.observe(el);
  });
  motionPreference.addEventListener("change", event => {
    if (!event.matches) return;
    // Never leave off-screen content hidden if reduced motion is enabled
    // mid-session. Already revealed items keep their current visible state.
    for (const el of pendingReveal) reveal(el, true);
    observer.disconnect();
  });
}

const sections = [...document.querySelectorAll("section[id]")];
const locationLinks = [...navLinks.querySelectorAll("a")];
const linkedSections = sections.filter(section => locationLinks.some(link => link.hash === "#" + section.id));
let previousLocation;
function updateCurrentLocation() {
  if (!linkedSections.length) return;
  // Use the actual fixed-header boundary, not a hard-coded page offset.
  // Unlinked sections/gaps retain the last preceding linked section.
  const boundary = Math.max(0, navbar.getBoundingClientRect().bottom) + 1;
  let current = linkedSections[0];
  for (const section of linkedSections) {
    if (section.getBoundingClientRect().top <= boundary) current = section;
  }
  // A short final section may never be able to scroll to the header.
  if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
    current = linkedSections[linkedSections.length - 1];
  }
  if (previousLocation === current) return;
  previousLocation = current;
  for (const link of locationLinks) {
    if (link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
for (const event of ["scroll", "resize", "pageshow", "hashchange", "load"]) {
  window.addEventListener(event, updateCurrentLocation);
}
updateCurrentLocation();
