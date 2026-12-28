"""Create a web-only copy of the published HTML. Do not overwrite the offline entry."""
import base64
import gzip
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path


def replace_once(source, pattern, replacement):
    matches = list(re.finditer(pattern, source))
    if len(matches) != 1:
        raise ValueError(f'Expected one match for {pattern[:75]}, got {len(matches)}')
    match = matches[0]
    return source[:match.start()] + replacement(match) + source[match.end():]


def build(source, output):
    def asset(name, extension, raw):
        digest = hashlib.sha256(raw).hexdigest()[:14]
        url = f'media/{name}.{digest}.{extension}'
        (output / url).write_bytes(raw)
        return url

    def split_script(html, name):
        pattern = f'<script id="{name}" [^>]+>([\\s\\S]*?)</script>'
        match = re.search(pattern, html)
        if not match:
            raise ValueError(f'Missing {name}')
        return html[:match.start()] + html[match.end():], match[1]

    images = {}

    def image(match):
        raw = base64.b64decode(match[1], validate=True)
        if raw[:4] != b'RIFF' or raw[8:12] != b'WEBP':
            raise ValueError('Invalid WebP')
        if raw not in images:
            images[raw] = asset('art', 'webp', raw)
        return images[raw]

    (output / 'media').mkdir(parents=True, exist_ok=True)
    html = re.sub(r'data:image/webp;base64,([A-Za-z0-9+/=]+)', image, source)
    sky = re.search(r"--origin:\s*url\('([^']+)'\)", html)
    if sky and sky[1] in images.values():
        html = html.replace('</title>', f'</title><link rel="preload" as="image" href="{sky[1]}">', 1)

    html, score = split_script(html, 'battleScore')
    music = asset('battle', 'mp3', base64.b64decode(score, validate=True))
    html = replace_once(
        html,
        r'async function ([\w$]+)\(([\w$]+)\)\{let [\w$]+=document\.getElementById\("battleScore"\)[\s\S]{1,450}?\.remove\(\),[\w$]+\}',
        lambda m: f"""async function {m[1]}({m[2]}){{
 const response=await fetch("{music}");
 if(!response.ok)throw Error("音频加载失败");
 return {m[2]}.decodeAudioData(await response.arrayBuffer())
}}
""",
    )

    # Excel code stays on the same site. Concurrent file imports share a single request.
    html, encoded = split_script(html, 'sheetSource')
    sheet = asset('sheet', 'js', json.loads(encoded).replace('\r\n', '\n').encode())
    loader = r'function ([\w$]+)\(\)\{if\(globalThis\.XLSX\?\.read\)return globalThis\.XLSX;[^}]+?"sheetSource"[\s\S]{1,350}?throw Error\("表格组件[^"]+"\)\}'
    # Match the call sites by their role, not the minified identifiers.
    # Stop the build if a future bundle changes shape instead of publishing a partial rewrite.
    match = re.search(loader, html)
    if not match:
        raise ValueError('Cannot locate the embedded worksheet reader')
    name = re.escape(match[1])
    html = replace_once(html, loader, lambda m: """let sheetRequest;
async function """ + match[1] + """(){
 if(globalThis.XLSX?.read)return globalThis.XLSX;
 if(!sheetRequest)sheetRequest=new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src=""" + json.dumps(sheet) + """;
  script.onload=script.onerror=()=>{
   script.remove();
   sheetRequest=null;
   if(globalThis.XLSX?.read)resolve(globalThis.XLSX);
   else reject(Error("表格组件未能下载，请检查网络后重试。"))
  };
  document.head.append(script)
 });
 return sheetRequest
}
""")
    html = replace_once(
        html, rf'let ([\w$]+)={name}\(\),([\w$]+)=await ([\w$]+)\.arrayBuffer\(\)',
        lambda m: f'let {m[1]}=await {name}(),{m[2]}=await {m[3]}.arrayBuffer()',
    )
    html = replace_once(
        html, r'function ([\w$]+)\(([\w$]+)\)\{try\{' + name + r'\(\)\}catch\{[\w$]+.textContent="表格组件[^"]+"\}\}',
        lambda m: 'async function ' + m[1] + '(' + m[2] + '){try{await ' + match[1] +
                  '()}catch{' + m[2] + '.textContent="表格组件加载失败，请检查网络后重新选择文件。"}}',
    )
    # Warm up combat sprites after the 2D home image is visible, even on a late mode switch.
    html = replace_once(
        html, r'for\(let ([\w$]+) of\["hero01","hero11","hero21",("flight01",[^]]+)\]\)([\w$]+)\(\1\);',
        lambda m: f"""function warmFlightImages(){{
 for(const key of [{m[2]}]){m[3]}(key)
}}
if(document.readyState==="complete")warmFlightImages();
else window.addEventListener("load",warmFlightImages,{{once:true}});
""",
    )
    html = replace_once(
        html, r'[\w$]+\.removeEventListener\("contextrestored",[\w$]+\);(?=for\(let [\w$]+ of [\w$]+\.values\(\)\))',
        lambda m: m[0] + 'window.removeEventListener("load",warmFlightImages);',
    )
    for url in re.findall(r'media/[\w.-]+\.(?:webp|js|mp3)', html):
        if not (output / url).is_file():
            raise ValueError(f'Missing {url}')
    if not images or 'data:image/webp;base64,' in html:
        raise ValueError('Unexpected embedded images')
    # Parse the generated code without running the game or any media.
    scripts = re.findall(r'<script>([\s\S]*?)</script>', html)
    if not scripts:
        raise ValueError('Missing game script')
    for script in [*scripts, (output / sheet).read_text(encoding='utf8')]:
        subprocess.run(['node', '--check'], input=script.encode(), check=True)
    return html


if __name__ == '__main__':
    entry, out = map(Path, sys.argv[1:])
    if (out / 'index.html').resolve() == entry.resolve():
        raise ValueError('Use a separate output directory')
    original = entry.read_bytes().decode('utf8')
    page = build(original, out)
    (out / 'index.html').write_bytes(page.encode())
    # The optimized page fetches this clean, self-contained build for both
    # the offline download and course exports. Keep them on the same release.
    offline = out / '星穹战机 3.0.html'
    if offline.resolve() != entry.resolve():
        offline.write_bytes(original.encode())
    # Keep the old shared single-file URL working after the 2.0 rename.
    legacy = out / '星穹战机 1.0.html'
    if legacy.resolve() != entry.resolve() and not legacy.exists():
        legacy.write_bytes(original.encode())
    print('HTML gzip bytes:', len(gzip.compress(original.encode())), '->', len(gzip.compress(page.encode())))
