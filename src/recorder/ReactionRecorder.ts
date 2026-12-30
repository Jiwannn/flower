export type RecordingMode = 'video' | 'audio' | 'gift';

export interface RecordedReaction {
  blob: Blob;
  url: string;
  mimeType: string;
  mode: RecordingMode;
  durationSeconds: number;
  fileExtension: string;
}

export interface RecorderCallbacks {
  onStreamReady: (stream: MediaStream, mode: 'video' | 'audio') => void;
  onStreamError: (message: string) => void;
  onTick: (elapsedSeconds: number) => void;
  onAudioLevel: (levels: number[]) => void;
  onFinished: (recording: RecordedReaction) => void;
  onRecordError?: (message: string) => void;
}

/**
 * Handles camera/microphone (or 3D gift canvas) capture and MediaRecorder
 * lifecycle before and during the gift reveal.
 */
export class ReactionRecorder {
  private mode: 'video' | 'audio' = 'video';
  private activeRecordMode: RecordingMode = 'video';
  private stream: MediaStream | null = null;
  private canvasStream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private timerInterval: number | null = null;
  private startTimeMs = 0;
  private latestRecording: RecordedReaction | null = null;

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private levelRafId: number | null = null;

  constructor(private readonly callbacks: RecorderCallbacks) {}

  public getMode(): 'video' | 'audio' {
    return this.mode;
  }

  public getActiveRecordMode(): RecordingMode {
    return this.activeRecordMode;
  }

  public getStream(): MediaStream | null {
    return this.stream;
  }

  public isRecording(): boolean {
    return this.recorder !== null && this.recorder.state === 'recording';
  }

  public hasLiveStream(): boolean {
    return (
      this.stream !== null &&
      this.stream.getTracks().some((track) => track.readyState === 'live')
    );
  }

  public getLatestRecording(): RecordedReaction | null {
    return this.latestRecording;
  }

  public async setMode(mode: 'video' | 'audio'): Promise<void> {
    this.mode = mode;
    await this.initStream();
  }

  public async initStream(): Promise<boolean> {
    this.stopMediaTracks();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const needsHttps =
        window.location.protocol !== 'https:' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1';
      this.callbacks.onStreamError(
        needsHttps
          ? 'Camera & microphone require HTTPS (open the Vercel link, not a local HTTP IP).'
          : 'This browser does not support camera or microphone recording.'
      );
      return false;
    }

