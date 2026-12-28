"""Build Starfighter offline HTML and portable Windows packages."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse, hashlib, json, os, shutil, struct, subprocess, sys, tempfile, urllib.request

ROOT = Path(__file__).resolve().parent.parent
VERSION = json.loads((ROOT / 'package.json').read_text('utf8'))['version']
NAME = f'星穹战机-{VERSION}'
GAME = ROOT / f"星穹战机 {VERSION.rsplit('.', 1)[0]}.html"
APP = '星穹战机/'
FILES = APP + '游戏文件/'
RUNTIME = FILES + '程序/'
LAUNCHER = '启动星穹战机.exe'
RUNTIMES = {
    'windows': ('45.4.1', 'win32-x64', '2ba6223afa9121f42831fefe92c434334907540165294fc56697449d12e7cfe9'),
    'win7': ('22.3.27', 'win32-ia32', '1119ac7112590cb9c10a8c9b0bb5be65c0e11648a4f1311e6b7a5a00e497c2ce'),
}
APP_FILES = [GAME, ROOT / 'desktop/package.json', ROOT / 'desktop/main.cjs', ROOT / 'desktop/check.cjs', ROOT / 'desktop/preload.cjs', ROOT / 'desktop/portable.cjs', ROOT / 'desktop/question-schema.cjs', ROOT / 'desktop/hangar-schema.cjs', ROOT / 'desktop/icon.png']

def sha(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def get_runtime(target, supplied, temp):
    version, platform, expected = RUNTIMES[target]
    path = Path(supplied) if supplied else temp / f'electron-v{version}-{platform}.zip'
    if not supplied:
        url = f'https://github.com/electron/electron/releases/download/v{version}/electron-v{version}-{platform}.zip'
        print('Downloading', url, flush=True)
        with urllib.request.urlopen(url, timeout=120) as source, path.open('wb') as dest:
            shutil.copyfileobj(source, dest)
    if sha(path) != expected:
        raise SystemExit(f'Electron SHA-256 mismatch: {path}')
    return path

def build_launcher(temp, win7):
    png = (ROOT / 'desktop/icon.png').read_bytes()
    width, height = struct.unpack('>II', png[16:24])
    ico = temp / 'StarStrike.ico'
    ico.write_bytes(struct.pack('<HHHBBBBHHII', 0, 1, 1, width % 256, height % 256, 0, 0, 1, 32, len(png), 22) + png)
    source = temp / 'LauncherWin7.c'
    shutil.copyfile(ROOT / 'desktop/LauncherWin7.c', source)
    version = VERSION.replace('.', ',') + ',0'
    (temp / 'LauncherWin7.rc').write_text(f'''1 ICON "StarStrike.ico"
1 VERSIONINFO
 FILEVERSION {version}
 PRODUCTVERSION {version}
 FILEOS 0x40004
 FILETYPE 1
BEGIN
 BLOCK "StringFileInfo"
 BEGIN
  BLOCK "080404B0"
  BEGIN
   VALUE "FileVersion", "{VERSION}.0\\0"
   VALUE "ProductVersion", "{VERSION}\\0"
   VALUE "ProductName", "Starfighter NOVA\\0"
  END
 END
 BLOCK "VarFileInfo"
 BEGIN
  VALUE "Translation", 0x0804, 1200
 END
END
''', encoding='ascii')
    vswhere = Path(os.environ.get('ProgramFiles(x86)', 'C:/Program Files (x86)')) / 'Microsoft Visual Studio/Installer/vswhere.exe'
    machine, vcname = ('X86', 'vcvars32.bat') if win7 else ('X64', 'vcvars64.bat')
    vcvars = ''
    if vswhere.is_file():
        vcvars = subprocess.check_output([str(vswhere), '-utf8', '-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-find', rf'VC\Auxiliary\Build\{vcname}'], encoding='utf8').strip()
    if not vcvars or not Path(vcvars).is_file():
        raise SystemExit('需要 Visual Studio C++ Build Tools 和 Windows SDK 才能编译启动器')
    subprocess.run(f'call "{vcvars}" >nul && rc.exe /nologo LauncherWin7.rc && cl.exe /nologo /utf-8 /O1 /Zl /W4 /WX LauncherWin7.c LauncherWin7.res /link /NODEFAULTLIB /ENTRY:WinMainCRTStartup /SUBSYSTEM:WINDOWS,6.01 /MACHINE:{machine} kernel32.lib user32.lib shell32.lib shlwapi.lib', cwd=temp, shell=True, check=True)
    return temp / 'LauncherWin7.exe'

def make_windows(target, supplied, output):
    with tempfile.TemporaryDirectory(prefix='nova-sunchase-build-') as folder:
        temp = Path(folder)
        runtime = get_runtime(target, supplied, temp)
        launcher = build_launcher(temp, target == 'win7')
        archive = temp / 'bundle.zip'
        with ZipFile(runtime) as raw, ZipFile(archive, 'w', ZIP_DEFLATED, compresslevel=6) as bundle:
            bundle.write(launcher, APP + LAUNCHER)
            bundle.write(ROOT / 'desktop/windows-guide.txt', FILES + '说明/使用说明.txt')
            bundle.write(ROOT / 'README.md', FILES + '说明/README.md')
            bundle.writestr(FILES + '课堂数据/说明.txt','在游戏中使用或保存自选题库后，这里会生成随身题库.json。保存班级后会生成随身班级.json。两个文件各自保留上一次的 .备份.json。班级文件及备份含姓名，请勿公开分享。换电脑请退出游戏后复制整个星穹战机文件夹。请勿公开个人题库。')
            for entry in raw.infolist():
                if entry.is_dir() or entry.filename == 'resources/default_app.asar':
                    continue
                name = 'StarStrike.exe' if entry.filename == 'electron.exe' else entry.filename
                with raw.open(entry) as source, bundle.open(RUNTIME + name, 'w') as dest:
                    shutil.copyfileobj(source, dest, 1024 * 1024)
            for source in APP_FILES:
                app_name = 'index.html' if source == GAME else source.name
                bundle.write(source, RUNTIME + 'resources/app/' + app_name)
        with ZipFile(archive) as bundle:
            assert bundle.testzip() is None
            assert bundle.read(RUNTIME + 'resources/app/index.html') == GAME.read_bytes()
            extracted = temp / '课堂 试用'
            bundle.extractall(extracted)
            exe = extracted / APP / LAUNCHER
            env = os.environ.copy()
            for key in ('APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP'):
                value = temp / key
                value.mkdir(exist_ok=True)
                env[key] = str(value)
            result = subprocess.run([str(exe), '--nova-sunchase-check'], cwd=exe.parent, env=env, capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
            if result.returncode or b'NOVA_SUNCHASE_OK' not in result.stdout:
                print('launcher stdout:', result.stdout.decode('utf8', 'replace'), flush=True)
                print('launcher stderr:', result.stderr.decode('utf8', 'replace'), flush=True)
                print('launcher files:', (exe.parent / '游戏文件' / '程序' / 'StarStrike.exe').exists(), (exe.parent / '游戏文件' / '程序' / 'resources' / 'app' / 'index.html').exists(), flush=True)
                raise SystemExit(f'Windows launcher check failed {result.returncode}: {result.stderr.decode("utf8", "replace")[-600:]}')
            print(result.stdout.decode('utf8', 'replace').strip(), flush=True)
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(archive, output)
    print('Wrote', output, output.stat().st_size, sha(output), flush=True)

def make_html(output):
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(GAME.read_bytes())
    print('Wrote', output, output.stat().st_size, sha(output), flush=True)

def make_offline(output):
    """Bundle only the playable game, its quick start and the two public samples."""
    game = GAME.read_bytes()
    if f'<meta name="nova-version" content="{VERSION}">'.encode() not in game:
        raise SystemExit('游戏版本与成品包版本不一致，请先重新构建')
    filename = f'{NAME}-离线版.html'
    guide = f'''星穹战机 {VERSION}

解压整个文件夹，双击「{filename}」即可离线游玩。

单人点「单人设置」，双人点「双人空战」，都可以选「直接点选」或「战机穿门」。
想边飞边想，选「战机穿门」并关闭「读题时暂停飞行」。题目出现前战机减速，答题门慢慢靠近。
左右滑动选道，松手后可以改道。倒计时结束时自动穿过选好的门。没有选道计超时。
想提前答，点选项、点门或从下方向上滑入门内。勾选暂停后门固定，拖动后松手确认。
双人对战默认红蓝不同题，只有一道题时双方同题。双方锁定或时间到后一起揭晓。
作答前按暂停可以换题。长题、图片和复杂题用固定题板。

「导入示例」文件夹里有题库和班级示例，可复制后按原表头填写。
点「题库 → 新建 / 导入」，选文件或粘贴表格，核对题数和预览，再点「保存并使用」。
切换已有题库时，选中后点「使用题库」。勾选「只显示我的题库」可隐藏内置题库。
点「班级」，导入或粘贴名单，核对姓名列和学号列，点「保存并选用」。缺少学号会自动编号。

保存的题库和班级与浏览器及游戏路径有关。请在同一浏览器打开同一文件。
换电脑或移动文件前，请先导出自己的题库和班级。临时使用可选「仅本页使用」。
'''
    contents = {
        filename: game,
        '快速上手.txt': guide.replace('\n', '\r\n').encode('utf-8-sig'),
        '导入示例/题库示例.csv': (ROOT / '课堂示例/题库示例.csv').read_bytes(),
        '导入示例/班级示例.csv': (ROOT / '课堂示例/分组示例.csv').read_bytes(),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, 'x', ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in contents.items():
            archive.writestr(f'{NAME}/{name}', data)
    with ZipFile(output) as archive:
        assert len(archive.namelist()) == len(contents)
        for name, data in contents.items():
            assert archive.read(f'{NAME}/{name}') == data
    print('Wrote', output, output.stat().st_size, sha(output), flush=True)

def make_source(output):
    # The product must remain rebuildable from an unpacked source archive or
    # before the first commit of an upgrade. Avoid collecting arbitrary untracked
    # files, temporary data or private rosters from the development directory.
    sys.path.insert(0,str(ROOT))
    try:
        from release import FILES as required, verify
        verify()
    finally:
        sys.path.pop(0)
    include=set(required)
    include.update(p for p in ('teacher-kit/quick.py','teacher-kit/quick.htm') if (ROOT/p).is_file())
    if (ROOT/'.git').exists():
        tracked=subprocess.check_output(['git','ls-files','--cached','-z'],cwd=ROOT).decode().split('\0')
        include.update(item for item in tracked if item and not item.startswith(('test-out/', 'release/', '课堂数据/'))
                       and not item.endswith(('.zip','.tmp')) and (ROOT/item).is_file())
    output.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(output, 'w', ZIP_DEFLATED, compresslevel=9) as archive:
        prefix = NAME + '-源码版/'
        for item in sorted(include):
            path = ROOT / item
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise ValueError(item)
            archive.write(path, prefix + item)
    with ZipFile(output) as archive:
        assert archive.testzip() is None and len(archive.namelist())==len(include)
        for item in required:
            assert archive.read(prefix + item)==(ROOT/item).read_bytes(),item
    print('Wrote', output, output.stat().st_size, sha(output), len(include), flush=True)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('target', choices=('windows', 'win7', 'html', 'offline', 'source'))
    parser.add_argument('--runtime', type=Path)
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    defaults = {
        'windows': ROOT / 'release' / f'{NAME}-Windows-x64.zip',
        'win7': ROOT / 'release' / f'{NAME}-Win7兼容版（32位）.zip',
        'html': ROOT / 'release' / f'{NAME}-离线版.html',
        'offline': ROOT / 'release' / f'{NAME}-离线成品.zip',
        'source': ROOT / 'release' / f'{NAME}-源码版.zip',
    }
    output = (args.out or defaults[args.target]).resolve()
    if json.loads((ROOT / 'desktop/package.json').read_text('utf8'))['version'] != VERSION:
        raise SystemExit('桌面版与主工程版本不一致')
    if output.exists():
        raise SystemExit(f'output exists, choose --out or move old output: {output}')
    if args.target == 'windows':
        make_windows('windows', args.runtime.resolve() if args.runtime else None, output)
    elif args.target == 'win7':
        make_windows('win7', args.runtime.resolve() if args.runtime else None, output)
    elif args.target == 'html':
        make_html(output)
    elif args.target == 'offline':
        make_offline(output)
    else:
        make_source(output)

if __name__ == '__main__':
    main()
