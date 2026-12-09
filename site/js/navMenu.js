/*----------------FLOATING CONTENTS MENU------------------------*/
// A button in the corner of every screen opens a list of the parts of the office
// being shown, plus quick switches between offices and the other views.

function navMenuIsOpen() {
    return !document.getElementById('navMenuPanel').classList.contains('hidden');
}

function currentView() {
    for (const v of ['office', 'compline', 'ordo', 'texts']) {
        if (document.getElementById(v).style.display == 'block') return v;
    }
    return 'office';
}

function navMenuHeadings() {
    // The visible section headings of the office on screen (hidden tabs are skipped)
    const view = currentView();
    if (view != 'office' && view != 'compline') return [];
    const root = document.getElementById(view);
    // In Focus the other sections are hidden, so leave out only what is hidden within a section
    const shown = focusEnabled()
        ? h => !h.closest('.tab-pane:not(.active), .hidden') && h.closest('#' + view + ' > div').textContent.trim() != ""
        : h => h.getClientRects().length > 0;
    return Array.from(root.querySelectorAll('h1, h2.caption, h3.caption, h4.caption'))
        .filter(h => shown(h) && h.textContent.trim() != "")
        // Sub-headings only for psalms, to keep the list short
        .filter(h => h.tagName != 'H4' || /^Psalm\b/.test(h.textContent.trim()));
}

function headingPage(el) {
    const container = document.getElementById('container');
    const x = el.getBoundingClientRect().left - container.getBoundingClientRect().left;
    return Math.max(0, Math.floor((x + 2) / bookStep()));
}

function currentHeadingIndex(headings) {
    // The section being read: on pages, the first one that starts on this page
    // (or the one carried over from an earlier page); when scrolling, the last one passed
    let current = -1;
    if (focusEnabled()) {
        const section = focusSections()[focusIndex];
        headings.forEach(function (h, i) {
            if (!section.contains(h)) return;
            if (current == -1 || h.getBoundingClientRect().top <= 90) current = i;
        });
        return current;
    }
    for (let i = 0; i < headings.length; i++) {
        if (bookIsPaged()) {
            const page = headingPage(headings[i]);
            if (page < bookPage) current = i;
            if (page == bookPage) return i;
            if (page > bookPage) break;
        }
        else if (headings[i].getBoundingClientRect().top <= 90) current = i;
    }
    return current;
}

