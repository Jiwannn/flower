export type CompositeStage = 'gate' | 'curtain' | 'bouquet';

export interface CompositeDrawState {
  stage: CompositeStage;
  mode: 'video' | 'audio';
  videoEl: HTMLVideoElement | null;
  recipientName: string;
  giftLabel: string;
  activeNote: { species: string; message: string } | null;
}

/**
 * Composites the live 3D bouquet background / reveal curtain together with
 * the user's mirrored face camera PiP and microphone audio into a single
 * recordable MediaStream.
 */
export class CompositeRecorderStream {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private compositeStream: MediaStream | null = null;
  private lastDrawMs = 0;

  constructor() {
    const context = this.canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D composite canvas');
    }
    this.ctx = context;
  }

  public isSupported(): boolean {
    return typeof (this.canvas as HTMLCanvasElement & { captureStream?: unknown }).captureStream === 'function';
  }

  public createStream(
    micAndCamStream: MediaStream | null,
    initialWebglCanvas?: HTMLCanvasElement | null,
    initialState?: CompositeDrawState
  ): MediaStream | null {
    if (!micAndCamStream || micAndCamStream.getTracks().length === 0) {
      return null;
    }

    this.stop();
    this.syncCanvasSize();

    if (initialWebglCanvas && initialState) {
      this.lastDrawMs = 0;
      this.drawFrame(initialWebglCanvas, initialState);
    } else {
      this.ctx.fillStyle = '#140c12';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    const captureFn = (
      this.canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }
    ).captureStream;
    if (typeof captureFn !== 'function') {
      return null;
    }

    const stream = captureFn.call(this.canvas, 30);
    for (const audioTrack of micAndCamStream.getAudioTracks()) {
      stream.addTrack(audioTrack);
    }

    this.compositeStream = stream;
    this.lastDrawMs = 0;
    return stream;
  }

  public drawFrame(webglCanvas: HTMLCanvasElement, state: CompositeDrawState): void {
    const now = performance.now();
    const minIntervalMs = window.innerWidth <= 768 ? 41 : 32; // ~24fps on mobile, ~30fps on desktop
    if (now - this.lastDrawMs < minIntervalMs) return;
    this.lastDrawMs = now;

    this.syncCanvasSize();
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const ctx = this.ctx;

    if (state.stage === 'bouquet') {
      // Draw full 3D bouquet background
      ctx.drawImage(webglCanvas, 0, 0, cw, ch);

      if (state.activeNote) {
        this.drawNoteCard(ctx, cw, ch, state.activeNote.species, state.activeNote.message);
      }
    } else if (state.stage === 'curtain') {
      const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.45, 20, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.7);
      grad.addColorStop(0, '#331927');
      grad.addColorStop(1, '#11080d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e7b5a8';
      ctx.font = `600 ${Math.round(cw * 0.028)}px sans-serif`;
      ctx.fillText(state.recipientName.toUpperCase(), cw * 0.5, ch * 0.45);

      ctx.fillStyle = '#fdf6f2';
      ctx.font = `italic 500 ${Math.round(Math.min(cw * 0.09, 64))}px Georgia, serif`;
      ctx.fillText(state.giftLabel, cw * 0.5, ch * 0.54);
      ctx.restore();
    } else {
      // Pre-open gate stage: show darkened 3D background so flowers aren't spoiled yet,
      // with mirrored face preview (video mode) or voice badge (audio mode)
      ctx.drawImage(webglCanvas, 0, 0, cw, ch);
      ctx.fillStyle = 'rgba(18, 9, 15, 0.72)';
      ctx.fillRect(0, 0, cw, ch);

      if (state.mode === 'video' && state.videoEl && state.videoEl.readyState >= 2) {
        const previewW = Math.round(Math.min(cw * 0.76, 460));
        const previewH = Math.round(previewW * 0.68);
        const px = Math.round((cw - previewW) * 0.5);
        const py = Math.round((ch - previewH) * 0.5);

        ctx.save();
        this.roundRectPath(ctx, px, py, previewW, previewH, 18);
        ctx.clip();
        this.drawMirroredCoverVideo(ctx, state.videoEl, px, py, previewW, previewH);
        ctx.restore();

        ctx.save();
        this.roundRectPath(ctx, px, py, previewW, previewH, 18);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(246, 206, 198, 0.65)';
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e7b5a8';
        ctx.font = `500 ${Math.round(cw * 0.045)}px Georgia, serif`;
        ctx.fillText('♥  Recording Voice  ♥', cw * 0.5, ch * 0.5);
        ctx.restore();
      }
      return;
    }

    // For curtain & bouquet stages: overlay mirrored Face PiP (video) or Voice badge (audio)
    if (state.mode === 'video' && state.videoEl && state.videoEl.readyState >= 2) {
      this.drawFacePip(ctx, state.videoEl, cw, ch);
    } else if (state.mode === 'audio') {
      this.drawVoiceBadge(ctx, cw, ch);
    }
  }

  private drawFacePip(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    cw: number,
    ch: number
  ): void {
    const isPortrait = ch > cw;
    const pipW = Math.round(isPortrait ? cw * 0.3 : Math.min(cw * 0.22, 230));
    const pipH = Math.round(pipW * 1.25);
    const margin = Math.round(Math.min(cw, ch) * 0.035);
    const x = cw - pipW - margin;
    const y = ch - pipH - margin;
    const radius = 18;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;

    this.roundRectPath(ctx, x, y, pipW, pipH, radius);
    ctx.fillStyle = '#140c12';
    ctx.fill();
    ctx.restore();

    ctx.save();
    this.roundRectPath(ctx, x, y, pipW, pipH, radius);
    ctx.clip();
    this.drawMirroredCoverVideo(ctx, video, x, y, pipW, pipH);
    ctx.restore();

    // Soft rose-gold frame
    ctx.save();
    this.roundRectPath(ctx, x, y, pipW, pipH, radius);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(246, 206, 198, 0.85)';
    ctx.stroke();
    ctx.restore();
  }

  private drawVoiceBadge(ctx: CanvasRenderingContext2D, cw: number, ch: number): void {
    const margin = Math.round(Math.min(cw, ch) * 0.035);
    const w = 136;
    const h = 34;
    const x = cw - w - margin;
    const y = ch - h - margin;

    ctx.save();
    this.roundRectPath(ctx, x, y, w, h, 17);
    ctx.fillStyle = 'rgba(34, 18, 28, 0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 110, 134, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ff5670';
    ctx.beginPath();
    ctx.arc(x + 18, y + h * 0.5, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fdf6f2';
    ctx.font = '600 13px sans-serif';
    ctx.fillText('Voice Note', x + 32, y + h * 0.5 + 4.5);
    ctx.restore();
  }

  private drawNoteCard(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    species: string,
    message: string
  ): void {
    const margin = Math.round(Math.min(cw, ch) * 0.035);
    const maxW = Math.min(cw * 0.56, 360);
    const padX = 16;
    const padY = 14;
    const fontSize = cw < 500 ? 14 : 16;

    ctx.save();
    ctx.font = `${fontSize}px Georgia, serif`;
    const words = `“${message}”`.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxW - padX * 2) {
        if (current) lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const lineH = Math.round(fontSize * 1.35);
    const boxH = padY * 2 + 18 + lines.length * lineH;
    const boxY = ch - boxH - margin;

    this.roundRectPath(ctx, margin, boxY, maxW, boxH, 14);
    ctx.fillStyle = 'rgba(34, 18, 28, 0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 199, 138, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#e8c78a';
    ctx.font = '600 10px sans-serif';
    ctx.fillText(species.toUpperCase(), margin + padX, boxY + padY + 8);

    ctx.fillStyle = '#fdf6f2';
    ctx.font = `${fontSize}px Georgia, serif`;
    lines.forEach((line, i) => {
      ctx.fillText(line, margin + padX, boxY + padY + 26 + i * lineH);
    });
    ctx.restore();
  }

  private drawMirroredCoverVideo(
    ctx: CanvasRenderingContext2D,
    video: HTMLVideoElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ): void {
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const targetAspect = dw / Math.max(1, dh);
    const srcAspect = vw / Math.max(1, vh);

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (srcAspect > targetAspect) {
      sw = vh * targetAspect;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / targetAspect;
      sy = (vh - sh) * 0.5;
    }

    ctx.save();
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx.restore();
  }

  private roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private syncCanvasSize(): void {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(320, window.innerHeight);
    const maxEdge = vw <= 768 ? 640 : 1200;
    const scale = Math.min(1, maxEdge / Math.max(vw, vh));

    // Even dimensions ensure compatibility with H.264 / VP9 encoders
    const targetW = Math.max(2, Math.round((vw * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((vh * scale) / 2) * 2);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  public stop(): void {
    if (this.compositeStream) {
      for (const track of this.compositeStream.getVideoTracks()) {
        track.stop();
      }
      this.compositeStream = null;
    }
  }
}
