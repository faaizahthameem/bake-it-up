import type { DataConnection, Peer } from 'peerjs';

/** Every message on the wire is a small JSON-able object tagged with `t`. */
export interface Msg { t: string; [k: string]: unknown }

type Handlers = {
  message: (msg: Msg, from: string) => void;
  'peer-joined': (id: string) => void;
  'peer-left': (id: string) => void;
  closed: (reason: string) => void;
};

const PREFIX = 'bakeitup-';
const CONNECT_TIMEOUT = 12000;

export class TransportError extends Error {
  constructor(public code: 'taken' | 'not-found' | 'network' | 'timeout', message: string) { super(message); }
}

/**
 * Star-topology WebRTC transport over PeerJS. The host owns the peer id
 * `bakeitup-<CODE>`; guests connect to it. PeerJS is imported lazily so solo
 * play never downloads it.
 */
export class PeerTransport {
  role: 'host' | 'guest' | null = null;
  myId = '';
  private peer: Peer | null = null;
  private conns = new Map<string, DataConnection>();
  private hostConn: DataConnection | null = null;
  private handlers: { [K in keyof Handlers]: Set<Handlers[K]> } = {
    message: new Set(), 'peer-joined': new Set(), 'peer-left': new Set(), closed: new Set(),
  };
  private destroyed = false;

  on<K extends keyof Handlers>(ev: K, fn: Handlers[K]) { this.handlers[ev].add(fn); }
  private emit<K extends keyof Handlers>(ev: K, ...args: Parameters<Handlers[K]>) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.handlers[ev].forEach((fn) => (fn as any)(...args));
  }

  private async makePeer(id?: string): Promise<Peer> {
    const { Peer } = await import('peerjs');
    return new Promise((resolve, reject) => {
      const peer = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
      const timer = setTimeout(() => { peer.destroy(); reject(new TransportError('timeout', 'The matchmaking service took too long to answer.')); }, CONNECT_TIMEOUT);
      peer.once('open', () => { clearTimeout(timer); resolve(peer); });
      peer.once('error', (e: { type?: string }) => {
        clearTimeout(timer);
        peer.destroy();
        if (e.type === 'unavailable-id') reject(new TransportError('taken', 'That room code is already in use.'));
        else reject(new TransportError('network', 'Couldn’t reach the matchmaking service — check your internet.'));
      });
    });
  }

  async host(code: string) {
    const peer = await this.makePeer(PREFIX + code);
    this.peer = peer; this.role = 'host'; this.myId = peer.id;
    peer.on('connection', (c) => {
      c.on('open', () => { this.conns.set(c.peer, c); this.emit('peer-joined', c.peer); });
      c.on('data', (d) => this.emit('message', d as Msg, c.peer));
      const gone = () => { if (this.conns.delete(c.peer)) this.emit('peer-left', c.peer); };
      c.on('close', gone);
      c.on('error', gone);
    });
    peer.on('disconnected', () => { if (!this.destroyed) peer.reconnect(); });
  }

  async join(code: string) {
    const peer = await this.makePeer();
    this.peer = peer; this.role = 'guest'; this.myId = peer.id;
    await new Promise<void>((resolve, reject) => {
      const c = peer.connect(PREFIX + code, { reliable: true });
      const timer = setTimeout(() => reject(new TransportError('timeout', 'Couldn’t connect to that room — try again.')), CONNECT_TIMEOUT);
      peer.once('error', (e: { type?: string }) => {
        clearTimeout(timer);
        reject(e.type === 'peer-unavailable'
          ? new TransportError('not-found', `No room called ${code} — check the code.`)
          : new TransportError('network', 'Couldn’t reach the matchmaking service — check your internet.'));
      });
      c.on('open', () => { clearTimeout(timer); this.hostConn = c; resolve(); });
      c.on('data', (d) => this.emit('message', d as Msg, c.peer));
      const gone = () => { if (!this.destroyed) this.emit('closed', 'The host left — the room is closed.'); };
      c.on('close', gone);
      c.on('error', gone);
    });
  }

  /** Guest → host. */
  send(msg: Msg) { if (this.hostConn?.open) void this.hostConn.send(msg); }
  /** Host → one guest. */
  sendTo(id: string, msg: Msg) { const c = this.conns.get(id); if (c?.open) void c.send(msg); }
  /** Host → every guest (optionally skipping the original sender). */
  broadcast(msg: Msg, except?: string) {
    for (const [id, c] of this.conns) if (id !== except && c.open) void c.send(msg);
  }
  drop(id: string) { this.conns.get(id)?.close(); this.conns.delete(id); }

  destroy() {
    this.destroyed = true;
    this.hostConn?.close();
    this.conns.forEach((c) => c.close());
    this.conns.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}
