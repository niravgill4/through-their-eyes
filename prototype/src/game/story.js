// What the player is trying to do. No rendering, so the whole encounter can be tested in node.
// Which marking pays is a rule of this encounter, dealt afresh each time. It is not a claim about real sunflowers.
export function deal(random = Math.random) { const reward = random() < 0.5 ? 'large' : 'small', side = random() < 0.5 ? 'left' : 'right', other = reward === 'large' ? 'small' : 'large'; return { reward, side, uv: { teach: reward, left: side === 'left' ? reward : other, right: side === 'right' ? reward : other } }; }
const TEXT = {
  lift: 'A bee lifts off the seam.', learnt: 'Sweet. This bloom is marked so that you would know it again.', dry: 'Dry. The markings were not the same.', right: 'The same markings, and the same sweetness.', spent: 'An old bloom. Nothing left in it.', drained: 'Already emptied. The others are higher up.', home: 'Home, and the toy with you.', got: 'Canvas, rope, home. It is yours.', not: 'Right shape, wrong smell.', wait: 'Settle on the dark centre to drink.',
};
export class Story {
  constructor(o = {}) { this.random = o.random ?? Math.random; this.begin(o.save); }
  begin(save) { this.stage = save?.stage ?? 'find'; this.dealt = save?.dealt ?? deal(this.random); this.home = save?.home ?? false; this.misses = save?.misses ?? 0; this.idle = 0; this.drink = 0; this.events = []; this.free = save?.free ?? false; this.tried = null; }
  save() { return { stage: this.stage, dealt: this.dealt, home: this.home, misses: this.misses, free: this.free }; }
  emit(kind, text, extra) { this.events.push({ kind, text: text && TEXT[text], ...extra }); }
  get canSwitch() { return this.free || this.stage !== 'find'; }
  dogNear(d) { if (this.stage === 'find' && d < 1.05) { this.stage = 'lifted'; this.idle = 0; this.emit('lift', 'lift'); } }
  becameBee() { if (this.stage === 'lifted') { this.stage = 'learn'; this.idle = 0; } }
  /** Called while the bee rests on a flower. Returns drinking progress 0 to 1. */
  onFlower(id, onDisc, still, dt) {
    if (this.tried !== id) { this.tried = id; this.drink = 0; this.told = false; }
    if (!onDisc || !still) { if (!onDisc && !this.told) { this.told = true; this.emit('wait', 'wait'); } return this.drink; }
    if (this.drink >= 1) return 1; this.drink = Math.min(1, this.drink + dt / 2.4); if (this.drink < 1) return this.drink; this.idle = 0;
    const teach = id === 'teach', pair = id === 'left' || id === 'right';
    if (teach && (this.stage === 'learn' || this.stage === 'lifted')) { this.stage = 'choose'; this.emit('sweet', 'learnt', { id }); }
    else if (teach) this.emit('dry', 'drained', { id });
    else if (pair && this.dealt.uv[id] === this.dealt.reward) { const first = this.stage !== 'known'; if (this.stage === 'learn' || this.stage === 'choose') this.stage = 'known'; this.emit('sweet', 'right', { id, final: first && this.stage === 'known' }); }
    else if (pair) { this.misses++; this.emit('dry', 'dry', { id }); }
    else this.emit('dry', 'spent', { id });
    return 1;
  }
  left() { this.tried = null; this.drink = 0; }
  picked(own) { this.emit('pick', own ? 'got' : 'not'); }
  dropped(z, own) { if (own && !this.home && z > 7.4) { this.home = true; this.emit('home', 'home'); } }
  /** Hints describe where to put attention. They never name the answer unless the player keeps asking. */
  hint(animal, key, nonColour) {
    if (animal === 'dog') { if (this.stage === 'find') return `Something of yours is lying past the tall grass, under two yellow flowers. Hold ${key('sniff')} to follow your nose.`; if (this.stage === 'lifted') return `The bee is still close by. Press ${key('switch')} to go with it.`; return this.home ? 'Nothing is needed of you. Wander.' : 'Your toy could go home, back through the gate.'; }
    if (this.stage === 'learn' || this.stage === 'lifted') return 'A small flower stands low, left of the toy. Fly to its face and settle on the dark centre.';
    if (this.stage === 'choose') { const n = nonColour || this.misses > 0 ? (this.dealt.reward === 'large' ? ' The sweet one was dark almost to its petal tips.' : ' The sweet one had wide bright petal tips around a small dark middle.') : ''; return `Two tall flowers lean over the wash. Fly close until their markings appear.${n} Hold ${key('compare')} to see what a person would.`; }
    return 'You know this patch now. Wander, or go back to the dog.';
  }
  tick(dt) { this.idle += dt; if (this.idle > 75) { this.idle = -60; return true; } return false; }
}
