"""Compilatore finto per le prove della compilazione vera (PIANO-COMPILAZIONE.md).
Nella pagina mette window.tavoloDesktop come farà l'app per PC; ogni compile passa da qui (expose_function):
- se in fixtures/compile/ c'è già la risposta per quel testo (sha1 del .tex e dei nomi dei file), si usa quella;
- altrimenti, se c'è pdflatex, si compila davvero (stesse regole della fase A2) e la risposta si salva;
- altrimenti la compilazione fallisce con un messaggio che dice di rigenerare le risposte dove c'è LaTeX.
Così le prove girano anche su GitHub senza LaTeX. Nei log e nei .synctex salvati la cartella di casa diventa «~».
Con TAVOLO_PDFLATEX=1 le risposte preparate si ignorano e si compila sempre con pdflatex (le prove pdflatex su GitHub):
così si controlla che il frontend vada d'accordo con il LaTeX vero, non solo con le risposte salvate."""
import base64, gzip, hashlib, json, os, pathlib, shutil, subprocess, tempfile

FIX = pathlib.Path(__file__).parent / 'fixtures' / 'compile'
CALLS = []
REAL = os.environ.get('TAVOLO_PDFLATEX')=='1'
DELAY = [0]      # millisecondi di attesa in più per ogni compilazione (per vedere «in compilazione»)

INIT = """
window.tavoloDesktop = {
  info: async () => ({version:'prove', engine:{path:'pdflatex', version:'pdfTeX (prove)'}}),
  compile: async (req) => {
    const files = req.files.map(f => [f.name, typeof f.data==='string' ? btoa(unescape(encodeURIComponent(f.data))) : btoa(String.fromCharCode(...f.data))]);
    const r = JSON.parse(await window.__tavoloCompile(req.tex, JSON.stringify(files), req.passes||1, req.job||'frame'));
    if (r.delay) await new Promise(res=>setTimeout(res, r.delay));
    const pdf = r.pdf ? Uint8Array.from(atob(r.pdf), c=>c.charCodeAt(0)) : null;
    return {ok:r.ok, pdf, synctex:r.synctex, log:r.log};
  }
};
"""

def key(tex, files, passes=1):
    h = hashlib.sha1(tex.encode())
    if passes > 1: h.update(b'\0passes=%d' % passes)
    for name, _ in files: h.update(b'\0' + name.encode())
    return h.hexdigest()[:16]

def clean(t):
    return t.replace(str(pathlib.Path.home()), '~')

def real_compile(tex, files, passes=1):
    exe = shutil.which('pdflatex')
    if not exe: return None
    with tempfile.TemporaryDirectory(prefix='tavolo-') as d:
        d = pathlib.Path(d)
        (d / 'main.tex').write_text(tex, encoding='utf-8')
        for name, b64 in files:
            f = d / name; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(base64.b64decode(b64))
        env = {**os.environ, 'openin_any': 'p', 'openout_any': 'p'}
        for _ in range(passes):
            try:
                subprocess.run([exe, '-interaction=nonstopmode', '-halt-on-error', '-synctex=1', '-no-shell-escape', 'main.tex'],
                               cwd=d, env=env, capture_output=True, timeout=180)
            except subprocess.TimeoutExpired:
                break
            if not (d / 'main.pdf').exists(): break
        log = (d / 'main.log').read_text(encoding='latin-1') if (d / 'main.log').exists() else ''
        pdf = (d / 'main.pdf').read_bytes() if (d / 'main.pdf').exists() else None
        sync = gzip.decompress((d / 'main.synctex.gz').read_bytes()).decode('utf-8', 'replace') if (d / 'main.synctex.gz').exists() else None
        # sul .synctex la cartella temporanea diventa «.», come nel file che vede il frontend
        if sync: sync = sync.replace(str(d.resolve()) + '/', './').replace(str(d) + '/', './')
        return {'ok': pdf is not None, 'pdf': base64.b64encode(pdf).decode() if pdf else None,
                'synctex': clean(sync) if sync else None, 'log': clean(log.replace(str(d.resolve()), '.').replace(str(d), '.'))}

async def install(ctx):
    """da passare a open_app(setup=…): il ponte verso questo modulo, prima che la pagina si apra."""
    async def compile_(tex, files_json, passes=1, job='frame'):
        files = json.loads(files_json)
        k = key(tex, files, passes); CALLS.append({'tex': tex, 'files': [n for n, _ in files], 'key': k, 'passes': passes, 'job': job})
        f = FIX / (k + '.json')
        if f.exists() and not REAL:
            r = json.loads(f.read_text())
        else:
            r = real_compile(tex, files, passes)
            if r is None:
                r = {'ok': False, 'pdf': None, 'synctex': None, 'log': f'! Risposta preparata mancante ({k}): rigenera le prove dove c\'è pdflatex.\nl.1 x'}
            elif not REAL:
                FIX.mkdir(parents=True, exist_ok=True); f.write_text(json.dumps(r))
        return json.dumps({**r, 'delay': DELAY[0]})
    await ctx.expose_function('__tavoloCompile', compile_)
