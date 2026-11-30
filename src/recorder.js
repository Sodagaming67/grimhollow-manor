// ---------- Gameplay recorder: R starts, R again stops and saves the video ----------
// Records this browser tab (picture, health, messages and sound) and downloads it as
// "Grimhollow Manor alpha test.mp4" (or .webm if this browser can't make mp4).
const NAME = 'Grimhollow Manor alpha test';

let rec = null, chunks = [], stream = null;

// while recording: a red pill in the corner with a blinking dot and how long you've been recording
const style = document.createElement('style');
style.textContent = `
  #rec-badge { position: fixed; top: 14px; right: 16px; z-index: 9999; display: none; align-items: center; gap: 10px;
    padding: 8px 16px; border-radius: 999px; background: rgba(160, 0, 0, 0.85); border: 2px solid #ff5a5a;
    color: #fff; font: bold 20px sans-serif; text-shadow: 1px 1px 2px #000; pointer-events: none; }
  #rec-badge .dot { width: 14px; height: 14px; border-radius: 50%; background: #ff3b3b; box-shadow: 0 0 8px #ff3b3b;
    animation: rec-blink 1s steps(1) infinite; }
  @keyframes rec-blink { 50% { opacity: 0.15; } }
  #rec-msg { position: fixed; left: 50%; top: 40%; transform: translateX(-50%); z-index: 9999; padding: 14px 26px;
    border-radius: 10px; background: rgba(0, 0, 0, 0.75); color: #fff; font: bold 26px sans-serif; text-align: center;
    pointer-events: none; opacity: 0; transition: opacity 0.4s; max-width: calc(100vw - 32px); }
`;
document.head.appendChild(style);
const badge = document.createElement('div');
badge.id = 'rec-badge';
badge.innerHTML = '<span class="dot"></span><span>REC <span class="time">0:00</span></span>';
document.body.appendChild(badge);
const msg = document.createElement('div');
msg.id = 'rec-msg';
document.body.appendChild(msg);
let msgTimer, clock, startedAt = 0;
function say(text, ms = 2500) {
  msg.textContent = text;
  msg.style.opacity = 1;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { msg.style.opacity = 0; }, ms);
}
function showBadge(on) {
  badge.style.display = on ? 'flex' : 'none';
  clearInterval(clock);
  if (!on) return;
  startedAt = performance.now();
  const t = badge.querySelector('.time');
  const tick = () => {
    const s = Math.floor((performance.now() - startedAt) / 1000);
    t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  tick();
  clock = setInterval(tick, 500);
}

function pickType() {
  for (const t of ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

// Every game sound that goes to the speakers is also sent here, so the backup recorder can hear it.
const taps = new Map();   // AudioContext -> MediaStreamAudioDestinationNode
function tapFor(ctx) {
  if (!taps.has(ctx)) taps.set(ctx, ctx.createMediaStreamDestination());
  return taps.get(ctx);
}
const connect = AudioNode.prototype.connect;
AudioNode.prototype.connect = function (dest, ...rest) {
  const out = connect.call(this, dest, ...rest);
  if (dest instanceof AudioDestinationNode) { try { connect.call(this, tapFor(dest.context)); } catch { /* ignore */ } }
  return out;
};

// Backup: record the game picture straight from the 3D canvas, plus the game sound. Needs no permission,
// but things drawn on top of the game (health, messages) aren't in it.
function canvasStream() {
  const canvas = document.getElementById('scene');
  const s = canvas.captureStream(60);
  for (const t of taps.values()) for (const tr of t.stream.getAudioTracks()) s.addTrack(tr);
  return s;
}

let starting = false;
async function start() {
  if (starting) return;
  starting = true;
  let backup = false;
  const asked = performance.now();
  try {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('This browser has no screen recording');
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 60 },
      audio: true,
      preferCurrentTab: true,   // Chrome/Edge: offers "this tab" first
      selfBrowserSurface: 'include',
    });
  } catch (err) {
    // Only a "not allowed" that took you a moment is a real Cancel. Anything else (not supported,
    // blocked straight away) means this browser won't record the tab, so use the backup recorder instead.
    const why = `${err?.name || 'Error'}: ${err?.message || err}`;
    console.warn('Tab recording failed:', why);
    if (err?.name === 'NotAllowedError' && performance.now() - asked > 1500) {
      say('Not recording (you pressed Cancel)');
      starting = false;
      return;
    }
    try { stream = canvasStream(); backup = true; } catch (e2) {
      say(`Can't record in this browser (${why})`, 6000);
      starting = false;
      return;
    }
  }
  starting = false;
  const type = pickType();
  rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 8_000_000 } : undefined);
  chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = save;
  // stopping the share from the browser bar also saves
  stream.getVideoTracks()[0].addEventListener('ended', stop);
  rec.start(1000);
  rec.backup = backup;
  showBadge(true);
  say(backup ? '● Recording the game (backup mode). Press R to stop' : '● Recording started. Press R to stop', 3500);
}

function stop() {
  if (rec && rec.state !== 'inactive') rec.stop();
}

function save() {
  showBadge(false);
  say('Recording saved to your Downloads folder', 4000);
  // don't stop the game's own sound tracks in backup mode
  for (const t of (rec.backup ? stream?.getVideoTracks() : stream?.getTracks()) || []) t.stop();
  const type = rec.mimeType || 'video/webm';
  const blob = new Blob(chunks, { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${NAME}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  rec = null; stream = null; chunks = [];
}

addEventListener('keydown', (e) => {
  if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (rec) stop(); else start();
});