function buildNavMenu() {
    const view = currentView();
    const inOffice = (view == 'office' || view == 'compline');
    document.querySelectorAll('.navmenu-offices button').forEach(function (b) {
        const on = inOffice && b.dataset.office == selectedOffice;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const list = document.getElementById('navMenuSections');
    const headings = navMenuHeadings();
    window.navMenuTargets = headings;
    const current = currentHeadingIndex(headings);
    let out = "";
    if (headings.length) {
        out += "<li><button type='button' class='navtop' onclick='navMenuTop();'>Beginning</button></li>";
    }
    headings.forEach(function (h, i) {
        const cls = (h.tagName == 'H4' ? "sub" : "") + (i == current ? " current" : "");
        out += "<li><button type='button' class='" + cls.trim() + "'" + (i == current ? " aria-current='true'" : "") +
            " onclick='navMenuJump(" + i + ");'>" + h.textContent.trim() + "</button></li>";
    });
    list.innerHTML = out;
    list.classList.toggle('hidden', !headings.length);
    document.getElementById('navMenuToday').classList.toggle('hidden', ourDate == today && inOffice);
}

function toggleNavMenu(open) {
    const panel = document.getElementById('navMenuPanel');
    const show = (open === undefined) ? panel.classList.contains('hidden') : open;
    if (show) buildNavMenu();
    panel.classList.toggle('hidden', !show);
    document.getElementById('navMenuButton').setAttribute('aria-expanded', show ? 'true' : 'false');
    if (show) {
        const current = panel.querySelector('button.current') || panel.querySelector('button');
        if (current) { current.scrollIntoView({ block: 'nearest' }); current.focus({ preventScroll: true }); }
    }
}

function closeNavMenu() { toggleNavMenu(false); }

function navMenuJump(i) {
    const el = window.navMenuTargets[i];
    closeNavMenu();
    if (!el) return;
    if (focusEnabled()) {
        goToSection(focusSectionOf(el), { target: el });
    }
    else if (bookIsPaged()) {
        goToBookPage(headingPage(el));
    }
    else {
        el.scrollIntoView({ block: 'start' });
    }
}

function navMenuTop() {
    closeNavMenu();
    if (focusEnabled()) { goToSection(0, { top: true }); return; }
    window.scrollTo(0, 0);
    goToBookPage(0);
}

function navMenuOffice(office) {
    // Switch office but keep the menu open, so a section of the new office can be chosen
    const view = currentView();
    const inOffice = (view == 'office' || view == 'compline');
    if (inOffice && office == selectedOffice) return;
    if (!inOffice) {
        // Coming back from another view: rebuild for the day that was being shown
        ensureOrdoFor(ourDate);
        resetToolbar(ourDate != today);
    }
    selectOffice(office);
    buildNavMenu();
    document.getElementById('navMenuPanel').scrollTop = 0;
}

function navMenuView(view) {
    closeNavMenu();
    showView(view);
}

function navMenuToday() {
    closeNavMenu();
    ensureOrdoFor(today);
    changedate();
}

/*----------------SETTINGS DRAWER------------------------*/
// Settings slide in over the page, so the place being read is kept
var settingsReturnFocus = null;

function openSettings() {
    const drawer = document.getElementById('settingsDrawer');
    settingsReturnFocus = document.activeElement;
    document.getElementById('settingsOverlay').classList.remove('hidden');
    drawer.removeAttribute('inert');
    drawer.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('settings-open');
    document.querySelector('#settingsDrawer .drawerclose').focus({ preventScroll: true });
}

function closeSettings() {
    const drawer = document.getElementById('settingsDrawer');
    document.getElementById('settingsOverlay').classList.add('hidden');
    drawer.setAttribute('inert', '');
    drawer.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('settings-open');
    // Settings such as the layout or text size can change the number of pages
    updateBookPager();
    if (settingsReturnFocus && settingsReturnFocus.focus) settingsReturnFocus.focus({ preventScroll: true });
}

document.addEventListener('keydown', function (e) {
    if (e.key == 'Escape' && document.documentElement.classList.contains('settings-open')) {
        closeSettings();
        return;
    }
    if (e.key == 'Escape' && navMenuIsOpen()) {
        closeNavMenu();
        document.getElementById('navMenuButton').focus();
    }
});
document.addEventListener('click', function (e) {
    if (navMenuIsOpen() && !e.target.closest('#navMenu')) closeNavMenu();
});

/*----------------QUIET READING: fade the controls while reading------------------------*/
// After a few seconds without scrolling, touching or moving the mouse, the toolbar,
// the contents button and the page controls fade away; any of those brings them back.
const uiIdleDelay = 200;
var uiIdleTimer = null;

function uiMayFade() {
    const root = document.documentElement;
    const view = currentView();
    if (view != 'office' && view != 'compline') return false;
    if (!settings.fade_ui) return false;
    if (navMenuIsOpen() || root.classList.contains('settings-open')) return false;
    if (!document.getElementById('printOverlay').classList.contains('hidden')) return false;
    // Not while the pointer or keyboard focus is on one of the controls
    if (document.querySelector('nav.main-nav:hover, #navMenu:hover, #bookPager:hover')) return false;
    const active = document.activeElement;
    if (active && active.closest && active.closest('nav.main-nav, #navMenu, #bookPager') && active.matches(':focus-visible')) return false;
    return true;
}

function showUI() {
    document.documentElement.classList.remove('ui-faded');
    clearTimeout(uiIdleTimer);
    uiIdleTimer = setTimeout(function () {
        if (uiMayFade()) document.documentElement.classList.add('ui-faded');
        else showUI();
    }, uiIdleDelay);
}

// Scrolling up and down is reading, so it leaves the controls hidden.
// They come back on a tap, a sideways swipe, moving the mouse, or a key that isn't for scrolling.
var uiLastPointer = null, uiTouchStart = null;
const uiScrollKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " ", "n", "N", "p", "P"];

document.addEventListener('keydown', function (e) {
    if (!uiScrollKeys.includes(e.key)) showUI();
});
document.addEventListener('focusin', function (e) {
    if (e.target.closest && e.target.closest('nav.main-nav, #navMenu, #bookPager, #printOverlay, #settingsDrawer')) showUI();
});
document.addEventListener('mousemove', function (e) {
    // Ignore the tiny jitters of a resting hand, and the events some browsers send while scrolling
    if (uiLastPointer && Math.abs(e.clientX - uiLastPointer[0]) + Math.abs(e.clientY - uiLastPointer[1]) < 6) return;
    uiLastPointer = [e.clientX, e.clientY];
    if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return; // emulated after a touch
    showUI();
}, { passive: true });
document.addEventListener('touchstart', function (e) {
    uiTouchStart = [e.touches[0].clientX, e.touches[0].clientY];
}, { passive: true });
document.addEventListener('touchend', function (e) {
    if (!uiTouchStart || e.touches.length) return;
    const dx = Math.abs(e.changedTouches[0].clientX - uiTouchStart[0]);
    const dy = Math.abs(e.changedTouches[0].clientY - uiTouchStart[1]);
    uiTouchStart = null;
    const tap = dx < 12 && dy < 12;
    // A thumb scrolling up and down drifts sideways too: only a clearly sideways swipe counts,
    // and not in the two-column layout, where a sideways swipe turns the page
    const sideways = dx > 60 && dx > 2 * dy && !bookIsPaged();
    if (tap || sideways) showUI();
}, { passive: true });
window.addEventListener('load', showUI);
