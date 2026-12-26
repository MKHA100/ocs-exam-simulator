#!/usr/bin/env python3
"""Load official CIMA OCS papers into the simulator.

    load_paper.py list                       what can be loaded, what is loaded
    load_paper.py install all                every variant of every pack (about 220 MB)
    load_paper.py install 2026b 3            May/Aug 2026 pack, variant 3
    load_paper.py install 2026b all          every variant in the pack
    load_paper.py install 2026b 3 --pdf X    use a copy of the pack you already have
    load_paper.py demo                       the short built-in demo paper (no download)
    load_paper.py check papers/my-mock       validate a hand-made paper
    load_paper.py page FILE.pdf 41 out.png   export one screen, for mapping a new pack

The PDF is downloaded from CIMA to this computer. Nothing from it is in this repository.
"""
import argparse, hashlib, json, os, shutil, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAPERS = os.path.join(ROOT, 'papers')


def catalog():
    with open(os.path.join(ROOT, 'catalog', 'packs.json'), encoding='utf-8') as f:
        return json.load(f)


def mupdf():
    try:
        import pymupdf
        return pymupdf
    except ImportError:
        sys.exit('pymupdf is missing. Create the project venv first:\n'
                 '  python3 -m venv .venv\n'
                 '  .venv/bin/python -m pip install -r requirements.txt\n'
                 'then run this script with .venv/bin/python (Windows: .venv\\Scripts\\python).')


def screen(doc, page):
    """A page as the original screenshot. Crop boxes in the catalog are pixels in this image."""
    pm = mupdf()
    big = [i for i in doc[page - 1].get_images() if i[2] > 500]
    if len(big) != 1:
        return doc[page - 1].get_pixmap(dpi=96)
    pix = pm.Pixmap(doc, big[0][0])
    if pix.n > 3 or pix.alpha:
        pix = pm.Pixmap(pm.csRGB, pix)
    return pix


def crop(doc, page, box, out, native_width):
    """Save a crop; return the width in CSS pixels it had on the exam screen."""
    pm = mupdf()
    src = screen(doc, page)
    rect = pm.IRect(box) & src.irect
    dst = pm.Pixmap(src.colorspace, rect, False)
    dst.copy(src, rect)
    dst.set_origin(0, 0)
    dst.save(out)
    return round(rect.width * native_width / src.width)


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def get_pdf(pack, given, force):
    path = os.path.join(PAPERS, pack['id'], 'pack.pdf')
    if given:
        path = os.path.abspath(os.path.expanduser(given))
    else:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            print(f"Downloading {pack['title']} from CIMA ({pack['bytes'] >> 20} MB)...")
            try:
                req = urllib.request.Request(pack['url'], headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=60) as r, open(path + '.part', 'wb') as f:
                    shutil.copyfileobj(r, f)
                os.replace(path + '.part', path)
            except OSError as e:
                sys.exit(f"Download failed: {e}\nDownload the pack by hand from {pack['hub']}\n"
                         'and run again with --pdf FILE.')
    if sha(path) != pack['sha256']:
        msg = 'This PDF is not the edition the page map was made for, so crops may be wrong.'
        if not force:
            sys.exit(msg + '\nRun again with --force, then check every screen by eye.')
        print('WARNING: ' + msg)
    return path


def write_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1, ensure_ascii=False)


def install(a):
    packs = {p['id']: p for p in catalog()}
    if a.pack == 'all':
        if a.pdf:
            sys.exit('--pdf works with one pack at a time.')
        failed = []
        for pack in packs.values():
            try:
                install_pack(pack, a)
            except SystemExit as e:
                print(e)
                failed.append(pack['id'])
        if failed:
            sys.exit(f"\nNot loaded: {', '.join(failed)}. The other packs are ready.")
        return
    if a.pack not in packs:
        sys.exit(f"Unknown pack '{a.pack}'. Known: all, {', '.join(packs)}")
    install_pack(packs[a.pack], a)


