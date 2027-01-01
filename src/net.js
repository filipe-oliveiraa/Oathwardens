// Peer-to-peer connection by room code. PeerJS only introduces the two browsers to each other;
// after that, game data goes straight between them.
import { Peer } from 'peerjs';
import { PROTOCOL } from './sim/data.js';

const PREFIX = 'oathwardens-v1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => ABC[n % ABC.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 14) || 'Warden';

// ?peer=host:port uses your own PeerJS server instead of the public one.
function options() {
  const q = new URLSearchParams(location.search).get('peer');
  if (!q) return { debug: 1 };
  const [host, port] = q.split(':');
  return { host, port: +port || 443, path: '/', secure: location.protocol === 'https:', debug: 1 };
}
const TEXT = {
  'peer-unavailable': 'No room with that code. Check it, and that your ally still has the game open.',
  network: 'Could not reach the matchmaking server. Check your connection and try again.',
  'server-error': 'The matchmaking server is not answering. Try again in a minute.',
  'browser-incompatible': 'This browser cannot make direct connections. Try Chrome, Edge or Firefox.',
  webrtc: 'The two browsers could not connect directly. A strict network or VPN can cause this.',
};
export const netError = (e) => TEXT[e && e.type] || TEXT.webrtc;

class Link {
  constructor() { this.on = {}; this.seen = 0; }
  emit(k, ...a) { this.on[k] && this.on[k](...a); }
  watch(conn) {
    this.conn = conn; this.seen = Date.now();
    conn.on('data', (m) => { if (this.conn !== conn) return; this.seen = Date.now(); if (m && typeof m === 'object' && m.t !== 'beat') this.emit('msg', m); });
    const gone = () => { if (this.conn === conn) { this.conn = null; clearInterval(this.hb); this.emit('left'); } };
    conn.on('close', gone); conn.on('error', gone);
    clearInterval(this.hb);
    this.hb = setInterval(() => { this.send({ t: 'beat' }); if (Date.now() - this.seen > 12000) { conn.close(); gone(); } }, 2000);
  }
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
  get open() { return !!(this.conn && this.conn.open); }
  close() { clearInterval(this.hb); this.on = {}; try { this.peer && this.peer.destroy(); } catch {} this.conn = null; }
}

export class HostLink extends Link {
  open_(tries = 0) {
    this.code = newCode();
    const peer = (this.peer = new Peer(PREFIX + this.code, options()));
    peer.on('open', () => this.emit('code', this.code));
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && tries < 4) { peer.destroy(); this.open_(tries + 1); } else if (!this.open) this.emit('fail', e); });
    // Losing the matchmaking server does not end a game in progress, but the ally needs it to rejoin.
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500));
    peer.on('connection', (c) => c.on('open', () => {
      if (this.open) { c.send({ t: 'no', why: 'That room already has two players.' }); setTimeout(() => c.close(), 400); return; }
      if (!c.metadata || c.metadata.v !== PROTOCOL) { c.send({ t: 'no', why: 'You two have different versions of the game. Reload the page or use the same file.' }); setTimeout(() => c.close(), 400); return; }
      this.watch(c); this.emit('joined', { name: cleanName(c.metadata.name) });
    }));
    return this;
  }
}
export class GuestLink extends Link {
  join(code, name) {
    const peer = (this.peer = new Peer(options())); let ok = false;
    const fail = (e) => { if (!ok) { ok = true; clearTimeout(t); this.emit('fail', e); } };
    const t = setTimeout(() => fail({ type: 'webrtc' }), 20000);
    peer.on('error', fail);
    peer.on('open', () => {
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { v: PROTOCOL, name } });
      c.on('open', () => { if (ok) return; ok = true; clearTimeout(t); this.watch(c); this.emit('open'); });
      c.on('error', fail);
    });
    return this;
  }
}
