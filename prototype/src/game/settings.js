// Every entry here is read somewhere in the game. Nothing is decorative.
export const DEFAULTS = {
  preset: 'cinematic', quality: 'auto', renderScale: 1, autoScale: true, frameCap: 0, fullscreen: false, motionBlur: 0, fovOffset: 0,
  sensitivity: 1, invertFlight: false, compareToggle: false, sniffToggle: false, landingAssist: true, stabilise: 0.7, reducedMotion: false, muzzle: true,
  textSize: 1, captions: true, hints: true, nonColour: false, volMaster: 0.8, volAmbience: 0.8, volAnimal: 0.8, binds: {},
};
export const DEFAULT_BINDS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', up: 'Space', down: 'KeyQ', fast: 'ShiftLeft', use: 'KeyE', sniff: 'KeyF',
  switch: 'Tab', compare: 'KeyC', split: 'KeyX', hint: 'KeyH', photo: 'KeyP', pause: 'Escape',
};
export const BIND_LABELS = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', up: 'Climb or take off', down: 'Descend', fast: 'Sprint or speed up', use: 'Pick up, drop, land', sniff: 'Sniff', switch: 'Switch animal', compare: 'Compare', split: 'Split view', hint: 'Ask for a hint', photo: 'Photo mode', pause: 'Pause' };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const loadSettings = () => { const s = { ...DEFAULTS, ...read('tte.settings') }; s.binds = { ...DEFAULT_BINDS, ...s.binds }; return s; };
export const saveSettings = (s) => write('tte.settings', s);
export const loadGame = () => { const s = read('tte.save'); return s.version === 1 ? s : null; };
export const saveGame = (s) => write('tte.save', { version: 1, ...s });
export const clearGame = () => { try { localStorage.removeItem('tte.save'); } catch { /* storage unavailable */ } };
export function keyName(c) { return ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Tab: 'Tab', Escape: 'Esc', ControlLeft: 'Ctrl', AltLeft: 'Alt' })[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Arrow/, ''); }
