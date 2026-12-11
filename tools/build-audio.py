#!/usr/bin/env python3
"""Render the original North Pole Strike! sound library.

Build only: Python 3, NumPy, SciPy, ffmpeg with libflite and libmp3lame.
All foley and music are synthesized here from scratch; dialogue is original
text spoken by local synthetic voices, not game rips or sampled recordings.
The output is self-contained MP3 sprite reels in regular JavaScript files, so
both a static host and a locally opened index.html work without fetch/CORS.
"""
import base64
import json
import math
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'audio'
SR = 32000
VOICE_SR = 24000
RNG = np.random.default_rng(260112)
TAU = 2 * np.pi


def time(seconds, sr=SR):
    return np.arange(round(seconds * sr), dtype=np.float64) / sr


def noise(n):
    return RNG.standard_normal(n)


def filt(x, cutoff, kind='lowpass', sr=SR, order=2):
    sos = signal.butter(order, cutoff, btype=kind, fs=sr, output='sos')
    return signal.sosfilt(sos, x, axis=0)


def envelop(t, attack=.006, release=.035):
    return np.minimum(1, t / max(attack, .0001)) * np.minimum(1, (t[-1] - t) / max(release, .0001))


def expenv(t, decay, a=.002):
    return np.minimum(1, t / a) * np.exp(-t / decay)


def norm(x, peak=.78):
    return np.asarray(x) * peak / max(.00001, np.max(np.abs(x)))


