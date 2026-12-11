#!/usr/bin/env python3
"""Decode and verify the shipped MP3 reels. Optionally render a listening demo.

Run: python tools/check-audio.py [--preview]
Requires NumPy, SciPy and ffmpeg, not a browser. Runtime has no dependencies.
"""
import argparse
import base64
import json
import math
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy import signal

ROOT=Path(__file__).resolve().parents[1]
SR=32000


def decode_reels():
    bank={}
    for path in sorted((ROOT/'assets/audio').glob('*.js')):
        meta=json.loads(re.search(r'window\.NorthPoleSoundReels\["[^"]+"\]=(\{.*\});',path.read_text()).group(1))
        name=path.stem
        data=base64.b64decode(meta.pop('data'),validate=True)
        sr=24000 if name in ['elf','santa','radio'] else SR
        channels=meta['channels']
        with tempfile.TemporaryDirectory(prefix='eb-audio-check-') as d:
            p=Path(d)/'reel.mp3';p.write_bytes(data)
            raw=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-ar',str(sr),'-ac',str(channels),'-f','f32le','pipe:1'])
        x=np.frombuffer(raw,dtype='<f4').reshape(-1,channels)
        assert np.isfinite(x).all(),name
        assert abs(len(x)/sr-meta['seconds'])<.055,(name,'length')
        assert np.max(np.abs(x))<1.0,(name,'decoded clip')
        if 'loop' in meta:
            first,last=(round(v*sr) for v in meta['loop'])
            loop=x[first:last]
            seam=np.max(np.abs(loop[0]-loop[-1]))
            diffs=np.abs(np.diff(loop,axis=0))
            # A splice must be no more abrupt than the normal high-frequency
            # variation already present in the waveform.
            assert seam<max(.035,np.quantile(diffs,.999)*1.9),(name,'loop seam',seam)
            assert np.max(np.abs(loop))>.10,name
            print(f'PASS {name:10} loop {len(loop)/sr:6.3f}s, seam {seam:.4f}, peak {np.max(np.abs(x)):.3f}')
        else:
            floor=1
            for key,(start,duration) in meta['clips'].items():
                a,b=round(start*sr),round((start+duration)*sr)
                clip=x[a:b]
                rms=float(np.sqrt(np.mean(clip**2)))
                floor=min(floor,rms)
                assert len(clip)>sr*.07 and rms>.018,(name,key,'silent clip',rms)
                # The selected region has a quiet guard at either end.
                assert np.max(np.abs(clip[-round(.018*sr):]))<.09,(name,key,'tail bleed')
            print(f"PASS {name:10} {len(meta['clips']):3} clips, quietest RMS {20*np.log10(floor):5.1f} dBFS, peak {np.max(np.abs(x)):.3f}")
        bank[name]=(meta,x,sr)
    mb,ml=bank['musicBed'],bank['musicLead']
    b=mb[1][round(mb[0]['loop'][0]*SR):round(mb[0]['loop'][1]*SR)]
    l=ml[1][round(ml[0]['loop'][0]*SR):round(ml[0]['loop'][1]*SR)]
    assert len(b)==len(l)
    print('PASS menu/playing instrumental mix peak:',
          f'{np.max(np.abs(b*.64+l*.92)):.3f} / {np.max(np.abs(b*.49+l*.18)):.3f}')
    return bank


