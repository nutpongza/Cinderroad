// Anonymous play statistics, sent to PostHog. See ANALYTICS.md for the event list.
// Nothing here may ever break or slow the game: every failure is silently ignored.
import { POSTHOG_KEY, POSTHOG_HOST } from './config.js';
import { version } from '../package.json';

const ID = 'cinderroad-player', OFF = 'cinderroad-no-stats';
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
export const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);

const query = new URLSearchParams(location.search);
const debug = query.has('debug'); // print events to the console
const local = ['', 'localhost', '127.0.0.1'].includes(location.hostname); // your own testing is not counted
const browserSaysNo = navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;

export const available = !!POSTHOG_KEY && !browserSaysNo;
export const enabled = () => available && read(OFF) !== '1';
const sending = () => enabled() && (!local || query.has('analytics'));

let player = null, queue = [], session = newId(), seconds = 0, shownAt = document.hidden ? null : Date.now(), hiddenAt = 0, errors = 0;

function who() {
  if (!player) {
    try { player = JSON.parse(read(ID)); } catch { /* replaced below */ }
    const isNew = !player?.id;
    if (isNew) player = { id: newId(), first: today() };
    player.isNew = isNew;
    write(ID, JSON.stringify({ id: player.id, first: player.first }));
  }
  return player;
}

export function track(event, props = {}) {
  if (!debug && !sending()) return;
  const p = who();
  const properties = {
    distinct_id: p.id, $process_person_profile: false, session, version,
    site: location.hostname || 'file', first_seen: p.first, new_player: p.isNew,
    touch: matchMedia('(pointer: coarse)').matches, width: innerWidth, height: innerHeight, language: navigator.language,
    ...props,
  };
  if (debug) console.log('[stats]', event, properties);
  if (sending()) { queue.push({ event, properties, timestamp: new Date().toISOString() }); if (queue.length >= 20) flush(); }
}

export function flush() {
  if (!queue.length || !sending()) return;
  const batch = queue.splice(0);
  try {
    fetch(`${POSTHOG_HOST}/batch/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: POSTHOG_KEY, batch }), keepalive: true }).catch(() => {});
  } catch { /* offline or blocked */ }
}

// The player's own on/off switch.
export function setEnabled(on) {
  write(OFF, on ? null : '1');
  if (!on) { queue = []; player = null; write(ID, null); }
}

// Time the page was actually on screen. A break of 30 minutes starts a new session.
function pause() {
  if (shownAt === null) return;
  seconds += (Date.now() - shownAt) / 1000; shownAt = null; hiddenAt = Date.now();
  track('session_time', { seconds: Math.round(seconds) }); flush();
}
function resume() {
  if (shownAt !== null) return;
  shownAt = Date.now();
  if (shownAt - hiddenAt > 30 * 60e3) { session = newId(); seconds = 0; track('session_start'); }
}
function failure(message, where) {
  if (errors++ >= 5) return;
  track('client_error', { message: String(message).slice(0, 300), where }); flush();
}

addEventListener('error', e => failure(e.message, `${e.lineno}:${e.colno}`));
addEventListener('unhandledrejection', e => failure(e.reason?.message || e.reason, 'promise'));
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
addEventListener('pagehide', pause);
addEventListener('pageshow', () => { if (!document.hidden) resume(); });
setInterval(flush, 10000);
track('session_start');
