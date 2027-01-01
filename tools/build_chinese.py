"""Build the Chinese books and their catalogue entries.

Usage: python3 -I tools/build_chinese.py TEXT_FOLDER POETRY_REPO
TEXT_FOLDER holds Project Gutenberg texts named <number>.txt.
POETRY_REPO is a clone of github.com/chinese-poetry/chinese-poetry.
"""
import html, json, re, subprocess, sys, zipfile
from pathlib import Path

SRC, POEMS, ROOT = Path(sys.argv[1]), sys.argv[2], Path(__file__).resolve().parent.parent
N = '一二三四五六七八九十百○〇零０廿卅\\d'
CH = re.compile(rf'^第\s?[{N}]{{1,6}}\s?[回卷章篇](?=[\s：:]|$|\S)|^(楔子|自?序|原序|題記|后記|緣起首回)')
ORD = re.compile(rf'^\S{{1,8}}第[{N}]+$')
END = '。！？」”』：…．）；!?'
def rx(p): return re.compile(p)
# number: (title, author, english, genres, summary, chapter pattern, sub-heading pattern)
T = {
 23950: ('三國演義', '羅貫中', 'Romance of the Three Kingdoms', ['Adventure', 'History'], '桃園結義到三分歸晉，權謀與忠義的百年大戲。', CH, None),
 23962: ('西遊記', '吳承恩', 'Journey to the West', ['Adventure', 'Fantasy', 'Comedy'], '孫悟空護送唐僧西天取經，一路降妖伏魔。', CH, None),
 23863: ('水滸傳（七十回本）', '施耐庵', 'Water Margin', ['Adventure', 'History'], '一百零八位好漢，被逼上梁山。', CH, None),
 24264: ('紅樓夢', '曹雪芹', 'Dream of the Red Chamber', ['Romance', 'Family'], '賈府由盛而衰，寶玉與黛玉的情緣成空。', CH, None),
 23910: ('封神演義', '許仲琳', 'Investiture of the Gods', ['Adventure', 'Fantasy'], '武王伐紂，闡截二教鬥法，姜子牙封神。', CH, None),
 23818: ('鏡花緣', '李汝珍', 'Flowers in the Mirror', ['Fantasy', 'Satire', 'Travel'], '唐敖出海，遊歷君子國、女兒國等奇境。', CH, None),
 23850: ('老殘遊記', '劉鶚', 'The Travels of Lao Can', ['Travel', 'Satire', 'Mystery'], '江湖郎中老殘行走山東，看盡官場與民間。', CH, None),
 25192: ('浮生六記', '沈復', 'Six Records of a Floating Life', ['Memoir', 'Romance'], '與芸娘布衣菜飯的一生，清淡而深情。', CH, None),
 23864: ('孫子兵法', '孫武', 'The Art of War', ['Philosophy', 'Nonfiction'], '兵者，國之大事。兩千五百年的戰略經典。', ORD, None),
 23839: ('論語', '孔子弟子', 'The Analects of Confucius', ['Philosophy'], '孔子與弟子的言行，儒家思想的根本。', ORD, None),
 23873: ('詩經', '佚名', 'The Book of Songs', ['Poetry'], '三百零五篇，中國詩歌的源頭。', rx(r'^(周南|召南|[邶鄘衛王鄭齊魏唐秦陳檜曹豳]風?|\S{2,6}之什|[周魯商]頌)$'), rx(r'^\d+\.\s*\S')),
 25288: ('山海經', '佚名', 'Classic of Mountains and Seas', ['Fantasy', 'Travel'], '奇山異海、神怪珍禽，上古的想像地圖。', rx(r'^\S{2,5}經$'), None),
 25362: ('搜神記', '干寶', 'In Search of the Supernatural', ['Horror', 'Fantasy', 'Shorts'], '晉人筆下的神仙鬼怪，志怪小說之祖。', CH, None),
 24047: ('世說新語', '劉義慶', 'A New Account of the Tales of the World', ['History', 'Comedy', 'Shorts'], '魏晉名士的機鋒與風流，三言兩語見性情。', ORD, None),
 23817: ('閱微草堂筆記', '紀昀', 'Notes of the Thatched Abode', ['Horror', 'Shorts'], '紀曉嵐晚年所記的狐鬼故事與人情事理。', CH, None),
 25225: ('古文觀止', '吳楚材、吳調侯', 'The Finest of Ancient Prose', ['Essays', 'History'], '從左傳到明代，歷代散文名篇的精選。', rx(r'^卷.{1,3}‧'), None),
 27582: ('喻世明言', '馮夢龍', 'Stories to Enlighten the World', ['Shorts', 'Romance'], '「三言」之一，宋明市井的悲歡離合。', CH, None),
 24141: ('警世通言', '馮夢龍', 'Stories to Caution the World', ['Shorts', 'Romance'], '「三言」之二，收白娘子、杜十娘等名篇。', CH, None),
 24239: ('醒世恆言', '馮夢龍', 'Stories to Awaken the World', ['Shorts', 'Romance'], '「三言」之三，賣油郎獨占花魁等四十篇。', CH, None),
 23835: ('隋唐演義', '褚人獲', 'Romance of Sui and Tang', ['Adventure', 'History'], '秦瓊、單雄信到明皇貴妃，隋唐英雄譜。', CH, None),
 25327: ('兒女英雄傳', '文康', 'The Gallant Maid', ['Adventure', 'Romance'], '俠女十三妹仗義救人的傳奇。', CH, None),
 25217: ('水滸後傳', '陳忱', 'Sequel to Water Margin', ['Adventure'], '梁山餘部再起，遠走海外建國。', CH, None),
 25559: ('中國小說史略', '魯迅', 'A Brief History of Chinese Fiction', ['Nonfiction', 'History'], '第一部系統的中國小說史。', CH, None),
 23876: ('徐霞客遊記', '徐弘祖', 'The Travel Diaries of Xu Xiake', ['Travel', 'Nonfiction'], '三十餘年踏遍名山大川的日記。', rx(r'^\S{2,12}日記\S{0,3}$'), None),
 25401: ('陶庵夢憶', '張岱', 'Dream Recollections of Tao An', ['Memoir', 'Essays'], '國破家亡之後，追憶晚明江南的繁華舊夢。', rx(r'^(?=.{2,16}$)[^，。、！？：；「」“”（）《》]+$'), None),
 27292: ('夢溪筆談', '沈括', 'Dream Pool Essays', ['Nonfiction', 'Science'], '天文、技藝、典故，北宋的百科筆記。', rx(rf'^卷[{N}]+\s'), None),
 25558: ('呻吟語', '呂坤', 'Groaning Words', ['Philosophy'], '明儒三十年的自省，談修身與處世。', rx(r'^(?=.{1,6}$)[^，。、！？：；「」“”（）《》]+$'), None),
 25245: ('子不語', '袁枚', 'What the Master Would Not Discuss', ['Horror', 'Comedy', 'Shorts'], '袁枚戲寫的怪力亂神，詭異又詼諧。', CH, rx(r'^(?=.{2,14}$)[^，。、！？：；「」“”（）]+$')),
 24226: ('史記', '司馬遷', 'Records of the Grand Historian', ['History', 'Nonfiction'], '上起黃帝，下至漢武，紀傳體史書之首。', rx(r'^史記\s+\S{2,16}$'), None),
 25521: ('玉梨魂', '徐枕亞', 'Jade Pear Spirit', ['Romance'], '民初轟動一時的哀情小說。', CH, None),
 24114: ('東坡志林', '蘇軾', "Dongpo's Forest of Jottings", ['Essays', 'Memoir'], '蘇東坡隨手記下的遊歷、夢境與趣談。', rx(rf'^卷[{N}]+$'), rx(r'^(?=.{2,14}$)[^，。、！？：；「」“”（）]+$')),
 24037: ('顏氏家訓', '顏之推', 'Family Instructions of the Yan Clan', ['Philosophy', 'Family'], '亂世中寫給子孫的立身治家之道。', ORD, None),
 25471: ('閒情偶寄', '李漁', 'Casual Expressions of Idle Feeling', ['Essays', 'Nonfiction'], '戲曲、園林、飲食、養生，李漁的生活美學。', rx(rf'^(\S{{2,8}}第[{N}]+|\S{{2,4}}部)$'), rx(r'^○\S')),
 27166: ('吶喊', '魯迅', 'Call to Arms', ['Shorts', 'Satire'], '狂人日記、孔乙己、阿Q正傳，現代文學的開端。', rx(r'^《?(《吶喊》自序|吶喊》?自序|自序|狂人日記|孔乙己|藥|明天|一件小事|頭髮的故事|風波|故鄉|阿[ＱQ]正傳|端午節|白光|兔和貓|鴨的喜劇|社戲)》?$'), None),
 25375: ('諧鐸', '沈起鳳', 'Humorous Bell', ['Comedy', 'Horror', 'Shorts'], '寓莊於諧的清代志怪短篇。', CH, rx(r'^(?=.{2,10}$)[^，。、！？：；「」“”（）]+$')),
}
squash = lambda s: re.sub(r'[\s\xa0\u3000]+', '\u3000', s.strip(' \t\xa0\u3000'))