def smooth_edges(x, ms=6, sr=SR):
    x = x.copy()
    n = min(len(x) // 2, round(ms * sr / 1000))
    if n:
        e = np.linspace(0, 1, n) ** 2
        e = e[:, None] if x.ndim == 2 else e
        x[:n] *= e
        x[-n:] *= e[::-1]
    return x


def sine_slide(t, start, end):
    f = start + (end - start) * (t / max(t[-1], .001))
    return np.sin(TAU * np.cumsum(f) / SR)


def band_noise(t, lo, hi):
    return filt(noise(len(t)), (lo, hi), 'bandpass')


def ring(t, modes, a=.0015):
    y = np.zeros(len(t))
    for f, amp, decay in modes:
        y += amp * np.sin(TAU * f * t + RNG.uniform(-.25, .25)) * expenv(t, decay, a)
    return y


def add(y, x, at, g=1):
    i = round(at * SR)
    if i < len(y):
        n = min(len(y) - i, len(x))
        y[i:i+n] += g * x[:n]
    return y


def room(x, amount=.14):
    y = x.copy()
    for dt, g in [(0.019,.33),(.037,.28),(.067,.24),(.103,.15)]:
        i = round(dt * SR)
        if i < len(x):
            y[i:] += x[:-i] * g * amount
    return y


def finish(x, peak=.78, ambience=.1):
    x = filt(x, 34, 'highpass')
    x = room(x, ambience)
    x = np.tanh(x * 1.10)
    return smooth_edges(norm(x, peak))


def thud(d=.23, pitch=88):
    t = time(d)
    return (.85 * sine_slide(t, pitch*1.35, pitch*.55) * expenv(t, .055) +
            .40 * band_noise(t, 65, 440) * expenv(t, .042) +
            .16 * band_noise(t, 500, 2500) * expenv(t, .013))


def wood(pitch=1., big=False):
    t = time(.31 if big else .22)
    modes = [(f*pitch, g, tau) for f,g,tau in [
        (171,.75,.061),(292,.5,.044),(481,.4,.048),(748,.3,.029),
        (1161,.25,.025),(2080,.13,.016),(3440,.08,.013)]]
    y = ring(t,modes)+.5*band_noise(t,460,6200)*expenv(t,.012)
    if big:
        add(y,thud(.25,86*pitch),.001,.85)
        add(y,ring(time(.2),[(418*pitch,.45,.048),(871*pitch,.2,.026)]),.055,.50)
        add(y,band_noise(time(.12),400,2600)*expenv(time(.12),.026),.104,.18)
    return y


def formant(t, f0, vowel=(650,1320,2700), rasp=.16, wobble=0.):
    """Glottal pulse train through broad vocal resonances, not an oscillator beep."""
    freq = np.broadcast_to(f0, t.shape) * (1+.035*np.sin(TAU*5.8*t)+wobble*np.sin(TAU*11*t))
    phase = np.cumsum(freq) / SR
    pulse = np.zeros(len(t))
    for harmonic in range(1, min(38, int(13500/max(1,np.max(freq))))):
        pulse += np.sin(TAU*harmonic*phase) / harmonic**.88
    src = pulse + rasp*noise(len(t))
    v = np.zeros(len(t))
    for (f, width, gain) in zip(vowel, [150,220,380], [1,.65,.31]):
        v += gain * filt(src,(max(55,f-width), min(SR/2-100,f+width)), 'bandpass')
    return norm(v+.20*pulse+.13*rasp*noise(len(t)), .82)


def voice_effect(kind, variant):
    v = variant
    if kind == 'laugh':
        y = np.zeros(len(time(.92)))
        count = 3 + v % 2
        for j in range(count):
            tt=time(.19+.02*(j%2))
            f0 = (275+v*27)*(1-.085*j)+85*np.sin(np.pi*tt/tt[-1])
            syl=formant(tt,f0,(820,1440,2900),.25)
            syl*=envelop(tt,.025,.06)*(.8-j*.10)
            add(y,syl,j*.18+.018*(j%2))
        return finish(y,.53)
    if kind in ('yelp','carry','dodge'):
        d = .34 if kind=='yelp' else .54 if kind=='carry' else .30
        t=time(d)
        f0=(340+v*41)*(1+.42*np.sin(np.pi*t/d)-.62*t/d)
        vowel=(480,1060,2400) if kind=='carry' else (790,1630,3000)
        y=formant(t,f0,vowel,.20)*envelop(t,.018,.10)
        if kind=='carry': y=filt(y,1550)*(.58+.42*np.sin(TAU*6*t)**2)
        if kind=='dodge': y = .62*y + .38*band_noise(t,450,3100)*expenv(t,.09)
        return finish(y,.58 if kind=='yelp' else .48)
    if kind=='mutter':
        # Off-balance little syllables, as if complaining into a scarf.
        t=time(.89+.06*v);y=np.zeros_like(t)
        for j,(at,d,f,vow) in enumerate([(0,.27,219,(430,1080,2200)),(.24,.24,194,(625,1420,2670)),(.50,.32,178,(470,930,2090))]):
            q=time(d);pitch=(f+v*22)*(1+.10*np.sin(TAU*4*q)-.22*q/q[-1])
            add(y,formant(q,pitch,vow,.36)*envelop(q,.031,.08),at,.83-j*.12)
        y+=.11*band_noise(t,240,2100)*envelop(t,.02,.13)
        return finish(filt(y,3100),.55)
    if kind=='santaShock':
        t=time(.42)
        f0=108+52*np.sin(np.pi*t/t[-1])-.19*108*t/t[-1]
        y=formant(t,f0,(560,1260,2450),.34)*envelop(t,.04,.14)
        return finish(y,.60)
    if kind=='santaGrumble':
        t=time(.62)
        y=formant(t,115-31*t/t[-1]+6*np.sin(TAU*7*t),(365,800,1900),.38,.10)
        y*=envelop(t,.064,.15)*(.70+.30*np.cos(TAU*3*t)**2)
        return finish(y,.60)
    if kind=='santaHuff':
        t=time(.46)
        f0=(125+v*9)*(1.08-.52*t/t[-1])
        y=formant(t,f0,(400,1040,2250),.38)*envelop(t,.032,.19)
        y+=.25*band_noise(t,160,1700)*expenv(t,.09,.02)
        return finish(y,.63)
    if kind=='santaHo':
        t=time(.75)
        y=np.zeros_like(t)
        for j,f in enumerate([132,119,104]):
            tt=time(.28)
            add(y,formant(tt,f*(1.2-.28*tt/tt[-1]),(480,930,1950),.16)*envelop(tt,.037,.07),.19*j,1-.15*j)
        return finish(y,.65)
    if kind=='belch':
        t=time(.59+.08*v)
        f0=(123+v*9)*(1-.52*t/t[-1]) + 7*np.sin(TAU*11*t)
        y=formant(t,f0,(300,660,1440),.62,.12)
        y+=.23*band_noise(t,70,950)
        return finish(y * envelop(t,.055,.13)*(0.7+.3*np.sin(TAU*18*t)**2),.72)
    if kind in ('raspberry','gas'):
        t=time(.38+.11*v)
        speed=36+v*3 if kind=='raspberry' else 23+v*6
        flutter=(.1+.90*(.5+.5*np.sin(TAU*(speed*t-7*t*t)))**2)
        y=band_noise(t,250 if kind=='raspberry' else 90,4000 if kind=='raspberry' else 1080)*flutter
        y+=.75*formant(t,100-40*t/t[-1]+v*8,(350,890,1850),.46,.20)*flutter
        return finish(y*envelop(t,.017,.13),.63)
    if kind=='roar':
        t=time(.84+.09*v)
        f0=62-17*t/t[-1]+v*7+8*np.sin(TAU*3*t)
        y=formant(t,f0,(220,440,1150),.65,.2)
        y+=.38*band_noise(t,65,630)*(1+.42*np.sin(TAU*13*t))
        return finish(y*envelop(t,.10,.24),.76)
    raise ValueError(kind)


def boot(heavy=False,v=0):
    d=.35 if heavy else .24; t=time(d)
    y=.59*band_noise(t,200,2300)*expenv(t,.075,.012)
    grit=band_noise(t,950,7200)*expenv(t,.042,.006)*(0.65+.35*np.sin(TAU*(41+v*6)*t)**2)
    y+=.40*grit
    add(y,thud(.19,(70 if heavy else 144)+v*9),.012,.95 if heavy else .40)
    return finish(y,.58 if heavy else .54)


def jingle(v=0):
    t=time(.74)
    y=np.zeros_like(t)
    for j,dt in enumerate([0,.108,.235,.38]):
        q=time(.27)
        base=(1+.06*v+.019*j)
        add(y,ring(q,[(f*base,g,tau) for f,g,tau in [(2197,.45,.057),(3260,.32,.078),(4561,.26,.052),(6102,.16,.035),(7521,.08,.027)]]),dt,.82**j)
        add(y,band_noise(time(.06),2600,9000)*expenv(time(.06),.016),dt,.13)
    return finish(y,.62)


def hz(midi):
    return 440*2**((midi-69)/12)


def bell(note,d=.75):
    t=time(d); f=hz(note)
    return ring(t,[(f,.85,.29),(f*2.004,.23,.17),(f*3.01,.15,.12),(f*4.15,.11,.07),(f*6.01,.06,.035)],.0025)


def sting(kind):
    if kind=='strike':
        notes=[(0,65),(.11,69),(.24,74),(.36,77),(.51,81)]
        chords=[(0,[41,53]),(.36,[53,57,62,65,69])]
        length=1.18
    elif kind=='spare':
        notes=[(0,69),(.12,72),(.25,77)]
        chords=[(.18,[53,60,65,69])]
        length=.85
    elif kind=='final':
        notes=[(0,65),(.13,69),(.28,74),(.44,76),(.55,74),(.71,72),(.85,77)]
        chords=[(0,[41,53,60]),(.43,[48,55,64,69]),(.84,[41,53,57,65,69])]
        length=1.55
    elif kind=='paIdent':
        notes=[(0,74),(.085,72),(.18,77)]
        chords=[];length=.56
    elif kind=='gutter':
        t=time(.64)
        y=.8*formant(t,145*(1-.38*t/t[-1]),(470,930,1750),.08)*envelop(t,.025,.21)
        y+=.4*sine_slide(t,204,107)*envelop(t,.015,.17)
        return finish(y,.57)
    else:
        raise ValueError(kind)
    y=np.zeros(len(time(length)))
    for dt,n in notes:
        add(y,bell(n,.55),dt,.56)
    for dt,ns in chords:
        for n in ns: add(y,organ(n,.46),dt,.23)
    if kind in ('strike','final'):add(y,jingle(0),.18,.18)
    return finish(y,.70,.24)


def organ(note,d):
    t=time(d); f=hz(note)
    vibr=0.008*np.sin(TAU*5.2*t)
    phase=TAU*f*np.cumsum(1+vibr)/SR
    y=np.sin(phase)+.44*np.sin(phase*2.002)+.24*np.sin(phase*3)+.12*np.sin(phase*4.008)
    return y*envelop(t,.027,.12)*(.73+.27*np.exp(-t/.2))*.55


def bass(note,d):
    t=time(d); f=hz(note); ph=TAU*f*np.cumsum(1+.011*np.exp(-t/.042))/SR
    y=(np.sin(ph)+.52*np.sin(ph*2)+.20*np.sin(ph*3)+.08*np.sin(ph*5)*np.exp(-t/.075))
    y*=expenv(t,.22,.007)*envelop(t,.005,.07)
    y+=.14*band_noise(t,540,3150)*expenv(t,.017)
    return y


def brush(d=.21,accent=1):
    t=time(d)
    return (.68*band_noise(t,1000,7600)*expenv(t,.065,.008) +
            .28*ring(t,[(195,.8,.035),(310,.33,.019)])) * accent


def hat(d=.12):
    t=time(d)
    return band_noise(t,4600,13200)*expenv(t,.032,.004)


def build_foley():
    fx={}
    def setgroup(name, group):
        for i,x in enumerate(group): fx[f'{name}{i}']=x
    setgroup('hitBig',[finish(wood(.91+i*.065,True),.86,.19) for i in range(5)])
    setgroup('hitSmall',[finish(wood(1.07+i*.1),.68,.18) for i in range(5)])
    setgroup('glance',[finish(wood(1.46+i*.13),.54,.12) for i in range(3)])
    setgroup('boot',[boot(False,i) for i in range(4)])
    setgroup('bearStep',[boot(True,i) for i in range(3)])
    setgroup('bells',[jingle(i) for i in range(3)])
    for kind,count in [('laugh',4),('mutter',3),('yelp',5),('carry',2),('dodge',3),('santaHuff',3),('santaHo',1),('santaShock',1),('santaGrumble',1),('belch',3),('raspberry',2),('gas',3),('roar',2)]:
        setgroup(kind,[voice_effect(kind,i) for i in range(count)])
    throw=[]
    for v in range(3):
        t=time(.40); y=.53*band_noise(t,280,3200)*envelop(t,.05,.16)*np.sin(np.pi*t/t[-1])
        add(y,thud(.31,93+v*5),.055,1.1)
        add(y,wood(.72+v*.04),.07,.22)
        throw.append(finish(y,.84,.16))
    setgroup('release',throw)
    for v in range(3):
        t=time(.48)
        y=.35*band_noise(t,320,2100)*expenv(t,.13,.01)
        add(y,ring(time(.35),[(180+v*19,.82,.081),(730+v*29,.42,.095),(1340,.3,.061),(2870,.15,.047)]),0)
        add(y,wood(.75),.08,.37)
        fx[f'gutterEntry{v}']=finish(y,.73)
        t=time(.34);y=thud(.34,65+v*8)+.28*band_noise(t,100,1000)*expenv(t,.1)
        fx[f'pit{v}']=finish(y,.75)
        t=time(.45);y=wood(.83+v*.08,True)
        y=np.pad(y,(0,len(t)-len(y)))
        add(y,ring(time(.24),[(360,.7,.095),(579,.25,.073),(1170,.17,.044)]),.09,.50)
        fx[f'bonk{v}']=finish(y,.75)
        t=time(.47)
        y=.23*band_noise(t,250,1700)*envelop(t,.04,.12)*(.7+.3*np.sin(TAU*(38+v*7)*t))
        add(y,ring(time(.32),[(f*(1+v*.07),a,tau) for f,a,tau in [(227,.6,.105),(639,.55,.09),(1129,.42,.07),(2477,.21,.058),(3741,.18,.045)]]),.006)
        add(y,wood(1.7),.13,.32)
        fx[f'clank{v}']=finish(y,.70)
    t=time(.67)
    fx['sweep0']=finish((band_noise(t,250,2700)*(.42+.17*np.sin(TAU*41*t))+.25*np.sin(TAU*112*t))*envelop(t,.10,.15),.50)
    t=time(.36)
    y=.35*band_noise(t,750,5500)*expenv(t,.03)+thud(.36,105)*.65
    add(y,wood(1.72),.011,.52)
    add(y,band_noise(time(.21),350,2000)*envelop(time(.21),.015,.12),.07,.22)
    fx['chomp0']=finish(y,.77)
    t=time(.60)
    y=band_noise(t,450,4000)*envelop(t,.04,.15)*(.4+.25*np.sin(TAU*24*t))
    add(y,ring(time(.27),[(1330,.55,.05),(2160,.4,.08),(3780,.20,.045)]),.11,.6)
    add(y,voice_effect('laugh',1),.22,.44)
    fx['moon0']=finish(y,.61)
    t=time(.35)
    y=band_noise(t,450,4200)*expenv(t,.052)+sine_slide(t,780,150)*expenv(t,.16)*.78
    fx['squish0']=finish(y,.69)
    t=time(.27)
    fx['pop0']=finish(.52*sine_slide(t,240,1140)*expenv(t,.078)+.47*band_noise(t,1000,6200)*expenv(t,.027),.68)
    for kind in ('strike','spare','final','gutter','paIdent'):fx[kind+'0']=sting(kind)
    # A few grumbling spectators, not a stadium crowd.
    for kind in ['cheer','groan']:
        t=time(.98 if kind=='cheer' else .69)
        y=np.zeros(len(t))
        for j in range(4):
            tt=time(.41 if kind=='cheer' else .55)
            f=(145+j*29)*(1+(0.38 if kind=='cheer' else -.42)*tt/tt[-1])
            add(y,formant(tt,f,(560+j*38,1120,2550),.25)*envelop(tt,.05,.18),.08+j*.07,.31)
        fx[kind+'0']=finish(y,.49,.30)
    for name,notes in [('tap',[76]),('lock',[65,72]),('power',[69,76,81])]:
        t=time(.25 if name=='tap' else .36);y=np.zeros(len(t))
        for i,n in enumerate(notes):add(y,bell(n,.24),i*.046,.45)
        add(y,wood(1.9),0,.12)
        fx[name+'0']=finish(y,.42)
    return fx


def periodic(x, fade=.15):
    # Crossfade the final overlap into the opening and return a loop with no splice click.
    n=round(fade*SR)
    a=x[n:-n].copy()
    w=np.linspace(0,1,n)
    a=np.concatenate((a, x[-n:]*(1-w)+x[:n]*w))
    return a


def build_loops():
    loops={}
    for name in ['rollWood','rollGutter']:
        t=time(2.6)
        gutter=name=='rollGutter'
        base=.55*band_noise(t,52,380)*(1+.2*np.sin(TAU*12*t))
        base+=.25*band_noise(t,330,1800 if gutter else 1150)
        base+=.29*np.sin(TAU*62*t+.2*np.sin(TAU*4*t))
        if gutter:base+=.17*np.sin(TAU*128*t)+.18*band_noise(t,1700,3600)*(np.sin(TAU*16*t)**2)
        for dt in np.arange(.075,2.6,.16 if gutter else .27):
            q=time(.05)
            add(base,band_noise(q,300,2800)*expenv(q,.016),dt,.26 if gutter else .14)
        loops[name]=norm(periodic(filt(base,33,'highpass')),.68)
    t=time(7.6)
    air=band_noise(t,70,720)*(.55+.27*np.sin(TAU*.29*t)+.15*np.sin(TAU*.48*t+.6))
    air+=.12*band_noise(t,550,1650)+.17*np.sin(TAU*56*t)+.09*np.sin(TAU*113*t+.2*np.sin(TAU*.24*t))
    for dt in [.8,3.25,5.9]:
        q=time(.4)
        add(air,band_noise(q,250,2900)*expenv(q,.14,.012),dt,.10)
    loops['lodgeAir']=norm(periodic(air,.28),.55)
    return loops


def build_music():
    # Original, deliberately tipsy 16-bar lounge shuffle. F6, secondary
    # dominants and a little minor iv color; no pre-existing holiday melody.
    bpm=108; beat=60/bpm; bars=16; length=round(bars*4*beat*SR)
    bed=np.zeros((length,2)); lead=np.zeros((length,2))
    def place(dst,x,at,amp,pan=0):
        i=round(at*SR)%length
        gains=np.array([math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)])
        a=amp*x[:,None]*gains
        count=min(len(x),length-i)
        dst[i:i+count]+=a[:count]
        if len(x)>count:dst[:len(x)-count]+=a[count:]
    changes=[
        (41,[53,57,60,62], [41,48,50,51]),(43,[53,58,62,65],[43,50,46,47]),
        (48,[52,58,62,67],[48,55,53,52]),(41,[53,57,60,65],[41,48,50,52]),
        (38,[53,57,60,64],[38,45,41,42]),(43,[53,59,62,65],[43,50,53,47]),
        (43,[53,58,62,65],[43,46,50,51]),(48,[52,58,62,69],[48,55,58,52]),
        (41,[53,57,60,62],[41,45,48,50]),(46,[53,58,62,65],[46,53,50,49]),
        (46,[53,58,61,65],[46,53,49,48]),(41,[53,57,60,62],[41,48,45,44]),
        (38,[53,57,60,64],[38,41,45,42]),(43,[53,59,62,65],[43,50,46,47]),
        (48,[52,58,62,67],[48,55,57,59]),(41,[53,57,60,65],[41,48,45,40]),
    ]
    melody=[
        [(0,69,.62),(.667,72,.25),(1.33,74,.40),(2.66,69,.25),(3,67,.55)],
        [(.67,65,.40),(1.667,67,.25),(2.667,70,.8)],
        [(0,67,.48),(1,64,.44),(2.667,62,.28),(3,65,.52)],
        [(.667,69,.54),(2,72,.7)],
        [(0,76,.25),(.667,74,.58),(2,72,.38),(3,69,.5)],
        [(.667,71,.26),(1,74,.6),(2.667,77,.6)],
        [(0,74,.58),(1.667,70,.3),(2.667,67,.45)],
        [(.667,64,.50),(2,67,.36),(3,65,.54)],
        [(0,69,.55),(1.667,72,.28),(2,74,.64)],
        [(0,77,.32),(.667,74,.50),(2,70,.7)],
        [(.667,73,.38),(1.667,70,.38),(2.667,65,.65)],
        [(0,69,.55),(1.667,67,.32),(2,65,.75)],
        [(.667,64,.32),(1.667,69,.42),(2.667,72,.6)],
        [(0,71,.52),(1.667,74,.32),(3,77,.4)],
        [(0,74,.44),(1,70,.40),(2,67,.42),(2.667,64,.36)],
        [(0,65,.55),(1.667,69,.35),(2,77,1.08)],
    ]
    for bar,(_,chord,walk) in enumerate(changes):
        start=bar*4*beat
        for j,n in enumerate(walk):
            dt=start+j*beat+.006*math.sin(bar*2+j*4)
            place(bed,bass(n,.48),dt,.165 if j%2==0 else .13,-.10)
            if j in [0,2]:place(bed,thud(.20,70),dt,.075,0)
            if j in [1,3]:place(bed,brush(.26),dt+.013,.092,.18)
            place(bed,hat(),dt,.042,.36)
            place(bed,hat(.08),dt+2*beat/3,.030,.36)
        for j in ([.67,2.0,3.33] if bar%2==0 else [1.0,2.67]):
            for k,n in enumerate(chord):
                dt=start+j*beat+k*.007
                place(bed,organ(n,.32 if j!=2 else .27),dt,.052,-.46+.07*k)
        if bar in [1,5,9,13]:
            place(bed,jingle(bar%3),start+3.03*beat,.047,.63)
        for j,n,d in melody[bar]:
            dt=start+j*beat+.008*math.sin(bar*3+j)
            # Lead alternates crooked vibraphone and a slightly reed-y organ.
            v=bell(n,d*beat+.38)
            place(lead,v,dt,.115,.20)
            if j in [0,2] or bar%4==3:place(lead,organ(n-12,.40+d*.16),dt+.018,.040,-.18)
    # Room leakage/circular reflections preserve exact loop boundaries.
    for arr in [bed,lead]:
        dry=arr.copy()
        for dt,amp in [(.041,.13),(.083,.09),(.151,.055)]:
            arr+=np.roll(dry,round(dt*SR),axis=0)[:,::-1]*amp
    # A tiny layer of tape-grain warmth on the accompaniment only.
    hum=filt(noise(length),1800)*.0016+.0022*np.sin(TAU*55*np.arange(length)/SR)
    bed+=hum[:,None]
    bed=np.tanh(bed*1.50);lead=np.tanh(lead*1.34)
    bed=norm(bed,.68);lead=norm(lead,.50)
    return bed,lead


