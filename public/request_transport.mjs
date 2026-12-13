const CLIENT_KEY = 'shift_client_v073';
const PENDING_KEY = 'shift_pending_v073';
const routes = new Set(['create','join','action','replay','follow-replay']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createRequestClientId(cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.randomUUID === 'function') return cryptoImpl.randomUUID();
  // getRandomValues also works in browser contexts that do not expose randomUUID.
  const bytes = new Uint8Array(16);
  if (typeof cryptoImpl?.getRandomValues !== 'function') throw Error('Secure request identifiers are unavailable in this browser');
  cryptoImpl.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

export class RequestTransport {
  constructor({ storage, fetchImpl = fetch, timeoutMs = 8000, attempts = 3, delay = ms => new Promise(resolve=>setTimeout(resolve,ms)), uuid = createRequestClientId } = {}) {
    this.storage = storage;
    this.fetch = fetchImpl.bind(globalThis);
    this.timeoutMs = timeoutMs;
    this.attempts = attempts;
    this.delay = delay;
    this.memory = new Map();
    this.uuid = uuid;
    const saved = this.read(CLIENT_KEY);
    this.client = saved && uuidPattern.test(saved.id) && Number.isSafeInteger(saved.sequence) && saved.sequence >= 0
      ? saved : { id: uuid(), sequence: 0 };
  }
  read(key) {
    if (this.memory.has(key)) {
      try { return JSON.parse(this.memory.get(key)); } catch { return null; }
    }
    try { return JSON.parse(this.storage?.getItem(key) || 'null'); } catch { return null; }
  }
  write(key, value) {
    const text = JSON.stringify(value);
    this.memory.set(key,text);
    try { this.storage?.setItem(key,text); } catch {}
  }
  pending() {
    const value = this.read(PENDING_KEY);
    return value && routes.has(value.route) && typeof value.requestId === 'string' && value.data && typeof value.data === 'object' ? value : null;
  }
  clearPending(requestId) {
    if (requestId && this.pending()?.requestId !== requestId) return;
    this.memory.set(PENDING_KEY,'null');
    try { this.storage?.removeItem(PENDING_KEY); } catch {}
  }
  async send(route, data, auth, { requestId, role = null } = {}) {
    const post = data !== undefined;
    if (post) {
      if (!routes.has(route)) throw Error('Unsupported game request');
      const pending = this.pending();
      if (pending && pending.requestId !== requestId) throw Object.assign(Error('Confirm the previous action before choosing again.'), { pendingRequest: true });
      if (!requestId) {
        this.client.sequence++;
        this.write(CLIENT_KEY,this.client);
        requestId = `${this.client.id}:${this.client.sequence}`;
      }
      this.write(PENDING_KEY,{route,data,requestId,sessionId:auth?.id || null,role});
    }
    const url = '/api/' + route + (auth?.id ? (route.includes('?') ? '&id=' : '?id=') + encodeURIComponent(auth.id) : '');
    let failure;
    for (let attempt = 0; attempt < this.attempts; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),this.timeoutMs);
      try {
        const response = await this.fetch(url, {
          method: post ? 'POST' : 'GET', signal: controller.signal,
          headers: { ...(auth?.token ? {Authorization:'Bearer '+auth.token} : {}),
            ...(post ? {'Content-Type':'application/json','X-Shift-Request-Id':requestId} : {}) },
          body: post ? JSON.stringify(data) : undefined
        });
        const value = await response.json();
        if (!response.ok) {
          const error = Object.assign(Error(value.error || 'Game request failed'), {status:response.status});
          if (![408,425,429,500,502,503,504].includes(response.status)) {
            if (post) this.clearPending(requestId);
            throw error;
          }
          failure = error;
        } else {
          // Authentication-changing requests clear only after save(auth) succeeds.
          if (post && route === 'action') this.clearPending(requestId);
          return value;
        }
      } catch (error) {
        if (error.status && ![408,425,429,500,502,503,504].includes(error.status)) throw error;
        failure = error;
      } finally { clearTimeout(timeout); }
      if (attempt + 1 < this.attempts) await this.delay(200 * (attempt + 1));
    }
    if (post) throw Object.assign(Error('Connection interrupted. Confirm your last action before choosing again.'), {pendingRequest:true,cause:failure});
    throw failure || Error('Connection interrupted');
  }
}
