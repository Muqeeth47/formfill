from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from shutil import copyfile
import hashlib,json,base64
out=Path('dastavez')
out.mkdir(exist_ok=True)
assets=[Path(p) for p in 'index.html mark.svg portrait.svg desk.css files.js processing.js desk.js profile.js fields.js site.js'.split()]
for folder in ['vendor','fonts']:
    assets.extend(p for p in Path(folder).iterdir() if p.suffix in ['.txt','.js','.woff'])
archive=out/'Dastavez-Chrome.zip'
with ZipFile(archive,'w',ZIP_DEFLATED) as z:
    for p in [p for p in assets if p.name not in ['index.html','site.js','desk.js','profile.js']]+[Path(p) for p in 'manifest.json popup.html popup.css popup.js vault.js'.split()]:
        z.write(p,p.as_posix())
    z.writestr('INSTALL.txt','Extract this ZIP. In chrome://extensions enable Developer mode, choose Load unpacked and select this folder. Open a website, click the Dastavez toolbar icon and save your information under Details and Files. Use Backup to set a passphrase and export a recovery copy. Open Fill to review the site and selected fields. A website can immediately read any filled data. Dastavez never submits the form. Keep this folder in place.')
with ZipFile(archive) as z:
    assert z.testzip() is None
for p in assets:
    dest=out/p
    dest.parent.mkdir(exist_ok=True)
    copyfile(p,dest)
index=out/'index.html'
s=index.read_text(encoding='utf-8-sig')
start=s.index('<a class="key source"')
end=s.index('</a>',start)+4
s=s[:start]+'<a class="key source" download href="Dastavez-Chrome.zip"><img src="mark.svg" width="30" height="30" alt=""><span>Get Dastavez &darr;<small>Chrome ZIP &middot; Setup guide inside</small></span></a>'+s[end:]
index.write_text(s,encoding='utf-8')
files=[]
for p in [out/p for p in assets]+[archive]:
    b=p.read_bytes()
    files.append(dict(file=p.relative_to(out).as_posix(),size=len(b),sha=hashlib.sha1(b).hexdigest()))
Path('release.json').write_text(json.dumps(files))
print(len(files),archive.stat().st_size)
