import { DurableObject } from 'cloudflare:workers';

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok');
    const match = /^\/room\/([0-9]{4}|[a-f0-9]{10})$/.exec(url.pathname);
    if (!match) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    return env.ROOMS.getByName(match[1]).fetch(request);
  }
};

export class GameRoom extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const mode = url.searchParams.get('mode');
    const legacy = url.searchParams.get('create') === '1' && /[a-f0-9]{10}$/.test(url.pathname);
    const create = mode === 'create';
    const resume = mode === 'resume';
    const protocol = request.headers.get('Sec-WebSocket-Protocol') ?? '';
    const token = /^host\.([a-f0-9-]{36})$/.exec(protocol)?.[1];
    const isHost = create || resume || legacy;
    const lease = isHost ? await this.ctx.storage.get('waitingHost') : null;
    const peers = this.ctx.getWebSockets().filter(ws => ws.readyState === WebSocket.OPEN);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const host = peers.find(ws => ws.deserializeAttachment()?.host);
    const occupied = lease?.until > Date.now();
    const unavailable = legacy ? peers.length>0 : isHost
      ? !token || (create ? peers.length > 0 || occupied : !occupied || lease.token !== token || peers.some(ws => ws !== host))
      : !host || peers.length > 1;
    if (unavailable) {
      server.send(JSON.stringify({ type: 'unavailable' }));
      server.close(1000);
    } else {
      if (isHost && !legacy) {
        await this.ctx.storage.put('waitingHost', { token, until: Date.now() + 300_000 });
        if (host) {
          host.serializeAttachment(null);
          host.close(1000);
        }
      }
      server.serializeAttachment({ host: isHost, token, lastState: 0, lastInput: 0 });
      server.send(JSON.stringify({ type: 'seat', host: isHost }));
      if (!isHost) {
        host.send('{"type":"ready"}');
        server.send('{"type":"ready"}');
      }
    }
    return new Response(null, { status: 101, webSocket: client,
      headers: token ? { 'Sec-WebSocket-Protocol': protocol } : undefined });
  }

  webSocketMessage(ws, message) {
    const seat = ws.deserializeAttachment();
    if (!seat || typeof message !== 'string' || message.length > 1800) return;
    let data;
    try { data = JSON.parse(message); } catch { return; }
    if (!data || typeof data !== 'object') return;
    const now = Date.now();
    if (data.type === 'cancel' && seat.host) {
      ws.serializeAttachment({ ...seat, cancelled: true });
      return this.ctx.storage.delete('waitingHost');
    }
    if (data.type === 'state' && seat.host) {
      if ((!data.result && now - seat.lastState < 50) || !Array.isArray(data.values) ||
          data.values.length !== 14 || !data.values.every(Number.isFinite) ||
          ![null, 'won', 'lost'].includes(data.result)) return;
      seat.lastState = now;
    } else if (data.type === 'input' && !seat.host) {
      if (now - seat.lastInput < 20 || !['left', 'right', 'jump', 'crouch', 'stand'].includes(data.action)) return;
      seat.lastInput = now;
    } else if (!(seat.host && data.type === 'round' && typeof data.hostDino === 'boolean')) {
      return;
    } else {
      seat.started = true;
    }
    ws.serializeAttachment(seat);
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== ws && peer.readyState === WebSocket.OPEN && peer.deserializeAttachment()) peer.send(message);
    }
  }

  async webSocketClose(ws) {
    const seat = ws.deserializeAttachment();
    if (!seat) return;
    if (seat.host && seat.token && !seat.cancelled && !seat.started) {
      await this.ctx.storage.put('waitingHost', { token: seat.token, until: Date.now() + 300_000 });
    }
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== ws && peer.readyState === WebSocket.OPEN && peer.deserializeAttachment()) {
        peer.send('{"type":"left"}');
        peer.close(1000);
      }
    }
  }
}