def install_pack(pack, a):
    count = len(pack['variants'])
    if a.variant == 'all':
        numbers = range(1, count + 1)
    elif a.variant.isdigit() and 1 <= int(a.variant) <= count:
        numbers = [int(a.variant)]
    else:
        sys.exit(f"{pack['title']} has variants 1 to {count} (or 'all').")

    doc = mupdf().open(get_pdf(pack, a.pdf, a.force))
    shared = os.path.join(PAPERS, pack['id'])
    pre = os.path.join(shared, 'preseen')
    os.makedirs(pre, exist_ok=True)
    preseen = []
    for n, page in enumerate(range(pack['preseen'][0], pack['preseen'][1] + 1), 1):
        name = f'{n:02}.png'
        if not os.path.exists(os.path.join(pre, name)):
            doc[page - 1].get_pixmap(dpi=130).save(os.path.join(pre, name))
        preseen.append(f"../{pack['id']}/preseen/{name}")
    pdf = os.path.join(shared, 'pack.pdf')
    if os.path.abspath(doc.name) != pdf:
        shutil.copyfile(doc.name, pdf)

    for num in numbers:
        v = pack['variants'][num - 1]
        pid = f"{pack['id']}-v{num}"
        out = os.path.join(PAPERS, pid)
        os.makedirs(out, exist_ok=True)
        tasks = []
        for t, task in enumerate(v['tasks'], 1):
            def cut(part, name, native):
                w = crop(doc, part['page'], part['box'], os.path.join(out, name), native)
                return {'image': name, 'width': w}
            # Exhibit windows were captured at 921 px wide; pilot-pack exhibits fill the 1024 px screen.
            ex_native = 1024 if pack['id'] == 'pilot' else 921
            tasks.append({
                'minutes': 45,
                'weights': task['weights'],
                'question': cut(task['question'], f't{t}-question.png', 1024),
                'prompt': cut(task['prompt'], f't{t}-prompt.png', 1024) if task['prompt'] else None,
                'exhibits': [{'tab': e['tab'], **cut(e, f't{t}-exhibit{n}.png', ex_native)}
                             for n, e in enumerate(task['exhibits'], 1)],
            })
        write_json(os.path.join(out, 'paper.json'), {
            'id': pid,
            'title': f"{pack['title']}, Variant {num}",
            'company': pack['company'],
            'source': pack['hub'],
            'preseen': preseen,
            'tasks': tasks,
            'review': {'pdf': f"../{pack['id']}/pack.pdf", 'answers': v['answers'],
                       'marking': v['marking'], 'examiner': pack['examiner']},
        })
        problems = validate(out)
        print(f"{'PROBLEM' if problems else 'Ready'}: {pid}  {pack['title']}, Variant {num}")
        for p in problems:
            print('   ' + p)


def validate(folder):
    try:
        with open(os.path.join(folder, 'paper.json'), encoding='utf-8') as f:
            p = json.load(f)
    except (OSError, ValueError) as e:
        return [f'paper.json: {e}']
    bad = []
    if p.get('id') != os.path.basename(os.path.normpath(folder)):
        bad.append('id must equal the folder name')
    if not p.get('title'):
        bad.append('title is missing')

    def content(c, where):
        if not isinstance(c, dict) or not (c.get('html') or c.get('image')):
            bad.append(f'{where}: needs "html" or "image"')
        elif c.get('image') and not os.path.exists(os.path.join(folder, c['image'])):
            bad.append(f"{where}: file not found: {c['image']}")
    for page in p.get('preseen') or []:
        content(page if isinstance(page, dict) else {'image': page}, 'preseen')
    if not p.get('tasks'):
        bad.append('tasks is empty')
    for n, t in enumerate(p.get('tasks') or [], 1):
        if not isinstance(t.get('minutes'), (int, float)) or t['minutes'] <= 0:
            bad.append(f'task {n}: minutes must be a positive number')
        if sum(t.get('weights') or [0]) != 100:
            bad.append(f"task {n}: weights add up to {sum(t.get('weights') or [0])}, not 100")
        content(t.get('question'), f'task {n} question')
        if t.get('prompt'):
            content(t['prompt'], f'task {n} prompt')
        for e in t.get('exhibits') or []:
            content(e, f"task {n} exhibit {e.get('tab')}")
            if not e.get('tab'):
                bad.append(f'task {n}: an exhibit has no tab name')
    return bad


def show(a):
    for p in catalog():
        loaded = [str(n) for n in range(1, len(p['variants']) + 1)
                  if os.path.exists(os.path.join(PAPERS, f"{p['id']}-v{n}", 'paper.json'))]
        print(f"{p['id']:6} {p['title']:22} {p['company']:28} variants 1-{len(p['variants'])}"
              f"   loaded: {', '.join(loaded) or 'none'}")


def demo(a):
    out = os.path.join(PAPERS, 'demo')
    shutil.copytree(os.path.join(ROOT, 'examples', 'demo'), out, dirs_exist_ok=True)
    print('\n'.join(validate(out)) or 'Ready: demo')


def check(a):
    problems = validate(a.folder)
    print('\n'.join(problems) or 'OK')
    sys.exit(bool(problems))


def page(a):
    pix = screen(mupdf().open(a.pdf), a.number)
    pix.save(a.out)
    print(f'{a.out}: {pix.width} x {pix.height} px')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(required=True)
    sub.add_parser('list').set_defaults(run=show)
    s = sub.add_parser('install')
    s.add_argument('pack')
    s.add_argument('variant', nargs='?', default='all')
    s.add_argument('--pdf')
    s.add_argument('--force', action='store_true')
    s.set_defaults(run=install)
    sub.add_parser('demo').set_defaults(run=demo)
    s = sub.add_parser('check')
    s.add_argument('folder')
    s.set_defaults(run=check)
    s = sub.add_parser('page')
    s.add_argument('pdf')
    s.add_argument('number', type=int)
    s.add_argument('out')
    s.set_defaults(run=page)
    args = ap.parse_args()
    args.run(args)