def make_preview(bank):
    """An authored example, using only the actual shipped sounds."""
    seconds=33
    n=round(SR*seconds)
    mix=np.zeros((n,2),dtype=np.float64)
    bed=np.zeros_like(mix)
    lead=np.zeros_like(mix)
    duck=np.ones(n)
    for dest,name,gain in [(bed,'musicBed',.31),(lead,'musicLead',.32)]:
        m,x,sr=bank[name];a,b=(round(v*sr) for v in m['loop'])
        dest[:]=x[a:b][:n]*gain
    def sprite(name,key):
        m,x,sr=bank[name];a,d=m['clips'][key]
        y=x[round(a*sr):round((a+d)*sr),0]
        if sr!=SR:y=signal.resample_poly(y,4,3)
        return y
    def loop(name,duration):
        m,x,sr=bank[name];a,b=(round(v*sr) for v in m['loop'])
        y=x[a:b,0];n=round(duration*SR)
        y=np.tile(y,math.ceil(n/len(y)))[:n].copy()
        fade=min(round(.065*SR),len(y)//2)
        y[:fade]*=np.linspace(0,1,fade)
        y[-fade:]*=np.linspace(1,0,fade)
        return y
    def place(y,at,gain,pan=0):
        a=round(at*SR);length=min(len(y),n-a)
        if length<=0:return
        mix[a:a+length]+=y[:length,None]*gain*np.sqrt(np.array([(1-pan)/2,(1+pan)/2]))
    def fx(key,at,gain=.72,pan=0):
        place(sprite('foley',key),at,gain,pan)
    def voice(role,key,at,pan=0):
        y=sprite(role,key);place(y,at,.86,pan)
        a=round(at*SR);b=min(n,a+len(y));f=round(.15*SR)
        duck[a:b]=np.minimum(duck[a:b],.40)
        if a>=f:duck[a-f:a]=np.minimum(duck[a-f:a],np.linspace(1,.40,f))
        if b+f<n:duck[b:b+f]=np.minimum(duck[b:b+f],np.linspace(.40,1,f))
    # Opening groove, roll into pocket, result, bear and the irritating crew.
    fx('release1',3.10,.78);fx('santaHuff1',3.04,.55)
    place(loop('rollWood',1.46),3.29,.53)
    fx('hitBig1',4.77,.88,-.13);fx('yelp2',4.83,.44,-.15)
    fx('hitSmall0',4.88,.74,.32);fx('hitBig3',4.99,.64,.17)
    fx('hitSmall4',5.13,.70,-.37);fx('hitSmall2',5.27,.46,.38)
    fx('strike0',5.89,.76);fx('cheer0',6.12,.47)
    fx('roar1',7.02,.73,-.60);fx('bearStep0',7.26,.49,-.48)
    fx('bearStep1',7.58,.48,-.25);fx('bearStep2',7.86,.45,-.05)
    fx('chomp0',8.08,.78);fx('carry1',8.19,.52,.08)
    fx('bearStep0',8.67,.45,.27);fx('bearStep2',9.00,.44,.51)
    fx('mutter1',9.83,.56,-.40);fx('boot1',10.22,.45,-.40)
    voice('elf','You owe me a beer!',10.90,-.24)
    fx('laugh2',12.02,.48,.32);fx('belch1',13.02,.73,-.22)
    fx('raspberry0',13.88,.72,.22);fx('gas2',14.55,.74)
    fx('moon0',15.49,.67);voice('elf','Fresh air break, boss!',15.92,.20)
    fx('santaGrumble0',17.78,.49)
    voice('santa','My balls never used to hook like that.',18.35,0)
    # Audible gutter surface vs the opening maple lane.
    fx('release0',20.94,.78);place(loop('rollWood',.78),21.10,.48,-.10)
    fx('gutterEntry1',21.87,.75,.55);place(loop('rollGutter',.98),21.97,.46,.55)
    fx('pit1',22.94,.54,.55);fx('gutter0',23.16,.62);fx('groan0',23.27,.35)
    fx('bells1',24.25,.49,-.51);fx('paIdent0',24.85,.51)
    voice('radio','BB',25.19,-.16)
    fx('bells0',30.3,.39,.65)
    # Leave room for the words and put the full ensemble back in the intro/outro.
    scene=np.ones(n)
    scene[round(3*SR):round(30*SR)]=.46
    ramp=round(.3*SR);i=round(3*SR);j=round(30*SR)
    scene[i-ramp:i]=np.linspace(1,.46,ramp);scene[j:j+ramp]=np.linspace(.46,1,ramp)
    mix+=(bed+lead*scene[:,None])*duck[:,None]
    mix=np.tanh(mix*.92)
    mix[:round(.12*SR)]*=np.linspace(0,1,round(.12*SR))[:,None]
    mix[-round(.7*SR):]*=np.linspace(1,0,round(.7*SR))[:,None]
    dest=ROOT/'docs'/'sound-desk-preview.mp3'
    subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','2','-i','pipe:0',
                    '-af','loudnorm=I=-17:TP=-1.5:LRA=7','-ar',str(SR),'-c:a','libmp3lame','-b:a','96k','-y',str(dest)],
                   input=mix.astype('<f4').tobytes(),check=True)
    print('Wrote',dest.relative_to(ROOT),dest.stat().st_size//1024,'KiB, 33-second listening demo')


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--preview',action='store_true')
    options=args.parse_args()
    bank=decode_reels()
    if options.preview:make_preview(bank)
