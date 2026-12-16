"""Periodic snow relief data for the near banks. XY slopes, Z wind shelter."""
from pathlib import Path
import subprocess
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from strata import field


def bake():
    w, h = 2048, 1024
    x, y = np.meshgrid(np.arange(w, dtype='f')/w, np.arange(h, dtype='f')/h)
    # Steer discontinuous wind lips around a few broad, soft drifts.
    gust = field(x,y,6,5,201)
    swell = field(x,y,15,12,202)
    slip = field(x,y,38,31,203)
    u = x + .016*swell + .003*slip
    v = y + .052*gust + .013*swell + .003*slip
    s = field(u,v,9,17,204) + .37*field(u,v,29,41,205)
    rill = field(u,v,49,119,206)
    crust = np.tanh(5*(s+.09*rill-.14))
    # One texel represents 1.56 mm at the primary scale. Central differences
    # of a periodic height field keep the normal continuous over tile edges.
    powder = field(u,v,140,203,207)
    grain = field(x,y,490,390,208)
    facets = field(x+y,y,964,690,209)
    height = 3.8*s + 1.12*crust + .76*rill + .30*powder + .15*grain + .075*facets
    dx, dy = [(np.roll(height,-1,axis)-np.roll(height,1,axis))*.5 for axis in (1,0)]
    shelter = np.zeros_like(height)
    for step in (3,9,23,54):
        upwind = np.roll(height,(step,-step//2),(0,1))
        shelter = np.maximum(shelter,(upwind-height)/(1+.12*step))
    relief = .53+.090*crust+.11*s+.11*rill-.21*shelter+.06*powder+.057*grain
    data = np.stack((.5+.49*np.tanh(2.2*dx),.5+.49*np.tanh(2.2*dy),relief),axis=-1)
    path = Path(__file__).resolve().parents[2]/'src/terrain/drift.png'
    subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
                    '-s',f'{w}x{h}','-i','pipe:0','-frames:v','1',str(path)],
                   input=np.clip(data*255+.5,0,255).astype('uint8').tobytes(),check=True)


if __name__ == '__main__':
    bake()