def parse(num, pat, sub):
    s = (SRC / f'{num}.txt').read_text('utf-8-sig').replace('\r', '')
    s = re.sub(rf'(?<=[^\n])(第[{N}]+回\xa0{{2,}})', r'\n\1', s)  # headings run into the line before
    s = re.sub(rf'(?m)^([{N}]+回\s{{3,}})', r'第\1', s)
    a = re.search(r'\*\*\* ?START OF.*\n', s); z = re.search(r'\*\*\* ?END OF|End of (the )?Project', s)
    raw = s[a.end() if a else 0:z.start() if z else None].split('\n')
    full = [l for l in raw if l.strip(' \t\xa0\u3000')]
    lens = sorted(len(l) for l in full); wide = lens[int(len(lens) * .8)]
    marked = sum(bool(re.match(r'[\u3000\t]|\s{2,}|\xa0{2,}', l)) for l in full) < .7 * len(full) or wide > 60
    spaced = sum(not l.strip() for l in raw) > .8 * len(full)
    chapters, cur, para, prev, blank, want = [], None, [], '', False, False
    def flush():
        nonlocal para
        if para and cur: cur[1].append(('p', ''.join(para)))
        para = []
    for line in raw:
        t = line.strip(' \t\xa0\u3000')
        if not t: blank = True; continue
        if re.fullmatch(r'[-—=─_*＊]{4,}', t) or t.startswith('Produced by'): continue
        flat = squash(t); tight = re.sub(r'[\s\u3000\xa0]', '', t)
        ok = pat.match(flat) or (num == 25401 and pat.match(tight) and len(tight) <= 9)
        if ok and len(flat) <= 48 and not re.search(r'[。！？；，,”」]$', flat) and not (pat is CH and re.match(r'^(自?序|原序).{6,}', flat)):
            flush(); cur = [tight if num == 25401 else flat, []]; chapters.append(cur); want = bool(re.fullmatch(rf'第[{N}]+[卷回]', tight)); prev = ''; blank = False; continue
        if want and len(t) <= 24 and not re.search(r'[。！？，：]', t) and sub is None:
            cur[0] += '\u3000' + flat; want = False; continue
        want = False
        if cur is None: blank = False; continue
        if sub and sub.match(flat): flush(); cur[1].append(('h3', flat.lstrip('○'))); prev = ''; blank = False; continue
        indent = marked and bool(re.match(r'[\u3000\t]|\s{2,}|\xa0{2,}', line)); ended = prev[-1:] in END
        new = not para or indent or (wide > 60 and (ended or blank)) or (wide <= 60 and ended and (len(prev) < wide * .8 or (blank and not spaced)))
        if new: flush()
        para.append(re.sub(r'(?<=[^\x00-\x7f])\s+(?=[^\x00-\x7f])', '', t) if not re.match(r'^[\u3000]{3,}', line) else t); prev = t; blank = False
    flush()
    out = []
    for name, body in chapters:
        if sum(len(x) for k, x in body if k == 'p') < (12 if pat is not ORD or num == 23839 else 90): continue
        out.append((name, body))
    if num == 24037: out = out[next(i for i, c in enumerate(out) if c[0].endswith('序致第一')):]
    if num == 27166:
        order = '自序 狂人日記 孔乙己 藥 明天 一件小事 頭髮的故事 風波 故鄉 阿Q正傳 端午節 白光 兔和貓 鴨的喜劇 社戲'.split()
        out = sorted(out, key=lambda c: next((i for i, o in enumerate(order) if o in c[0]), 99))
    if num in (24264, 24037, 25471): out = [(n, [(k, re.sub(r'．', '。', t)) for k, t in b]) for n, b in out]
    return out