def ffmpeg(args, data=None):
    return subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin',*args],
                          input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout


def synth_speech(text, role, scratch):
    # Local Flite stock synthetic speakers, independently processed for each
    # fictional character. No voice cloning or borrowed game dialogue.
    voice,pitch,tempo={'elf':('kal16',1.23,1.10),'santa':('rms',.85,1.17),'radio':('awb',.99,1.12)}[role]
    # Speak acronyms and symbols naturally; keys retain the game's exact caption.
    spoken=text.replace('&',' and ').replace('*','').replace('BRAAAP','Braap').replace('PFFFFT','Pffft')
    spoken=spoken.replace('GUTTERBALL!! HAHAHA!', 'Gutter ball! Ha, ha, ha!')
    spoken=re.sub(r'!{2,}','!',spoken)
    p=scratch/'line.txt';p.write_text(spoken,encoding='utf-8')
    data=ffmpeg(['-f','lavfi','-i',f'flite=textfile={p}:voice={voice}',
                 '-af',f'asetrate={round(16000*pitch)},aresample={VOICE_SR},atempo={tempo}',
                 '-f','f32le','-ac','1','-ar',str(VOICE_SR),'pipe:1'])
    y=np.frombuffer(data,dtype='<f4').astype(float)
    active=np.flatnonzero(np.abs(y)>max(.005,np.max(np.abs(y))*.025))
    if len(active):y=y[max(0,active[0]-round(.018*VOICE_SR)):min(len(y),active[-1]+round(.065*VOICE_SR)+1)]
    cap=2.20 if role=='santa' else 2.45 if role=='elf' else 5.8
    if len(y)>cap*VOICE_SR:
        ratio=len(y)/(cap*VOICE_SR)
        data=ffmpeg(['-f','f32le','-ar',str(VOICE_SR),'-ac','1','-i','pipe:0',
                     '-af',f'atempo={ratio:.6f}','-f','f32le','pipe:1'],y.astype('<f4').tobytes())
        y=np.frombuffer(data,dtype='<f4').astype(float)
    if role=='radio':
        y=filt(y,(310,3520),'bandpass',VOICE_SR,order=2)
        y=np.tanh(y*4.1)
        y+=filt(noise(len(y)),(450,3200),'bandpass',VOICE_SR)*.008
    elif role=='elf':
        y=filt(y,(190,7800),'bandpass',VOICE_SR)
        # Raspy, compressed toy-workshop tone; keep consonants intact.
        y=np.tanh(y*2.7)
        d=round(.008*VOICE_SR); y[d:]+=.08*y[:-d]
    else:
        y=filt(y,(75,6200),'bandpass',VOICE_SR); y=np.tanh(y*2.45)
        d=round(.021*VOICE_SR); y[d:]+=.07*y[:-d]
    return smooth_edges(norm(y,.78 if role!='radio' else .69),sr=VOICE_SR)


