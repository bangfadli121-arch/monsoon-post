// Keyboard + mouse steering. `pressed` is edge-triggered, consumed once per frame.
export class Input {
  constructor(canvas){
    this.down = new Set(); this.pressed = new Set();
    this.mouseX = null; this.mouseY = null; this.mouseSteer = false;
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if ([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k === ' ' ? 'space' : k);
      this.down.add(k === ' ' ? 'space' : k);
    });
    window.addEventListener('keyup', e => {
      const k = e.key.toLowerCase();
      this.down.delete(k === ' ' ? 'space' : k);
    });
    canvas.addEventListener('mousemove', e => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) / r.width * 2 - 1;
      this.mouseY = (e.clientY - r.top) / r.height * 2 - 1;
    });
    canvas.addEventListener('mousedown', () => { this.mouseSteer = true; this.pressed.add('click'); });
    window.addEventListener('mouseup', () => { this.mouseSteer = false; });
  }
  held(...keys){ return keys.some(k => this.down.has(k)); }
  hit(...keys){ return keys.some(k => this.pressed.has(k)); }
  endFrame(){ this.pressed.clear(); }
}
