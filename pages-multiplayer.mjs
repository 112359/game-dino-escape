export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const match = /^\/room\/([0-9]{4}|[a-f0-9]{10})$/.exec(url.pathname);
    if (!match) return env.ASSETS.fetch(request);
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    return env.ROOMS.getByName(match[1]).fetch(request);
  }
};
