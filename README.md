# Carry-On

A personal ebook reader for the iPhone Home Screen that works offline.

- **中文:** 88 Chinese books: classics, modern writers, poetry, and world classics in Chinese translation (林紓, 魯迅, 朱生豪, 嚴復 and others). Every Chinese book can be read in 简体 or 繁體.
- **Get:** Of the built-in picks, 168 books are stored in this repository, so they always work. The other 47 are fetched from Chinese Wikisource.
- **Adding things:** the Add page is the one way in. Paste a blog, video or web page link, type a title to search free libraries, or pick an ebook or video file from the phone.
- **Search online:** type a title in Add, then tap Search books. It searches the 265 built-in picks and these free libraries, with a button for more results. Simplified searches also find traditional titles. You can also paste a Gutenberg, Internet Archive or Wikisource link.
- **Blogs and web pages:** Add, then paste a link and tap Get the text. Lists every post, searches as you type (titles at once, then inside the posts), filters by topic and year, and saves the chosen posts as one clean book. `blog.js` has one source per kind of site: Blogger and WordPress are read as data, so thousands of posts take seconds; other sites are read through their list pages and site map, several pages at a time, within Jina Reader's free limit of about 20 pages a minute.
- **Videos:** type a title in Add, then tap Search videos. Finds free films, lectures and clips on Internet Archive (curated collections only), PeerTube sites, NASA and Wikimedia Commons, and keeps them on the phone for offline viewing. You can add your own MP4 or MOV files and SRT or VTT subtitles. The code is in `video.js`; edit `TUBES` there to change sites. Sites that forbid downloads, such as YouTube and Netflix, are not supported.
- **Video behind a play button:** Add, then paste a link and tap Get the video. Looks through a public page for its video file or HLS stream; `stream.js` joins stream pieces into one MP4 on the phone. Encrypted, login-only and live videos are refused, and it only works where the site allows other apps to fetch the file.
- **Videos that load only after a tap:** the app gives you a small Safari bookmark (`finder` in `video.js`). Press play, tap the bookmark, copy the address and paste it in Carry-On. It sends nothing anywhere and skips copy-protected video.
- **Thumbnails:** a video's options let you replace its scene with an emoji, a few letters or an icon. Edit `EMOJI`, `ICONS` and `TINTS` in `video.js` to change the choices.
- **Storage:** the ⋯ menu in Library lists everything saved by size, with delete buttons.
- **Library:** `library.js` draws a short home page with one shelf per kind, filters, search, and automatic series. It also tidies video names (`JUNK`, `SITE`) and picks thumbnails from titles (`HINTS`).
- **Highlights:** while watching a saved MP4 or MOV, mark the start and end of each good part. The marked parts are cut out without quality loss and collected, from as many videos as you like, into a highlights video that plays them back to back. The parts do not need the originals, so those can be deleted.
- **Compact view:** Library ⋯ → View shows one short line per item, so more fits on the screen.
- **Versions and updates:** Library ⋯ shows the version, what is new, and a button to check for updates. An update is downloaded whole in the background, each file checked against its fingerprint in `sw.js`, and used from the next start (or after Restart), so files from two versions are never mixed.
- **Releasing:** add the new version at the top of `version.js`, run `node tools/release.mjs`, run `node --test`, then push. Without the release step phones refuse the update and keep the version they have.
- **Stream files from other apps:** Add, then Video file also takes raw MPEG-TS and fragmented MP4, whatever the file is called, and rebuilds them as an ordinary MP4 without re-encoding (`rebuilt` in `video.js`).
- **Your books:** rename a book from its options. Contents has a search box for the text of the whole book.

  | Source | What it has | How the app reads it |
  |---|---|---|
  | SCP, Backrooms, Wanderers' Library | Community horror and fantasy, CC BY-SA 3.0 | The Crom story index |
  | Wikivoyage, Wikipedia | Travel guides and long articles, CC BY-SA 4.0 | Their public APIs |
  | Global Voices | Reporting by local writers, CC BY 3.0 | Its public API |
  | Standard Ebooks | Proofread English classics | GitHub |
  | Project Gutenberg | Tens of thousands of classics | The Internet Archive's copy; Gutenberg's own site blocks apps |
  | Internet Archive | Library scans from before 1930 | Its public search and download service |
  | Wikisource | Free texts in many languages | Its public API |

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
