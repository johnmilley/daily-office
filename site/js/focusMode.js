/*----------------FOCUS READING: one section of the office at a time------------------------*/
// The office is shown a section at a time (the Psalmody, the First Lesson, ...).
// Scroll within a section as usual; pushing on past its end brings in the next section
// from below, and pushing up past its start brings back the one before (from above, at its start).

var focusIndex = 0, focusBusy = false, focusLockUntil = 0;
const focusWheelThreshold = 110;   // extra wheel travel past the end of a section
const focusTouchThreshold = 45;    // extra drag (px) past the end of a section

function focusEnabled() {
    const root = document.documentElement;
    return root.classList.contains('focus-mode') && root.dataset.view == 'office' && !bookPrinting;
}

function focusRoot() {
    return document.getElementById(
        document.getElementById('compline').style.display == 'block' ? 'compline' : 'office');
}

function focusSections() {
    return Array.from(focusRoot().children)
        .filter(d => d.tagName == 'DIV' && d.textContent.trim() != '');
}

function focusSectionTitle(section) {
    const h = section && section.querySelector('h2.caption, h3.caption, h1');
    return h ? h.textContent.trim() : '';
}

function focusSectionOf(el) {
    return focusSections().findIndex(s => s.contains(el));
}

function focusOverlayOpen() {
    return navMenuIsOpen() || document.documentElement.classList.contains('settings-open') ||
        !document.getElementById('printOverlay').classList.contains('hidden');
}

function applyFocus() {
    const sections = focusSections();
    focusIndex = Math.max(0, Math.min(focusIndex, sections.length - 1));
    document.querySelectorAll('#office > div, #compline > div').forEach(d => d.classList.remove('focus-active'));
    if (sections[focusIndex]) sections[focusIndex].classList.add('focus-active');
    document.documentElement.classList.toggle('focus-first', focusIndex == 0);

    const prev = sections[focusIndex - 1], next = sections[focusIndex + 1];
    const prevBtn = document.getElementById('focusPrev');
    prevBtn.classList.toggle('hidden', !prev);
    prevBtn.querySelector('.focuslabel').textContent = prev ? focusSectionTitle(prev) : '';
    const nextBtn = document.getElementById('focusNext');
    nextBtn.querySelector('.focuslabel').textContent = next ? focusSectionTitle(next) : 'Back to the beginning';
    nextBtn.querySelector('.focuskicker').textContent = next ? 'Next' : 'The end';
    nextBtn.classList.toggle('atend', !next);
    document.getElementById('focusCount').textContent = (focusIndex + 1) + ' of ' + sections.length;
}

function focusRefresh(reset) {
    if (reset) focusIndex = 0;
    applyFocus();
}

function goToSection(i, opts = {}) {
    const sections = focusSections();
    if (focusBusy || i < 0 || i >= sections.length) return;
    if (i == focusIndex) {
        if (opts.target) opts.target.scrollIntoView({ block: 'start' });
        else if (opts.top) window.scrollTo(0, 0);
        return;
    }
    focusBusy = true;
    setPull(0);
    const dir = i > focusIndex ? 1 : -1;
    const container = document.getElementById('container');
    const shift = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 26;
    const out = container.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(' + (-dir * shift) + 'px)' }],
        { duration: 140, easing: 'ease-in', fill: 'forwards' });
    out.finished.then(function () {
        focusIndex = i;
        applyFocus();
        // Every section opens at its start, going forward or back
        if (opts.target) opts.target.scrollIntoView({ block: 'start' });
        else window.scrollTo(0, 0);
        const inn = container.animate(
            [{ opacity: 0, transform: 'translateY(' + (dir * shift * 1.6) + 'px)' }, { opacity: 1, transform: 'none' }],
            { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)' });
        out.cancel();
        return inn.finished;
    }).finally(function () {
        focusBusy = false;
        focusLockUntil = Date.now() + 450;
    });
}

function focusNextSection() {
    if (focusIndex >= focusSections().length - 1) goToSection(0, { top: true });
    else goToSection(focusIndex + 1);
}
function focusPrevSection() { goToSection(focusIndex - 1); }

/* --- Where the reader is --- */
function atBottom() {
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
}
function atTop() {
    return window.scrollY <= 2;
}

/* --- The pull indicator: a line that fills as the reader pushes past the edge --- */
var pullTimer = null;
function setPull(amount) {
    // amount: 0..1 pushing on to the next section, 0..-1 back to the one before
    const down = Math.max(0, Math.min(1, amount)), up = Math.max(0, Math.min(1, -amount));
    document.getElementById('focusNext').style.setProperty('--pull', down);
    document.getElementById('focusPrev').style.setProperty('--pull', up);
    clearTimeout(pullTimer);
    if (amount) pullTimer = setTimeout(() => { wheelAcc = 0; setPull(0); }, 700);
}

