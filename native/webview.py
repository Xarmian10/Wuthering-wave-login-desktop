from pathlib import Path
import sys

sys.path.insert(0, 'prototypes/xuanfang')
from unpack import extract_runtime

for name in ('build/native/include/WebView2.h', 'build/native/x64/WebView2LoaderStatic.lib',
             'LICENSE.txt', 'NOTICE.txt'):
    extract_runtime(Path('.cache/v2/webview.zip'), Path('.cache/webview'), name)
