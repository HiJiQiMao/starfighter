"""Exercise the real download in both the optimized site and an offline classroom copy."""
import argparse
import functools
import http.server
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
entry=root/'星穹战机 3.0.html'
version=json.loads((root/'package.json').read_text('utf8'))['version']
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--browser',default='chrome',choices=('chrome','msedge'))
args=parser.parse_args()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def check(browser,url,folder,web):
    page=browser.new_page(offline=not web,accept_downloads=True,viewport={'width':1366,'height':768})
    errors=[]
    page.set_default_timeout(12000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(url)
    at=page.locator
    assert at('#brand small').inner_text()==version
    assert at('#offlineCopy').is_visible()==web
    if web:
        for w,h in [(320,568),(390,844),(568,320),(844,390),(1024,600),(1366,768)]:
            page.set_viewport_size({'width':w,'height':h})
            page.wait_for_timeout(80)
            blocked=page.evaluate('''()=>[...document.querySelectorAll('#offlineCopy,#tools button,#home button')].filter(b=>{
             const r=b.getBoundingClientRect();if(!r.width || !r.height)return false;
             return !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
            }).map(b=>b.id||b.className)''')
            assert not blocked,(w,h,blocked)
            if w in [320,1366]: page.screenshot(path=folder/f'web-{w}.jpg',quality=90)
        # A stale web template must never be offered under the current release number.
        def stale(route):
            route.fulfill(status=200,content_type='text/html',body='<meta name="nova-version" content="2.0.0">')
        page.route('**/*.html?*',stale)
        at('#offlineCopy').click()
        at('#fallbackMsg').wait_for()
        assert '版本不一致' in at('#fallbackMsg').inner_text()
        page.unroute('**/*.html?*',stale)
    at('#bankBtn').click();at('#modalActions .gold').click()
    marker='仅供本页测试的私有题目'
    at('#fileBank').set_input_files({'name':'私有章节.csv','mimeType':'text/csv','buffer':f'题目,答案,干扰项\n{marker},一,二'.encode('utf8')})
    page.wait_for_function("document.querySelector('#checkImport').innerText.includes('可用 1 题')")
    at('#modalActions .gold').click();assert '私有章节' in at('#activeBank').inner_text()
    if not web: at('#guide').click()
    with page.expect_download() as event:
        at('#offlineCopy' if web else '#guideDownload').click()
    assert event.value.suggested_filename==f'星穹战机-{version}-离线版.html'
    file=folder/('online.html' if web else 'offline.html')
    event.value.save_as(file);html=file.read_text('utf8')
    assert marker not in html and '私有章节' not in html and 'src="media/' not in html
    assert all(f'id="{i}"' in html for i in ('novaCourse','sheetSource','battleScore'))
    if web: assert file.read_bytes()==entry.read_bytes()
    assert not errors,errors
    page.close()
    # Use a fresh offline profile, independent of the browser that exported it.
    page=browser.new_page(offline=True)
    page.on('request',lambda r:errors.append(r.url[:100]) if r.url.startswith(('http:','https:')) else None)
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.set_default_timeout(12000);page.goto(file.as_uri())
    assert page.locator('#subjectTitle').inner_text()=='全科挑战'
    assert page.locator('#brand small').inner_text()==version
    page.locator('#bankBtn').click();page.locator('#modalActions .gold').click()
    assert page.evaluate("typeof XLSX.read")== 'function'
    page.reload();page.locator('#quickDuel').click();page.locator('#modalActions .gold').click()
    page.locator('.sideQuestion').first.wait_for();assert len(set(page.locator('.sideQuestion').all_inner_texts()))==2
    assert not errors,errors
    page.close();print('PASS clean game, current version, no private data, offline re-import and split duel',file.name,flush=True)

(root/'test-out').mkdir(exist_ok=True)
folder=Path(tempfile.mkdtemp(dir=root/'test-out',prefix='downloads-'))
print('Evidence',folder,flush=True)
site=folder/'site'
subprocess.run([sys.executable,str(root/'.github/build-pages.py'),str(entry),str(site)],check=True)
with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(site))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel=args.browser,headless=True,args=['--disable-webgl','--mute-audio'])
            try:
                check(browser,entry.as_uri(),folder,False)
                check(browser,f'http://127.0.0.1:{server.server_port}/',folder,True)
            finally: browser.close()
    finally:server.shutdown()