X = '<?xml version="1.0" encoding="utf-8"?>\n'
def epub(path, title, author, source, chapters):
    e = html.escape; H = f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh"><head><title>{e(title)}</title></head><body>'
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        z.writestr('mimetype', 'application/epub+zip', zipfile.ZIP_STORED)
        z.writestr('META-INF/container.xml', X + '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        r = range(len(chapters))
        z.writestr('b.opf', X + f'<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="u"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="u">{e(source)}</dc:identifier><dc:title>{e(title)}</dc:title><dc:creator>{e(author)}</dc:creator><dc:language>zh</dc:language><dc:source>{e(source)}</dc:source><meta property="dcterms:modified">2027-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' + ''.join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in r) + '</manifest><spine>' + ''.join(f'<itemref idref="c{i}"/>' for i in r) + '</spine></package>')
        z.writestr('nav.xhtml', X + H + '<nav epub:type="toc"><ol>' + ''.join(f'<li><a href="c{i}.xhtml">{e(c[0])}</a></li>' for i, c in enumerate(chapters)) + '</ol></nav></body></html>')
        for i, (name, body) in enumerate(chapters):
            z.writestr(f'c{i}.xhtml', X + H + f'<h2>{e(name)}</h2>' + ''.join(f'<{k}>' + e(t).replace('\n', '<br/>') + f'</{k}>' for k, t in body) + '</body></html>')

