"""Build the static site and byte-stable browser archives from tracked inputs."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, json

out=Path('dastavez')
out.mkdir(exist_ok=True)
shared='desk.css files.js processing.js fields.js mark.svg portrait.svg'.split()
for folder in ['vendor','fonts']:
    shared.extend(p.as_posix() for p in Path(folder).iterdir() if p.suffix in ['.txt','.js','.woff'])
popup='popup.css popup.js crop.js catalog.js portable.js vault.js'.split()
extension=shared+popup+['popup.html','background.js']+[p.as_posix() for p in Path('icons').glob('*.png')]
site=shared+popup+' index.html site.css screen-fill.png screen-crop.png desk.js profile.js play.js site.js privacy.html'.split()

def content(name):
    path=Path(name)
    if path.suffix in ['.png','.woff']:
        return path.read_bytes()
    return path.read_text(encoding='utf-8-sig').encode('utf-8')

def package(browser):
    manifest=json.loads(content('manifest.json'))
    if browser=='Firefox':
        manifest['background']={'scripts':['background.js']}
        manifest['browser_specific_settings']={'gecko':{
            'id':'dastavez@wedevit.in','strict_min_version':'140.0',
            'data_collection_permissions':{'required':['personallyIdentifyingInfo','financialAndPaymentInfo']}}}
        setup='Temporary desktop Firefox test. Extract the ZIP. Visit about:debugging#/runtime/this-firefox and choose Load Temporary Add-on. Select manifest.json. Back up before restart.'
    else:
        setup='Extract into a permanent folder. Open chrome://extensions or edge://extensions. Enable Developer mode and choose Load unpacked. Select this folder.'
    entries={name:content(name) for name in extension}
    entries['manifest.json']=json.dumps(manifest,sort_keys=True,indent=2).encode()
    entries['INSTALL.txt']=(setup+' Open Dastavez on a form with its toolbar button, Alt+Shift+F or by right-clicking a text box. Save only the answers you want in Details. Add documents in Files. Use Backup for encryption and recovery. Check the destination under Fill. Sites can read filled data immediately. Dastavez never submits the form.').encode()
    archive=out/('Dastavez-'+browser+'.zip')
    with ZipFile(archive,'w') as z:
        for name,payload in sorted(entries.items()):
            info=ZipInfo(name,date_time=(1980,1,1,0,0,0))
            info.create_system=3
            info.external_attr=0o100644<<16
            z.writestr(info,payload,compress_type=ZIP_DEFLATED,compresslevel=9)
    with ZipFile(archive) as z:
        assert z.testzip() is None
        assert all(z.read(k)==v for k,v in entries.items())
    print(archive,hashlib.sha256(archive.read_bytes()).hexdigest())
    return archive.name

for name in site:
    dest=out/name
    dest.parent.mkdir(exist_ok=True)
    dest.write_bytes(content(name))
web=content('popup.html').decode().replace('<title>Dastavez</title>', '''<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'; img-src 'self' data: blob:; font-src 'self' data: blob:; form-action 'none'; base-uri 'none'">
<title>Dastavez | Web vault</title>''')
(out/'vault.html').write_bytes(web.encode())
site.extend(['vault.html',package('Chrome'),package('Firefox')])
files=[]
for name in sorted(site):
    b=(out/name).read_bytes()
    files.append(dict(file=name,size=len(b),sha=hashlib.sha1(b).hexdigest()))
Path('release.json').write_text(json.dumps(files))
