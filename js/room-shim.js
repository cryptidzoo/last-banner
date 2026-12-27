/* Static-host stand-in for claude.use('room'), adapted from Exclusion Post 9.
   Players discover each other through public Nostr relays and connect peer to peer.
   Last Banner updates presence with partial patches and uses the same peer IDs
   in the shared lobby and in each battle room. */
(function () {
  'use strict';
  if (window.claude && typeof window.claude.use === 'function') return;
  if (!window.Trystero || typeof window.Trystero.joinRoom !== 'function') {
    console.warn('[room-shim] Trystero missing; multiplayer offline');
    return;
  }
  const APP_ID = 'cryptidzoo-last-banner-v1-8c41e7';
  const ICE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  const TURN = window.ROOM_SHIM_TURN || [];
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const me = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');

  async function openRoom(roomId) {
    const tr = window.Trystero.joinRoom({ appId: APP_ID, identity: 'none', rtcConfig: { iceServers: ICE }, turnConfig: TURN }, roomId);
    await tr.getSelf();
    const pres = new Map(); // stable page ID -> presence
    const ids = new Map();  // transport ID -> stable page ID
    const subs = new Set();
    let mine = {}, left = false;
    const act = tr.makeAction('pr');
    const peerObj = id => ({ peer: id, sameTab: id === me, kind: 'viewer', presence: id === me ? mine : pres.get(id) });
    const list = () => [peerObj(me)].concat([...pres.keys()].map(peerObj));
    const emit = (joined, gone) => {
      if (left) return;
      const ch = { peers: list(), joined: joined || [], left: gone || [] };
      subs.forEach(s => { try { s.cb(ch); } catch (e) { console.error(e); } });
    };
    const packet = () => ({ id: me, presence: mine });
    let sending = false, pending = false, waiters = [];
    function pump() {
      if (sending || !pending || left) return;
      const ws = waiters;
      pending = false; waiters = []; sending = true;
      Promise.resolve().then(() => left ? undefined : act.send(packet()))
        .catch(e => console.warn('[room-shim] send failed', e && e.message))
        .finally(() => { sending = false; ws.forEach(r => r()); pump(); });
    }
    act.onMessage((data, ctx) => {
      if (left || !data || typeof data.id !== 'string' || data.id === me ||
          !data.presence || typeof data.presence !== 'object' || Array.isArray(data.presence)) return;
      const transport = ctx.peerId, id = data.id;
      const previous = ids.get(transport);
      if (previous && previous !== id) return;
      ids.set(transport, id);
      const isNew = !pres.has(id);
      pres.set(id, data.presence);
      emit(isNew ? [peerObj(id)] : [], []);
    });
    tr.onPeerJoin(({ peerId }) => {
      if (!left) act.send(packet(), { target: peerId }).catch(() => {});
    });
    tr.onPeerLeave(({ peerId }) => {
      const id = ids.get(peerId);
      ids.delete(peerId);
      if (!id || [...ids.values()].includes(id) || !pres.has(id)) return;
      const p = peerObj(id);
      pres.delete(id);
      emit([], [p]);
    });
    tr.onError(e => console.warn('[room-shim]', roomId, e && e.code, e && e.message));

    const api = {
      onPeers(cb, errCb) {
        const s = { cb, errCb }; subs.add(s);
        setTimeout(() => {
          if (subs.has(s) && !left) {
            try { cb({ peers: list(), joined: list().filter(p => !p.sameTab), left: [] }); }
            catch (e) { console.error(e); }
          }
        }, 0);
        return () => subs.delete(s);
      },
      presence(obj) {
        if (left) return Promise.resolve();
        if (obj == null) mine = {};
        else mine = Object.assign({}, mine, JSON.parse(JSON.stringify(obj)));
        emit([], []);
        return new Promise(res => { pending = true; waiters.push(res); pump(); });
      },
      peers: list,
      onConnection(cb) { setTimeout(() => { try { cb(true); } catch (e) {} }, 0); return () => {}; },
      async join(name) { return openRoom(String(name)); },
      async leave() {
        if (left) return;
        left = true; subs.clear(); pres.clear(); ids.clear();
        waiters.forEach(r => r()); waiters = [];
        await tr.leave();
      }
    };
    return api;
  }

  let lobby = null;
  window.claude = window.claude || {};
  window.claude.use = function (what) {
    if (what !== 'room') return Promise.resolve(null);
    if (!lobby) lobby = openRoom('lobby').catch(e => { lobby = null; throw e; });
    return lobby;
  };
  window.claude.__roomShim = true;
})();
