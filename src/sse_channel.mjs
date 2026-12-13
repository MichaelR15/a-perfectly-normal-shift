export class SseChannel {
  constructor(response, { maxFrameBytes = 512 * 1024, maxBufferedBytes = 512 * 1024, drainTimeoutMs = 10000 } = {}) {
    this.response = response;
    this.maxFrameBytes = maxFrameBytes;
    this.maxBufferedBytes = maxBufferedBytes;
    this.drainTimeoutMs = drainTimeoutMs;
    this.blocked = false;
    this.closed = false;
    this.state = null;
    this.telemetry = null;
    this.timer = null;
    this.bytesWritten = 0;
    this.framesCoalesced = 0;
    this.onDrain = () => this.drain();
    this.onClose = () => this.dispose();
    this.onError = () => this.close();
    response.on('drain',this.onDrain);
    response.on('close',this.onClose);
    response.on('error',this.onError);
  }

  send(event,payload) {
    if (this.closed) return false;
    if (!['state','telemetry'].includes(event)) throw Error('Unknown stream event');
    const frame=`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    if (Buffer.byteLength(frame)>this.maxFrameBytes) { this.close();return false; }
    if (this.blocked) {
      if (this[event]) this.framesCoalesced++;
      this[event]=frame;
      if (event==='state') this.telemetry=null;
      return false;
    }
    return this.write(frame);
  }

  comment(text='keepalive') {
    if (!this.closed && !this.blocked) this.write(`: ${text}\n\n`);
  }

  write(frame) {
    if (this.closed || this.response.destroyed || this.response.writableEnded) { this.close();return false; }
    try {
      const ready=this.response.write(frame);
      this.bytesWritten+=Buffer.byteLength(frame);
      if (this.response.writableLength>this.maxBufferedBytes) { this.close();return false; }
      if (!ready) {
        this.blocked=true;
        this.timer=setTimeout(()=>this.close(),this.drainTimeoutMs);
        this.timer.unref?.();
      }
      return ready;
    } catch { this.close();return false; }
  }

  drain() {
    if (this.closed) return;
    clearTimeout(this.timer);this.timer=null;this.blocked=false;
    for (const event of ['state','telemetry']) {
      const frame=this[event];this[event]=null;
      if (frame && !this.write(frame)) break;
    }
  }

  close() {
    if (this.closed) return;
    this.dispose();
    this.response.destroy();
  }

  dispose() {
    if (this.closed) return;
    this.closed=true;
    clearTimeout(this.timer);this.timer=null;
    this.state=this.telemetry=null;
    this.response.removeListener('drain',this.onDrain);
    this.response.removeListener('close',this.onClose);
    this.response.removeListener('error',this.onError);
  }
}
