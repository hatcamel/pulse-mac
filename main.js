const { app, Tray, Menu, nativeImage } = require("electron");

const TARGETS = {
  Cloudflare: "https://1.1.1.1/cdn-cgi/trace",
  Google: "https://www.google.com/generate_204",
  Apple: "https://captive.apple.com/hotspot-detect.html",
};
let target = "Cloudflare", every = 2000, rtts = [], last = null, warm = true, tray, timer;

const probe = async () => {
  const t = performance.now();
  try {
    const r = await fetch(`${TARGETS[target]}?cb=${t}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    await r.arrayBuffer();
    return performance.now() - t;
  } catch { return null; }
};

const fmt = (v) => (v == null ? "—" : `${Math.round(v)} ms`);

function render() {
  const mean = rtts.reduce((a, b) => a + b, 0) / (rtts.length || 1);
  const jitter = rtts.length > 1 ? rtts.reduce((a, b) => a + Math.abs(b - mean), 0) / rtts.length : null;
  tray.setTitle(`${fmt(last)} · ±${fmt(jitter)}`, { fontType: "monospacedDigit" });
}

async function tick() {
  const ms = await probe();
  last = ms;
  if (ms != null) { if (warm) warm = false; else rtts = [...rtts, ms].slice(-12); }
  render();
  timer = setTimeout(tick, every);
}

function restart() { clearTimeout(timer); rtts = []; last = null; warm = true; menu(); tick(); }

function menu() {
  tray.setContextMenu(Menu.buildFromTemplate([
    ...Object.keys(TARGETS).map((k) => ({ label: k, type: "radio", checked: k === target, click: () => { target = k; restart(); } })),
    { type: "separator" },
    ...[1000, 2000, 5000].map((v) => ({ label: `${v / 1000}s`, type: "radio", checked: v === every, click: () => { every = v; restart(); } })),
    { type: "separator" },
    { label: "Open at login", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { role: "quit" },
  ]));
}

app.dock?.hide();
if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => { tray = new Tray(nativeImage.createEmpty()); menu(); tick(); });
app.on("window-all-closed", () => {});
