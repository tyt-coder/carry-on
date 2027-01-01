# Carry-On

A personal ebook reader for the iPhone Home Screen that works offline.

- **Discover:** suggests books by mood, reading time and what you have read, quoted or dismissed. This is worked out on the phone; nothing is sent anywhere.
- **Get:** 127 free classics are stored in this repository, so they always work.
- **Search online:** searches four free sources at once, and downloads to the phone. You can also paste a Gutenberg, Internet Archive or Wikisource link.

  | Source | What it has | How the app reads it |
  |---|---|---|
  | Standard Ebooks | Proofread English classics | GitHub |
  | Project Gutenberg | Tens of thousands of classics | The Internet Archive's copy; Gutenberg's own site blocks apps |
  | Internet Archive | Library scans from before 1930 | Its public search and download service |
  | Wikisource | Free texts in many languages | Its public API |

- **Library:** also opens your own EPUB and TXT files. Copy-protected store books will not open.
- **Reader:** remembers your place, saves quotes, and has adjustable text and themes.

## Put it online

1. Settings > General > Danger Zone > Change visibility > Public. (GitHub Pages needs a public repository on the free plan.)
2. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
3. After a few minutes, open https://tyt-coder.github.io/carry-on/ in Safari, then Share > Add to Home Screen.

## Files

- `index.html` is the whole app. `sw.js` keeps it available offline; raise the number in `CACHE` when changing it.
- To add a source, add an entry to `SOURCES` in `index.html`. The site must allow downloads from other websites (CORS) and offer books that are free to share.
- `catalog.json`, `books/` and `covers/` are made by `tools/build_books.py`.

## Books

The built-in editions are from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the public domain (CC0). The texts are believed to be public domain in the United States; check the rules where you live.
