"""Extract regular files from GitHub's source .tar.gz or a single DLL from NuGet."""
from pathlib import Path
import struct
import sys
import zlib


def extract_source(archive, root):
    data = zlib.decompress(archive.read_bytes()[10:], -15)
    offset = 0
    while offset + 512 <= len(data):
        h = data[offset:offset + 512]
        offset += 512
        if h[0] == 0:
            break
        size = int(h[124:136].strip(b'\0 ') or b'0', 8)
        filename = h[:100].split(b'\0')[0].decode()
        if h[156:157] in (b'0', b'\0') and '/' in filename:
            target = (root / filename.split('/', 1)[1]).resolve()
            if not target.is_relative_to(root):
                raise ValueError('Path outside tool cache')
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data[offset:offset + size])
        offset += (size + 511) // 512 * 512


def extract_runtime(archive, root, dll="runtimes/win-x64/native/GraphicsEngineD3D11.dll"):
    data = archive.read_bytes()
    pos = data.rindex(b'PK\x05\x06')
    entries, _, offset = struct.unpack_from('<HII', data, pos + 10)
    for _ in range(entries):
        method, = struct.unpack_from('<H', data, offset + 10)
        size, = struct.unpack_from('<I', data, offset + 20)
        name_len, extra, comment = struct.unpack_from('<HHH', data, offset + 28)
        start, = struct.unpack_from('<I', data, offset + 42)
        name = data[offset + 46:offset + 46 + name_len].decode()
        if name == dll:
            a, b = struct.unpack_from('<HH', data, start + 26)
            start += 30 + a + b
            payload = data[start:start + size]
            if method == 8:
                payload = zlib.decompress(payload, -15)
            elif method != 0:
                raise ValueError('Unsupported NuGet compression format')
            target = root / dll
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
            return
        offset += 46 + name_len + extra + comment
    raise ValueError(f'{dll} unavailable in this package')


if __name__ == '__main__':
    archive, dest = map(Path, sys.argv[1:])
    if archive.suffix == '.zip':
        extract_runtime(archive, dest.resolve())
    else:
        extract_source(archive, dest.resolve())