def parse_dialogue():
    script=r"""
const fs=require('fs'),vm=require('vm');
let game=fs.readFileSync('game.js','utf8');
function read(name){
 let m=game.match(new RegExp('const '+name+'\\s*=\\s*([\\s\\S]*?);'));
 if(!m)throw Error(name);return vm.runInNewContext('('+m[1]+')');
}
const flatten=o=>Object.values(o).flatMap(v=>Array.isArray(v)?v:flatten(v));
const window={};vm.runInNewContext(fs.readFileSync('lodge.js','utf8'),{window});
const extra=['My cap needs a tune-up!','Fresh air break, boss!','GUTTERBALL!! HAHAHA!',
 'Damn! That was ripe!','Who cut the cheese?','Wind us up, buttercup!'];
console.log(JSON.stringify({elf:[...new Set([...flatten(read('TAUNT_POOLS')),...flatten(read('RUDE_LINES')),...extra])],
 santa:[...new Set(flatten(read('SANTA_LINES')))],
 radio:window.NorthPoleLodge.sponsors.map(a=>({key:a.badge,text:a.name+'. '+a.tagline}))}));
"""
    return json.loads(subprocess.check_output(['node','-e',script],cwd=ROOT,text=True))


def encode_reel(name, clips=None, loop=None, sr=SR, bitrate='48k'):
    """Use silence guards around one-shots, cyclic guards around seamless loops."""
    if clips is not None:
        chunks=[];offset=0;index={}
        for key,x in clips.items():
            pre=round(.10*sr);post=round(.13*sr)
            chunks.append(np.concatenate((np.zeros(pre),x,np.zeros(post))))
            index[key]=[round((offset+pre-round(.025*sr))/sr,6),round((len(x)+round(.095*sr))/sr,6)]
            offset+=len(x)+pre+post
        raw=np.concatenate(chunks)
        meta={'clips':index}
    else:
        guard=round(.32*sr);raw=np.concatenate((loop[-guard:],loop,loop[:guard]),axis=0)
        meta={'loop':[guard/sr,(guard+len(loop))/sr]}
    channels=raw.shape[1] if raw.ndim==2 else 1
    assert np.max(np.abs(raw))<.99 and np.isfinite(raw).all()
    with tempfile.TemporaryDirectory(prefix='eb-reel-') as d:
        p=Path(d)/'reel.mp3'
        ffmpeg(['-f','f32le','-ar',str(sr),'-ac',str(channels),'-i','pipe:0',
                '-c:a','libmp3lame','-b:a',bitrate,'-ar',str(sr),'-ac',str(channels),'-y',str(p)],
               raw.astype('<f4').tobytes())
        encoded=p.read_bytes()
        decoded=np.frombuffer(ffmpeg(['-i',str(p),'-f','f32le','-ar',str(sr),'-ac',str(channels),'pipe:1']),dtype='<f4').reshape(-1,channels)
        assert abs(len(decoded)-len(raw))<=sr*.055, (name,'duration',len(decoded),len(raw))
        assert np.max(np.abs(decoded))<=1.08, (name,'decoded peak',np.max(np.abs(decoded)))
        if clips is not None:
            for key,(start,duration) in meta['clips'].items():
                part=decoded[round(start*sr):round((start+duration)*sr)]
                assert len(part)>sr*.07 and np.max(np.abs(part))>.08,(name,key,'silent or truncated')
    meta.update({'seconds':round(len(raw)/sr,6),'channels':channels,'data':base64.b64encode(encoded).decode('ascii')})
    dest=OUT/(name+'.js')
    dest.write_text('/* Generated original audio reel — tools/build-audio.py */\n'
                    'window.NorthPoleSoundReels=window.NorthPoleSoundReels||{};\n'
                    'window.NorthPoleSoundReels['+json.dumps(name)+']='+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
    print(f'{name:12s} {len(raw)/sr:6.2f}s  {len(encoded)//1024:4d} KiB MP3  peak {np.max(np.abs(decoded)):.2f}',flush=True)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    encode_reel('foley',build_foley(),bitrate='48k')
    for key,loop in build_loops().items():encode_reel(key,loop=loop,bitrate='40k')
    bed,lead=build_music()
    encode_reel('musicBed',loop=bed,bitrate='64k')
    encode_reel('musicLead',loop=lead,bitrate='64k')
    lines=parse_dialogue()
    with tempfile.TemporaryDirectory(prefix='eb-voice-') as d:
        scratch=Path(d)
        for role,items in lines.items():
            entries={}
            for item in items:
                key,caption=(item['key'],item['text']) if role=='radio' else (item,item)
                entries[key]=synth_speech(caption,role,scratch)
            encode_reel(role,entries,sr=VOICE_SR,bitrate='32k')
    print('Total embedded audio:',sum(p.stat().st_size for p in OUT.glob('*.js'))//1024,'KiB',flush=True)


if __name__=='__main__':main()
