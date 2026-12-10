--- john-generated text ---

# Daily Prayer

[Live site](https://johnmilley.github.io/daily-office/office.html)

This site is a digital representation of [the prayer book I use](https://www.ctsbooks.org/product/daily-office/).

 Inspired heavily by: [DW:DO](https://dwdo.uk/)

---

--- AI generated text --- 

## Running it

It's a static site — no build step, no server-side code. Either:

- Open `site/office.html` directly, **or**
- Serve the `site/` folder over any static server, e.g.:

  ```sh
  cd site && python3 -m http.server 8000
  # then visit http://localhost:8000/office.html
  ```

`site/index.html` is the information/landing page; `site/office.html` is the app.

## What's where

| Path | Purpose |
|------|---------|
| `site/` | The complete webapp (a mirror of dwdo.uk) |
| `site/jsdata/lessonText.js` | **Generated** — RSVCE text for every lesson, keyed by reference |
| `site/jsdata/calReadings.js` | The lectionary: which passages are read each day |
| `site/js/officeFunctions.js` | Office rendering (`doLesson()` was modified to inline the text) |
| `site/css/styles.css` | Theming — redesigned light/dark palette + settings |
| `fetch_rsvce.js` | **Build tool** — scrapes & parses the RSVCE text into `lessonText.js` |
| `build_kjv.js` | **Build tool** — builds `lessonTextKJV.js` from the eBible.org KJV USFM files |

## Regenerating the lesson text

`site/jsdata/lessonText.js` is produced by `fetch_rsvce.js`, which reads the unique passage
references out of the lectionary and fetches each from Bible Gateway (RSVCE), parsing the HTML
into clean verse markup. It is resumable (progress is cached) and re-emits the data file when done:

```sh
node fetch_rsvce.js
```

## Credit

The DW:DO app is the work of David Aldred (davidaldred@gmail.com). This is a personal local
adaptation of it.
