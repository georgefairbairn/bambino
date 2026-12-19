import numpy as np, wave, sys, os
SR=44100
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def save(name,x):
    x=np.clip(x,-1,1); d=(x*32767*0.9).astype(np.int16)
    with wave.open(os.path.join(out,name),'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes())
t=lambda s: np.arange(int(SR*s))/SR
# whoosh: band-passed noise with swell
n=np.random.default_rng(1).standard_normal(int(SR*0.35))
k=np.exp(-((np.linspace(-1,1,len(n)))**2)*6)
f=np.convolve(n,np.ones(30)/30,'same')-np.convolve(n,np.ones(300)/300,'same')
save('whoosh.wav',f*k*3)
# pop: short pitched blip
tt=t(0.12); save('pop.wav',np.sin(2*np.pi*(880-2400*tt)*tt)*np.exp(-tt*40)*0.8)
# tick
tt=t(0.04); save('tick.wav',np.sin(2*np.pi*1800*tt)*np.exp(-tt*120)*0.5)
# chime (match): two bell partials C6 E6 G6
tt=t(1.4); c=sum(np.sin(2*np.pi*f*tt+0)*np.exp(-tt*a) for f,a in [(1046.5,3),(1318.5,3.5),(1568,4),(2093,6)])
save('chime.wav',c*0.25)
# music bed: soft plucked arpeggio, 96 bpm, Cmaj7 - Am7 - Fmaj7 - G6, 20 s
bpm=96; beat=60/bpm; L=24
bed=np.zeros(int(SR*L))
chords=[[261.63,329.63,392.0,493.88],[220.0,261.63,329.63,392.0],[174.61,220.0,261.63,329.63],[196.0,246.94,293.66,329.63]]
def pluck(f,dur=1.2):
    tt=t(dur); return (np.sin(2*np.pi*f*tt)+0.3*np.sin(2*np.pi*2*f*tt)+0.1*np.sin(2*np.pi*3*f*tt))*np.exp(-tt*3.2)*(1-np.exp(-tt*300))
step=beat/2; i=0; pos=0.0
while pos<L-1.3:
    ch=chords[int(pos/(beat*4))%4]; pat=[0,1,2,3,2,1,2,3]
    f=ch[pat[i%8]]*2
    s=int(pos*SR); p=pluck(f); bed[s:s+len(p)]+=p[:len(bed)-s]*0.18
    if i%8==0:
        b=pluck(ch[0]/2,2.4)*0.22; bed[s:s+len(b)]+=b[:len(bed)-s]
    i+=1; pos+=step
# pad
tt=t(L); pad=np.zeros_like(bed)
for ci in range(int(L/(beat*4))+1):
    ch=chords[ci%4]; s=int(ci*beat*4*SR); e=min(len(bed),s+int(beat*4*SR))
    seg=np.arange(e-s)/SR
    env=np.minimum(1,seg/0.4)*np.minimum(1,(seg[-1]-seg+1e-9)/0.4) if len(seg) else seg
    pad[s:e]+=sum(np.sin(2*np.pi*f*seg) for f in ch)*env*0.03
bed+=pad
fade=np.minimum(1,np.minimum(tt/0.5,(L-tt)/1.5)); bed*=fade
save('bed.wav',bed/np.max(np.abs(bed))*0.6)
