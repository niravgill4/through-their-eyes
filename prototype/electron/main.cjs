// Desktop shell. Loads the single built page from disk. No network, no Node access for the page.
const { app, BrowserWindow, Menu, ipcMain, shell, session } = require('electron'); const path = require('node:path');
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND'); // the game itself never needs the network
const page = path.join(__dirname, '..', 'dist', 'index.html');
if (!app.requestSingleInstanceLock()) app.quit();
let win; app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // otherwise Ctrl+W and Ctrl+R act on the window during play
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_, name, done) => done(name === 'pointerLock' || name === 'fullscreen'));
  win = new BrowserWindow({ width: process.argv.includes('--selftest') ? 800 : 1600, height: process.argv.includes('--selftest') ? 450 : 900, minWidth: 800, minHeight: 450, backgroundColor: '#14120f', title: 'Through Their Eyes', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: true, spellcheck: false } });
  if (!process.argv.includes('--selftest')) win.maximize();
  win.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; }); // field guide sources
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  win.loadFile(page, process.argv.includes('--selftest') ? { query: { test: '1' } } : {});
  if (process.argv.includes('--selftest')) win.webContents.once('did-finish-load', () => win.webContents.executeJavaScript("new Promise((r)=>{const t=setInterval(()=>{if(globalThis.game?.mode==='title'){clearInterval(t);game.begin('new');for(let i=0;i<30;i++)game.tick(1/30);r(JSON.stringify({mode:game.mode,canQuit:game.canQuit,errors:game.errors.length}))}},300)})").then((x) => { console.log('SELFTEST', x); app.quit(); }));
});
ipcMain.on('quit', () => app.quit()); app.on('window-all-closed', () => app.quit());
