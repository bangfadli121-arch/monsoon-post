// All sound is synthesised in WebAudio — no files, no network.
export class Sound {
  constructor(){ this.ctx = null; this.muted = false; this.engine = null; }
  ensure(){
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = .5; this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    this.oscA = this.ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = this.ctx.createOscillator(); this.oscB.type = 'square';
    this.oscA.connect(filt); this.oscB.connect(filt); filt.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();
  }
  setEngine(throttle, flying){
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 52 + throttle * 88;
    this.oscA.frequency.setTargetAtTime(f, t, .08);
    this.oscB.frequency.setTargetAtTime(f * 1.5 + 3, t, .08);
    this.engineGain.gain.setTargetAtTime(this.muted || !flying ? 0 : .05 + throttle * .075, t, .12);
  }
  tone(freq, dur, type='sine', vol=.18, slideTo=null, delay=0){
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + .015);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + .05);
  }
  noise(dur, vol=.2, freq=900){
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i=0;i<n;i++) d[i] = (Math.random()*2-1) * (1 - i/n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type='bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }
  ring(perfect){ this.tone(perfect?1180:880,.35,'sine',.2); this.tone(perfect?1770:1320,.4,'sine',.12,null,.07); }
  miss(){ this.tone(220,.3,'triangle',.16,150); }
  drop(){ this.tone(700,.5,'sine',.1,240); }
  splash(){ this.noise(.5,.25,600); }
  thud(hard){ this.noise(hard?.6:.35, hard?.4:.22, 180); this.tone(70,.4,'sine',.3,45); }
  alarm(){ this.tone(980,.16,'square',.07); this.tone(980,.16,'square',.07,null,.2); }
  click(){ this.tone(660,.07,'triangle',.1); }
  win(){ [523,659,784,1046,1318].forEach((f,i)=>this.tone(f,.55,'triangle',.18,null,i*.13)); }
  lose(){ [392,330,262,196].forEach((f,i)=>this.tone(f,.6,'triangle',.16,null,i*.17)); }
}
