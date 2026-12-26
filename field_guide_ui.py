"""Check the 100 missions in the offline field guide, including small screens and printing."""
import argparse
from pathlib import Path
import re
import subprocess
import tempfile
from playwright.sync_api import sync_playwright
from release import ROOT, FIELD_GUIDE


def check(pw, browser_name, out):
    browser=pw.chromium.launch(channel=browser_name, headless=True, args=['--mute-audio','--disable-webgl'])
    page=browser.new_page(offline=True,viewport={'width':1366,'height':768})
    issues=[]
    page.on('pageerror',lambda e:issues.append(str(e)))
    page.on('request',lambda r:issues.append(r.url[:120]) if r.url.startswith(('http:', 'https:')) else None)
    page.on('console',lambda m:issues.append(m.text[:120]) if m.type=='error' else None)
    page.goto((ROOT/FIELD_GUIDE).as_uri())
    page.evaluate('document.fonts.ready')
    assert page.title()=='星穹战机 3.0 · 百关飞行手册'
    assert page.locator('article').count()==10
    assert page.locator('.ship').count()==3 and page.locator('.ship li').count()==18
    assert page.locator('#foes dt').count()==7
    assert page.locator('img').count()==13
    assert page.evaluate('''async()=>{const all=[...document.images];for(const x of all){x.loading='eager';await x.decode()}return all.every(x=>x.src.startsWith('data:image/webp;') && x.naturalWidth>0 && x.naturalHeight>0)}''')
    def ids():return page.locator('tbody tr:visible').evaluate_all('rows=>rows.map(r=>Number(r.dataset.id))')
    count=page.locator('#count')
    assert ids()==list(range(1,101)) and '100 / 100' in count.inner_text()
    sizes=[(320,568),(360,740),(390,844),(600,900),(768,1024),(800,600),(801,601),(1024,600),(1031,770),(1366,768),(1920,1080)]
    for width,height in sizes:
        page.set_viewport_size(dict(width=width,height=height))
        overflow=page.evaluate('''()=>[...document.querySelectorAll('body,main,article,header,td,button,h1,h2,h3,li,.carrier,nav,ol,dd')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.tagName,e.className,e.textContent.slice(0,24),e.scrollWidth,e.clientWidth]).slice(0,5)''')
        assert not overflow,(width,overflow)
        if width in (320,390,1366):page.screenshot(path=out/f'{browser_name}-{width}.jpg',quality=90)
    page.set_viewport_size(dict(width=1366,height=768))
    for i in range(10):
        page.locator('#region').select_option(str(i))
        assert ids()==list(range(10*i+1,10*i+11))
    page.locator('#reset').click()
    for key,expected in [('normal',[i for i in range(1,101) if i%5]),('elite',list(range(5,100,10))),('flagship',list(range(10,101,10)))]:
        page.locator('#kind').select_option(key)
        assert ids()==expected
    page.locator('#region').select_option('9')
    assert ids()==[100]
    page.locator('#query').fill('日冕主宰')
    assert ids()==[100]
    page.locator('#query').fill('第０１关')
    assert ids()==[] and page.locator('#empty').is_visible() and page.locator('#print').is_disabled()
    page.locator('#reset').click()
    assert ids()==list(range(1,101))
    for name,selected in [('第０１关',[1]),('10',[10]),('恒星日冕',list(range(91,101))),('逐日终章',[100]),('潮汐之翼',[10])]:
        page.locator('#query').fill(name)
        assert ids()==selected,(name,ids())
    page.locator('#query').fill('修复机')
    assert 41 in ids() and all('修复机' in s for s in page.locator('tbody tr:visible').all_inner_texts())
    page.locator('#query').fill('100')
    page.evaluate('window.print=()=>window.didPrint=true')
    page.locator('#print').click()
    assert page.evaluate('window.didPrint')
    page.emulate_media(media='print')
    assert page.locator('#ships').is_hidden() and page.locator('.tools').is_hidden()
    raw=page.pdf(format='A4',prefer_css_page_size=True)
    assert len(re.findall(rb'/Type\s*/Page\b',raw))==1
    page.emulate_media(media='screen')
    page.locator('#reset').click()
    page.locator('nav a[href="#ships"]').click()
    assert page.evaluate('document.querySelector("#ships").getBoundingClientRect().top<innerHeight')
    page.screenshot(path=out/f'{browser_name}-ships.jpg',quality=90)
    page.locator('.top').click()
    page.emulate_media(media='print')
    assert page.locator('#ships').is_visible() and page.locator('#foes').is_visible()
    raw=page.pdf(format='A4',prefer_css_page_size=True)
    pages=len(re.findall(rb'/Type\s*/Page\b',raw))
    assert 5<=pages<=11,pages
    (out/f'{browser_name}.pdf').write_bytes(raw)
    browser.close()
    assert not issues,issues
    print('PASS',browser_name,'13 WebPs, 10 sectors, 100 missions, 18 tiers, 7 enemies, filters, 11 layouts, A4 pages',pages,'/ selected 1, no external requests or errors')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chrome',action='store_true')
    args=parser.parse_args()
    subprocess.run(['node','field_guide.mjs','--check'],cwd=ROOT,check=True)
    (ROOT/'test-out').mkdir(exist_ok=True)
    output=Path(tempfile.mkdtemp(prefix='manual-',dir=ROOT/'test-out'))
    print('Results',output,flush=True)
    with sync_playwright() as pw:check(pw,'chrome' if args.chrome else 'msedge',output)
