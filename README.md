# Carry-On

A personal ebook reader for the iPhone Home Screen that works offline.

- **Discover:** suggests books by mood, reading time and what you have read, quoted or dismissed. This is worked out on the phone; nothing is sent anywhere.
- **Get:** 127 free classics are stored in this repository. "Search online" fetches others from the Standard Ebooks collection on GitHub.
- **Library:** also opens your own EPUB and TXT files. Copy-protected store books will not open.
- **Reader:** remembers your place, saves quotes, and has adjustable text and themes.

## Put it online

1. Settings > General > Danger Zone > Change visibility > Public. (GitHub Pages needs a public repository on the free plan.)
2. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
3. After a few minutes, open https://tyt-coder.github.io/carry-on/ in Safari, then Share > Add to Home Screen.

## Files

- `index.html` is the whole app. `sw.js` keeps it available offline; raise the number in `CACHE` when changing it.
- `catalog.json`, `books/` and `covers/` are made by `tools/build_books.py`.

## Books

Editions are from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the public domain (CC0). The texts are believed to be public domain in the United States; check the rules where you live.