/* --- Mouse wheel and trackpad --- */
var wheelAcc = 0, wheelAt = 0, wheelEdge = 0;
document.addEventListener('wheel', function (e) {
    if (!focusEnabled() || focusOverlayOpen() || focusBusy) return;
    const now = Date.now();
    // Momentum carried over from the last section change is ignored until it dies away
    if (now < focusLockUntil) { focusLockUntil = now + 200; return; }
    const dy = e.deltaMode == 1 ? e.deltaY * 16 : e.deltaY;
    if (Math.abs(e.deltaX) > Math.abs(dy)) return;
    // A gesture counts only if it began at the edge, so a flick that merely
    // reaches the end of a section does not carry on into the next
    if (now - wheelAt > 120) wheelEdge = atBottom() ? 1 : (atTop() ? -1 : 0);
    if (atBottom() && atTop() && now - wheelAt > 120) wheelEdge = dy > 0 ? 1 : -1;
    wheelAt = now;
    if (dy > 0 && wheelEdge == 1 && atBottom()) wheelAcc = Math.max(0, wheelAcc) + dy;
    else if (dy < 0 && wheelEdge == -1 && atTop()) wheelAcc = Math.min(0, wheelAcc) + dy;
    else { wheelAcc = 0; setPull(0); return; }
    setPull(wheelAcc / focusWheelThreshold);
    if (wheelAcc >= focusWheelThreshold) { wheelAcc = 0; focusNextSection(); }
    else if (wheelAcc <= -focusWheelThreshold) { wheelAcc = 0; focusPrevSection(); }
}, { passive: true });

/* --- Touch --- */
var touchY = null, touchEdgeDown = false, touchEdgeUp = false, touchPull = 0;
document.addEventListener('touchstart', function (e) {
    if (!focusEnabled() || focusOverlayOpen() || e.touches.length > 1) { touchY = null; return; }
    touchY = e.touches[0].clientY;
    touchEdgeDown = atBottom();
    touchEdgeUp = atTop();
    touchPull = 0;
}, { passive: true });
document.addEventListener('touchmove', function (e) {
    if (touchY === null || focusBusy) return;
    // A finger has no momentum, so a drag that reaches the edge can carry straight on:
    // measure the extra pull from the moment the edge is reached
    const y = e.touches[0].clientY;
    if (!touchEdgeDown && y < touchY && atBottom()) { touchEdgeDown = true; touchY = y; }
    if (!touchEdgeUp && y > touchY && atTop()) { touchEdgeUp = true; touchY = y; }
    const moved = touchY - y;   // positive: finger moving up, reading on
    if (moved > 0 && touchEdgeDown && atBottom()) touchPull = moved / focusTouchThreshold;
    else if (moved < 0 && touchEdgeUp && atTop()) touchPull = moved / focusTouchThreshold;
    else touchPull = 0;
    setPull(touchPull);
}, { passive: true });
document.addEventListener('touchend', function () {
    if (touchY === null) return;
    touchY = null;
    if (touchPull >= 1) focusNextSection();
    else if (touchPull <= -1) focusPrevSection();
    touchPull = 0;
    setPull(0);
}, { passive: true });

/* --- Keys: at the end of a section, the next press of a scrolling key moves on --- */
document.addEventListener('keydown', function (e) {
    if (!focusEnabled() || focusOverlayOpen() || focusBusy || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(e.target.tagName) && e.key == ' ') return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    const down = ['ArrowDown', 'PageDown'].includes(e.key) || (e.key == ' ' && !e.shiftKey);
    const up = ['ArrowUp', 'PageUp'].includes(e.key) || (e.key == ' ' && e.shiftKey);
    if (e.repeat && (down || up)) { if ((down && atBottom()) || (up && atTop())) e.preventDefault(); return; }
    if (down && atBottom()) { e.preventDefault(); focusNextSection(); }
    else if (up && atTop() && focusIndex > 0) { e.preventDefault(); focusPrevSection(); }
});

/* --- Switching between layouts keeps the reader's place --- */
function setLayout(layout) {
    const wasFocus = focusEnabled();
    // The section being read now
    let here = null;
    if (wasFocus) here = focusSections()[focusIndex];
    else if (document.documentElement.dataset.view == 'office') {
        here = focusSections().find(s => s.getBoundingClientRect().bottom > 90) || null;
    }
    settings.layout = layout;
    setCookie('layout');
    checkLayoutSetting();
    if (focusEnabled() && here) {
        focusIndex = Math.max(0, focusSections().indexOf(here));
        applyFocus();
        window.scrollTo(0, 0);
    }
    else if (here && !bookIsPaged()) {
        here.scrollIntoView({ block: 'start' });
    }
}

function showLayoutSetting() {
    const hints = {
        focus: 'One section at a time. Scroll on past the end of a section to bring in the next.',
        scroll: 'The whole office on one long page.',
        book: 'Two columns, page by page, as printed. Needs a wider screen; narrower screens use Focus.'
    };
    document.querySelectorAll('#layoutChoice button').forEach(function (b) {
        b.setAttribute('aria-pressed', b.dataset.layout == settings.layout ? 'true' : 'false');
    });
    const hint = document.getElementById('layoutHint');
    if (hint) hint.textContent = hints[settings.layout] || '';
}

/* --- N and P: next and previous section (Focus) or page (Two pages) --- */
document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key != 'n' && key != 'p') return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (focusOverlayOpen()) return;
    if (focusEnabled()) {
        e.preventDefault();
        if (key == 'n') focusNextSection(); else focusPrevSection();
    }
    else if (bookIsPaged()) {
        e.preventDefault();
        turnBookPage(key == 'n' ? 1 : -1);
    }
});
