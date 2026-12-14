"""Bake tileable rock and wind crust detail for the valley and both banks."""
from pathlib import Path
import subprocess

import numpy as np


def field(x, y, nx, ny, seed):
    """Periodic value field. Warps are in fractions of a full tile."""
    rng = np.random.default_rng(seed)
    values = rng.uniform(-1, 1, (ny, nx)).astype('f')
    p, q = x*nx, y*ny
    i, j = np.floor(p).astype('i'), np.floor(q).astype('i')
    a, b = p-i.astype('f'), q-j.astype('f')
    a, b = a*a*(3-2*a), b*b*(3-2*b)
    left, right = i % nx, (i+1) % nx

    def row(k):
        return values[k, left]*(1-a) + values[k, right]*a
    return row(j % ny)*(1-b) + row((j+1) % ny)*b


def light(height, strength):
    # Central differences and short-range horizon shadows wrap at tile edges.
    dx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    slope = np.tanh(strength*(dy-.58*dx))
    shade = np.zeros_like(height)
    for offset in (2, 5, 11, 23):
        raised = np.roll(height, (offset, -offset//2), (0, 1)) - height
        shade = np.maximum(shade, raised/(1+.24*offset))
    return np.clip(.54+.42*slope-.52*shade, 0, 1)


def bake(path):
    w, h = 2048, 1024
    x, y = np.meshgrid(np.arange(w, dtype='f')/w, np.arange(h, dtype='f')/h)
    warp = 9*field(x,y,14,9,21) + 2.8*field(x,y,92,54,22) + .64*field(x,y,427,185,23)
    grain = field(x,y,1073,657,24)
    u, v = x + (warp+.34*grain)/w, y + (.35*warp+.46*grain)/h
    # Long folded bedding is cut by two sets of shorter angular joints.
    bed = field(u,v,23,56,40) + .42*field(u,v,76,151,41)
    cut = field(u+v,v,84,21,42) + .29*field(u,v,206,113,43)
    split = field(u-v,v,140,41,44)
    fault = np.minimum(abs(cut), .18+abs(split))
    cracks = np.exp(-9*fault)
    shelf = np.floor(2.4*bed+.44*cut)/2.4
    plate = .41*bed + .27*shelf + .36*fault - .37*cracks
    chips = field(u,v,280,318,47)
    height = plate + .093*chips + .048*grain
    facet = light(height, 2.65)
    cavity = np.clip(.55+.35*plate-.38*cracks+.094*chips,0,1)

    # Snow packs into a gently graded windward face followed by a narrow
    # eroded lip. Local wind strength breaks the crests into short segments.
    gust = field(x,y,23,18,51)
    t = y+(6*gust+.42*warp+.55*chips)/h
    swell = field(x,t,29,79,52) + .39*field(x,t,118,197,53)
    lip = np.maximum(swell-.13,0)
    crust = .38*swell+.22*np.tanh(8*lip)+.063*chips+.037*grain
    snow = light(crust, 2.05) + .10*swell
    data = np.clip(np.stack((cavity,facet,snow),axis=-1)*255+.5,0,255).astype('uint8')
    subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                    '-s',f'{w}x{h}','-i','pipe:0','-frames:v','1',
                    '-pix_fmt','yuvj444p','-q:v','2',str(path)],input=data.tobytes(),check=True)


if __name__ == '__main__':
    bake(Path(__file__).resolve().parents[2]/'src/terrain/strata.jpg')