catalog = []
def add(id, title, author, en, genres, summary, source, chapters, section='classic'):
    epub(ROOT / 'books' / f'{id}.epub', title, author, source, chapters)
    chars = sum(len(re.findall(r'[\u3400-\u9fff]', t)) for _, b in chapters for k, t in b)
    catalog.append({'id': id, 'lang': 'zh', 'section': section, 'title': title, 'en': en, 'author': author, 'translator': '', 'genres': genres, 'subjects': [], 'summary': summary, 'about': '', 'words': chars, 'ease': 50, 'size': (ROOT / 'books' / f'{id}.epub').stat().st_size})
    print(title, len(chapters), '章', chars, '字', '｜', chapters[0][0][:24], '…', chapters[-1][0][:24], '| 段均', chars // max(1, sum(k == 'p' for _, b in chapters for k, _ in b)))

MODERN = {27166, 25559, 25521}
for num, (title, author, en, genres, summary, pat, sub) in T.items():
    add(f'zh-{num}', title, author, en, genres, summary, f'https://www.gutenberg.org/ebooks/{num}', parse(num, pat, sub), 'modern' if num in MODERN else 'classic')

def poems(path): return json.loads(subprocess.run(['git', '-C', POEMS, 'show', 'HEAD:' + path], capture_output=True, check=True).stdout)
SRCP = 'https://github.com/chinese-poetry/chinese-poetry'
tang = poems('蒙学/tangshisanbaishou.json')
add('zh-tang300', '唐詩三百首', '蘅塘退士 編', 'Three Hundred Tang Poems', ['Poetry'], '李白、杜甫、王維，唐詩最好的入門。', SRCP, [(g['type'], [x for p in g['content'] for x in (('h3', p['chapter'] + (' ' + p['subchapter'] if p.get('subchapter') else '') + '　' + (p['author'] or '')), ('p', '\n'.join(p['paragraphs'])))]) for g in tang['content']], 'poetry')
song = {}
for p in poems('宋词/宋词三百首.json'): song.setdefault(p['author'], []).append(p)
add('zh-song300', '宋詞三百首', '朱孝臧 編', 'Three Hundred Song Lyrics', ['Poetry'], '蘇軾、李清照、辛棄疾，按詞人編排。', SRCP, [(a, [x for p in ps for x in (('h3', p['rhythmic']), ('p', '\n'.join(p['paragraphs'])))]) for a, ps in sorted(song.items(), key=lambda k: -len(k[1]))], 'poetry')
add('zh-nalan', '納蘭詞', '納蘭性德', 'The Lyrics of Nalan Xingde', ['Poetry', 'Romance'], '人生若只如初見。清代第一詞人的深情。', SRCP, [(p['title'], [('p', '\n'.join(p['para']))]) for p in poems('纳兰性德/纳兰性德诗集.json')], 'poetry')
add('zh-chuci', '楚辭', '屈原 等', 'The Songs of Chu', ['Poetry'], '離騷、九歌、天問，浪漫詩歌的源頭。', SRCP, [((p['section'] + '　' if p['section'] != p['title'] else '') + p['title'], [('p', '\n'.join(p['content']))]) for p in poems('楚辞/chuci.json')], 'poetry')
def walk(c):
    for x in c:
        if isinstance(x, str): yield ('p', x)
        elif isinstance(x, dict):
            if x.get('chapter'): yield ('h3', x['chapter'])
            yield from walk(x.get('paragraphs') or x.get('content') or [])
kids = [(n, poems(f'蒙学/{f}.json')) for n, f in (('三字經', 'sanzijing-traditional'), ('千字文', 'qianziwen'), ('弟子規', 'dizigui'), ('增廣賢文', 'zengguangxianwen'), ('朱子家訓', 'zhuzijiaxun'))]
add('zh-mengxue', '蒙學五種', '王應麟 等', 'Five Childhood Classics', ['Children', 'Philosophy'], '三字經、千字文、弟子規、增廣賢文、朱子家訓。', SRCP, [(n, list(walk(d.get('paragraphs') or d.get('content')))) for n, d in kids])
y = poems('蒙学/youxueqionglin.json')
add('zh-youxue', '幼學瓊林', '程登吉', 'Treasury of Knowledge for the Young', ['Children', 'Nonfiction'], '典故成語的小百科：讀了幼學走天下。', SRCP, [(c['title'] + ('　' + x['chapter'] if x.get('chapter') else ''), list(walk(x['paragraphs']))) for c in y['content'] for x in c['content']])
# Books fetched from Chinese Wikisource when the reader taps Get: page, title, author, translator, original author, English, genres, summary, characters, section, follow links
LIVE = [l.split('|') for l in """
死魂靈|死魂靈|果戈理|魯迅|Nikolai Gogol|Dead Souls|Satire|騙子收購死去農奴的名冊，俄國地主百態。|260000|world|
巴黎茶花女遺事|巴黎茶花女遺事|小仲馬|林紓、王壽昌|Alexandre Dumas|The Lady of the Camellias|Romance|林紓成名譯作，文言寫盡茶花女的深情。|53000|world|
黑奴籲天錄|黑奴籲天錄|斯托夫人|林紓、魏易|Harriet Beecher Stowe|Uncle Tom's Cabin|History,Family|湯姆叔叔的小屋，影響晚清一代人的譯本。|64000|world|
續俠隱記|續俠隱記|大仲馬|伍光建|Alexandre Dumas|Twenty Years After|Adventure,History|三劍客二十年後重聚，白話譯筆痛快。|350000|world|
俠隱記|俠隱記（選回）|大仲馬|伍光建|Alexandre Dumas|The Three Musketeers (selected chapters)|Adventure,History|三劍客的開場，目前收錄十餘回。|60000|world|
漢姆萊脫|漢姆萊脫|莎士比亞|朱生豪|William Shakespeare|Hamlet|Drama|生存還是毀滅。朱生豪的經典譯筆。|60000|world|
暴風雨|暴風雨|莎士比亞|朱生豪|William Shakespeare|The Tempest|Drama,Fantasy|荒島上的魔法與寬恕。|35000|world|
莎士比亞戲劇全集 (朱生豪)/仲夏夜之夢|仲夏夜之夢|莎士比亞|朱生豪|William Shakespeare|A Midsummer Night's Dream|Drama,Comedy|森林一夜，情人與精靈的錯亂喜劇。|35000|world|
月界旅行|月界旅行|凡爾納|魯迅|Jules Verne|From the Earth to the Moon|Science Fiction,Adventure|用大炮把人送上月球，魯迅早年譯作。|49000|world|
慘世界|慘世界|雨果|蘇曼殊、陳獨秀|Victor Hugo|Les Misérables (free adaptation)|Adventure,Satire|據悲慘世界改寫，譯者自創了一位俠客。|49000|world|
渦堤孩|渦堤孩|福溝|徐志摩|Friedrich de la Motte Fouqué|Undine|Fantasy,Romance|水妖與騎士的愛情童話，徐志摩譯。|46000|world|
伊索寓言 (林紓)|伊索寓言|伊索|林紓|Aesop|Aesop's Fables|Shorts,Children|龜兔賽跑的文言版，附林紓的按語。|40000|world|
俄羅斯的童話|俄羅斯的童話|高爾基|魯迅|Maxim Gorky|Russian Fairy Tales|Satire,Shorts|說是童話，實為辛辣的諷刺。|40000|world|
新庵諧譯|新庵諧譯|佚名|周桂笙||Tales from Abroad|Shorts,Children|晚清最早的外國童話與故事選譯。|45000|world|
天演論|天演論|赫胥黎|嚴復|Thomas Henry Huxley|Evolution and Ethics|Philosophy,Science|物競天擇，適者生存：震動中國的一本書。|60000|world|
群己權界論|群己權界論|穆勒|嚴復|John Stuart Mill|On Liberty|Philosophy|論自由的第一個中文譯本。|43000|world|
原富|原富|亞當·斯密|嚴復|Adam Smith|The Wealth of Nations|Nonfiction,Philosophy|國富論的首個中譯，附嚴復按語。|230000|world|
聖經 (和合本)|聖經（和合本）|佚名|和合本譯委會||The Bible (Chinese Union Version)|Spirituality|流傳最廣的中文聖經譯本。|930000|world|
彷徨|彷徨|魯迅|||Wandering|Shorts|祝福、傷逝、在酒樓上等十一篇。|80000|modern|1
朝花夕拾|朝花夕拾|魯迅|||Dawn Blossoms Plucked at Dusk|Memoir,Essays|百草園、藤野先生，溫情的回憶散文。|50000|modern|1
故事新編|故事新編|魯迅|||Old Tales Retold|Shorts,Satire,Fantasy|嫦娥、大禹、老子，神話重寫。|60000|modern|1
野艸|野草|魯迅|||Wild Grass|Poetry,Essays|魯迅最私密的散文詩。|25000|modern|1
呼蘭河傳|呼蘭河傳|蕭紅|||Tales of Hulan River|Memoir,Family|東北小城的童年，美麗而寂寞。|98000|modern|
生死場|生死場|蕭紅|||The Field of Life and Death|Family,History|北方農民的生與死。|53000|modern|
沉淪 (郁達夫)|沉淪|郁達夫|||Sinking|Shorts|留日青年的苦悶與自白。|20000|modern|
歐遊雜記|歐遊雜記|朱自清|||Travels in Europe|Travel,Essays|威尼斯、羅馬、巴黎，朱自清寫歐洲。|48000|modern|
倫敦雜記|倫敦雜記|朱自清|||Notes on London|Travel,Essays|書店、公園、吃的，三十年代的倫敦。|31000|modern|
海濱故人|海濱故人|廬隱|||Old Friends by the Sea|Shorts,Romance|五個女學生的友情與離散。|34000|modern|
斷鴻零雁記|斷鴻零雁記|蘇曼殊|||The Lone Swan|Romance,Memoir|僧人尋母赴日，情與佛之間。|32000|modern|
聊齋志異|聊齋志異|蒲松齡|||Strange Tales from a Chinese Studio|Horror,Romance,Shorts|狐鬼花妖比人更有情。|480000|classic|
儒林外史|儒林外史|吳敬梓|||The Scholars|Satire|科舉場上的眾生相，諷刺小說的高峰。|330000|classic|
東周列國志|東周列國志|馮夢龍|||Chronicles of the Eastern Zhou Kingdoms|History,Adventure|春秋戰國五百年，處處是典故。|700000|classic|
三俠五義|三俠五義|石玉崑|||The Three Heroes and Five Gallants|Mystery,Adventure|包公斷案，展昭與白玉堂。|510000|classic|
初刻拍案驚奇|初刻拍案驚奇|凌濛初|||Slapping the Table in Amazement|Shorts,Mystery|四十個出人意料的市井故事。|400000|classic|
官場現形記|官場現形記|李伯元|||Officialdom Unmasked|Satire|晚清官場百醜圖。|650000|classic|
二十年目睹之怪現狀|二十年目睹之怪現狀|吳趼人|||Bizarre Happenings of Two Decades|Satire|九死一生所見的騙局與荒唐。|550000|classic|
孽海花|孽海花|曾樸|||Flower in a Sea of Sin|History,Romance|狀元與名妓，晚清三十年風雲。|250000|classic|
海上花列傳|海上花列傳|韓邦慶|||The Sing-song Girls of Shanghai|Romance|張愛玲推崇的吳語小說，寫上海歡場。|320000|classic|
濟公全傳|濟公全傳|郭小亭|||The Complete Tales of Lord Ji|Comedy,Fantasy|瘋和尚濟顛，嬉笑救人。|700000|classic|
牡丹亭|牡丹亭|湯顯祖|||The Peony Pavilion|Drama,Romance|情不知所起，一往而深。|100000|classic|
西廂記|西廂記|王實甫|||Romance of the Western Chamber|Drama,Romance|張生與鶯鶯，願有情人終成眷屬。|49000|classic|
莊子|莊子|莊周|||Zhuangzi|Philosophy|逍遙遊、齊物論，想像奔放的哲思。|80000|classic|
孟子|孟子|孟軻|||Mencius|Philosophy|民為貴，社稷次之，君為輕。|45000|classic|
菜根譚|菜根譚|洪應明|||Vegetable Roots Discourse|Philosophy,Shorts|寵辱不驚，閒看庭前花開花落。|17000|classic|
隨園食單|隨園食單|袁枚|||Recipes from the Garden of Contentment|Nonfiction,Essays|清代才子的美食筆記與廚房戒律。|32000|classic|
茶經|茶經|陸羽|||The Classic of Tea|Nonfiction|世界第一部茶書。|20000|classic|
人間詞話|人間詞話|王國維|||Remarks on Ci Poetry|Essays,Poetry|人生三境界，以境界論詞。|34000|poetry|
""".strip().split('\n')]
PAGES = {'彷徨': '祝福|在酒樓上|幸福的家庭|肥皂|長明燈|示衆|高老夫子|孤獨者|傷逝 (魯迅)|弟兄|離婚'.split('|'),
    '朝花夕拾': '朝花夕拾/小引|狗·猫·鼠|阿長與《山海經》|二十四孝圖|五猖會|无常|從百草園到三味書屋|父亲的病|琐记|藤野先生|范愛農|朝花夕拾/後記'.split('|')}
for page, title, author, tr, by, en, g, summary, n, section, links in LIVE:
    catalog.append({'id': 'ws:zh:' + page, 'lang': 'zh', 'section': section, 'title': title, 'en': en, 'author': author, 'translator': tr, 'by': by, 'genres': g.split(','), 'subjects': [], 'summary': summary, 'about': '', 'words': int(n), 'ease': 50, 'page': page, 'links': int(links or 0), **({'pages': PAGES[page]} if page in PAGES else {})})
path = ROOT / 'catalog.json'
english = [b for b in json.loads(path.read_text('utf-8')) if b.get('lang') != 'zh' or b.get('src')]
path.write_text(json.dumps(english + catalog, ensure_ascii=False, indent=0), 'utf-8')
print(len(english), 'English,', len(catalog), 'Chinese')
