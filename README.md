# Carry-On

A personal ebook reader for the iPhone Home Screen that works offline.

- **Discover:** 265 picks in English and Chinese, suggested by mood, reading time and what you have read, quoted or dismissed. This is worked out on the phone; nothing is sent anywhere.
- **Not the usual:** modern novels released free by their authors, SCP Foundation stories (English and 中文), the Backrooms, the Wanderers' Library, true-story collections, city guides and world reporting.
- **中文:** 88 Chinese books: classics, modern writers, poetry, and world classics in Chinese translation (林紓, 魯迅, 朱生豪, 嚴復 and others). Every Chinese book can be read in 简体 or 繁體.
- **Get:** 168 books are stored in this repository, so they always work. The other 47 are fetched from Chinese Wikisource.
- **Search online:** starts by itself as you type, and searches these free libraries, with a button for more results. Simplified searches also find traditional titles. You can also paste a Gutenberg, Internet Archive or Wikisource link.
- **Blogs and web pages:** + then paste a link and tap Get the text. Saves public posts as a clean book. Search posts filters the list; Search the whole blog uses the blog's own search where it has one, and its archive pages.
- **Videos:** Discover, then Videos. Finds free films, lectures and clips on Internet Archive (curated collections only), PeerTube sites, NASA and Wikimedia Commons, and keeps them on the phone for offline viewing. You can add your own MP4 or MOV files and SRT or VTT subtitles. The code is in `video.js`; edit `VTOPICS` and `TUBES` there to change topics and sites. Sites that forbid downloads, such as YouTube and Netflix, are not supported.
- **Video behind a play button:** + then paste a link and tap Get the video. Looks through a public page for its video file or HLS stream; `stream.js` joins stream pieces into one MP4 on the phone. Encrypted, login-only and live videos are refused, and it only works where the site allows other apps to fetch the file.
- **Videos that load only after a tap:** the app gives you a small Safari bookmark (`finder` in `video.js`). Press play, tap the bookmark, copy the address and paste it in Carry-On. It sends nothing anywhere and skips copy-protected video.
- **Thumbnails:** a video's options let you replace its scene with an emoji, a few letters or an icon. Edit `EMOJI`, `ICONS` and `TINTS` in `video.js` to change the choices.
- **Storage:** the ⋯ menu in Library lists everything saved by size, with delete buttons.
- **Library:** `library.js` draws a short home page with one shelf per kind, filters, search, and automatic series. It also tidies video names (`JUNK`, `SITE`) and picks thumbnails from titles (`HINTS`).
- **Highlights:** while watching a saved MP4 or MOV, mark the start and end of each good part. The marked parts are cut out without quality loss and collected, from as many videos as you like, into a highlights video that plays them back to back. The parts do not need the originals, so those can be deleted.
- **Compact view:** Library ⋯ → View shows one short line per item, so more fits on the screen.
- **Your books:** rename a book from its options. Contents has a search box for the text of the whole book.
- **Browse the full libraries:** topics at the bottom of Discover open whole collections, such as 明清小说, 武侠小说, 中医, science fiction or cooking. Edit `TOPICS` in `index.html` to change them.

  | Source | What it has | How the app reads it |
  |---|---|---|
  | SCP, Backrooms, Wanderers' Library | Community horror and fantasy, CC BY-SA 3.0 | The Crom story index |
  | Wikivoyage, Wikipedia | Travel guides and long articles, CC BY-SA 4.0 | Their public APIs |
  | Global Voices | Reporting by local writers, CC BY 3.0 | Its public API |
  | Standard Ebooks | Proofread English classics | GitHub |
  | Project Gutenberg | Tens of thousands of classics | The Internet Archive's copy; Gutenberg's own site blocks apps |
  | Internet Archive | Library scans from before 1930 | Its public search and download service |
  | Wikisource | Free texts in many languages | Its public API |

- **Save a blog or web page:** tap +, paste an address, and choose posts. They become one clean book without adverts, menus or pop-ups. Blogs that allow it are read directly; others go through [Jina Reader](https://jina.ai/reader), after asking once. Public pages only.
- **Library:** also opens your own EPUB and TXT files, including Chinese TXT novels in UTF-8, GB or Big5, split into chapters. Copy-protected store books will not open.
- **Reader:** tap the edges to turn pages and the middle for controls. Remembers your place, saves quotes, shows time left, and has four themes.

## Put it online

1. Settings > General > Danger Zone > Change visibility > Public. (GitHub Pages needs a public repository on the free plan.)
2. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
3. After a few minutes, open https://tyt-coder.github.io/carry-on/ in Safari, then Share > Add to Home Screen.

## Files

- `index.html` is the whole app. `sw.js` keeps it available offline; raise the number in `CACHE` when changing it.
- To add a source, add an entry to `SOURCES` in `index.html`. The site must allow downloads from other websites (CORS) and offer books that are free to share. The Internet Archive's general "Creative Commons" listing is not used, because many items there are mislabelled; modern books from it are picked one by one.
- `catalog.json`, `books/` and `covers/` are made by `tools/build_books.py` (English), then `tools/build_chinese.py` (Chinese).
- `simplified.json` and `traditional.json` are the script conversion tables, from [OpenCC](https://github.com/BYVoid/OpenCC) (Apache 2.0).
- `young-serif.woff` is the Young Serif font (see `font-licence.txt`).

## Books

Chinese texts are from [Project Gutenberg](https://www.gutenberg.org), [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry) (MIT) and [Chinese Wikisource](https://zh.wikisource.org). The English built-in editions are from [Standard Ebooks](https://standardebooks.org), which dedicates its work to the public domain (CC0). The texts are believed to be public domain in the United States; check the rules where you live.