    try {
      const constraints: MediaStreamConstraints =
        this.mode === 'video'
          ? {
              video: {
                facingMode: 'user',
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
              },
            }
          : {
              video: false,
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
              },
            };

      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (this.mode === 'audio') {
        this.setupLevelMonitor(this.stream);
      }
      this.callbacks.onStreamReady(this.stream, this.mode);
      return true;
    } catch (err) {
      const message = this.describeMediaError(err);
      this.callbacks.onStreamError(message);
      return false;
    }
  }

  public startRecording(customStream?: MediaStream, overrideMode?: RecordingMode): boolean {
    if (!this.hasLiveStream() || !this.stream) {
      this.callbacks.onStreamError('Camera or microphone is not ready yet.');
      return false;
    }

    if (customStream) {
      const ok = this.beginRecorder(customStream, overrideMode ?? this.mode);
      if (ok) return true;
      // Fallback to raw camera + mic stream if browser rejects composite canvas+audio MediaRecorder
    }
    return this.beginRecorder(this.stream, this.mode);
  }

  public startCanvasRecording(canvas: HTMLCanvasElement): boolean {
    const captureFn = (
      canvas as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }
    ).captureStream;
    if (typeof captureFn !== 'function') {
      this.callbacks.onRecordError?.('Recording the 3D view is not supported in this browser.');
      return false;
    }
    this.stopCanvasStream();
    this.canvasStream = captureFn.call(canvas, 30);
    return this.beginRecorder(this.canvasStream, 'gift');
  }

  private beginRecorder(targetStream: MediaStream, recordMode: RecordingMode): boolean {
    if (typeof MediaRecorder === 'undefined') {
      this.callbacks.onStreamError('MediaRecorder is unavailable in this browser.');
      return false;
    }

    this.revokeLatestRecording();
    this.chunks = [];
    this.activeRecordMode = recordMode;

    const hasVideoTrack = targetStream.getVideoTracks().length > 0;
    const mimeMode: 'video' | 'audio' = hasVideoTrack ? 'video' : 'audio';
    const mimeType = this.pickSupportedMimeType(mimeMode);
    const options: MediaRecorderOptions = mimeType ? { mimeType } : {};

    try {
      this.recorder = new MediaRecorder(targetStream, options);
    } catch {
      this.recorder = new MediaRecorder(targetStream);
    }

    this.recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.onerror = () => {
      this.callbacks.onRecordError?.('Recording interrupted by the browser.');
    };

    this.recorder.onstop = () => {
      if (this.timerInterval !== null) {
        window.clearInterval(this.timerInterval);
        this.timerInterval = null;
      }
      this.stopCanvasStream();

      const elapsedSeconds = Math.max(1, Math.round((Date.now() - this.startTimeMs) / 1000));
      const finalMime =
        this.recorder?.mimeType ||
        mimeType ||
        (hasVideoTrack ? 'video/webm' : 'audio/webm');
      const blob = new Blob(this.chunks, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const fileExtension = finalMime.includes('mp4') ? 'mp4' : 'webm';

      this.latestRecording = {
        blob,
        url,
        mimeType: finalMime,
        mode: recordMode,
        durationSeconds: elapsedSeconds,
        fileExtension,
      };
      this.callbacks.onFinished(this.latestRecording);
    };

    this.startTimeMs = Date.now();
    this.callbacks.onTick(0);

    try {
      this.recorder.start(500);
    } catch {
      try {
        this.recorder.start();
      } catch {
        this.recorder = null;
        return false;
      }
    }

    this.timerInterval = window.setInterval(() => {
      const secs = Math.floor((Date.now() - this.startTimeMs) / 1000);
      this.callbacks.onTick(secs);
    }, 250);

    return true;
  }

  public stopRecording(): void {
    if (this.timerInterval !== null) {
      window.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.requestData();
      } catch {
        // Some browsers do not support requestData right before stop
      }
      this.recorder.stop();
    }
  }

  public stopMediaTracks(): void {
    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId);
      this.levelRafId = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
      this.analyser = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }

  private stopCanvasStream(): void {
    if (this.canvasStream) {
      for (const track of this.canvasStream.getTracks()) {
        track.stop();
      }
      this.canvasStream = null;
    }
  }

  private revokeLatestRecording(): void {
    if (this.latestRecording) {
      URL.revokeObjectURL(this.latestRecording.url);
      this.latestRecording = null;
    }
  }

  public dispose(): void {
    this.stopRecording();
    this.stopMediaTracks();
    this.stopCanvasStream();
    this.revokeLatestRecording();
  }

  private setupLevelMonitor(stream: MediaStream): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx || stream.getAudioTracks().length === 0) return;

    this.audioCtx = new AudioCtx();
    const source = this.audioCtx.createMediaStreamSource(stream);
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 64;
    source.connect(this.analyser);

    const data = new Uint8Array(this.analyser.frequencyBinCount);

    const sample = () => {
      if (!this.analyser) return;
      this.analyser.getByteFrequencyData(data);
      const bars = [2, 5, 9, 13, 18].map((idx) => Math.min(1, (data[idx] ?? 0) / 180));
      this.callbacks.onAudioLevel(bars);
      this.levelRafId = requestAnimationFrame(sample);
    };
    sample();
  }

  private pickSupportedMimeType(mode: 'video' | 'audio'): string {
    const candidates =
      mode === 'video'
        ? [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
            'video/mp4',
          ]
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];

    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  private describeMediaError(err: unknown): string {
    if (err instanceof DOMException) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        return 'Camera or microphone permission was denied. Allow access in your browser bar and tap "Allow Camera & Mic", or Skip below.';
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        return 'No camera or microphone was detected on this device. Try Voice or Skip below.';
      }
      if (err.name === 'NotReadableError') {
        return 'Your camera is currently being used by another app.';
      }
    }
    return 'Could not access camera/microphone. You can try again or Skip to your gift.';
  }
}
