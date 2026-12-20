// Per warm server instance. A shared store is needed for a deployment-wide cap.
const windows = new Map<string, { count: number; end: number }>();
const minute = 60_000;
const maxClients = 10000;
export function retrySeconds(client: string, now = Date.now(), limit = 30) {
  let window = windows.get(client);
  if (!window || window.end <= now) {
    if (windows.size >= maxClients) {
      for (const [key, value] of windows)
        if (value.end <= now) windows.delete(key);
      if (windows.size >= maxClients) return 60;
    }
    window = { count: 0, end: now + minute };
    windows.set(client, window);
  }
  window.count++;
  if (window.count <= limit) return 0;
  return Math.ceil((window.end - now) / 1000);
}
