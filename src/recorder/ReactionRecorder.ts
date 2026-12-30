export type RecordingMode = 'video' | 'audio';

export interface RecordedReaction {
  blob: Blob;
  url: string;
  mimeType: string;
  mode: RecordingMode;
  durationSeconds: number;
  fileExtension: string;
}

export interface RecorderCallbacks {
  onStreamReady: (stream: MediaStream, mode: RecordingMode) => void;
  onStreamError: (message: string) => void;
  onTick: (elapsedSeconds: number) => void;
  onAudioLevel: (levels: number[]) => void;
  onFinished: (recording: RecordedReaction) => void;
}

/**
 * Handles camera/microphone capture and MediaRecorder lifecycle
 * before the recipient opens the 3D flower gift.
 */
export class ReactionRecorder {
  private mode: RecordingMode = 'video';
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private timerInterval: number | null = null;
  private startTimeMs = 0;
  private latestRecording: RecordedReaction | null = null;

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private levelRafId: number | null = null;

  constructor(private readonly callbacks: RecorderCallbacks) {}

  public getMode(): RecordingMode {
    return this.mode;
  }

  public getLatestRecording(): RecordedReaction | null {
    return this.latestRecording;
  }

  public async setMode(mode: RecordingMode): Promise<void> {
    this.mode = mode;
    await this.initStream();
  }

  public async initStream(): Promise<boolean> {
    this.stopMediaTracks();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onStreamError(
        'This browser does not support camera or microphone recording. You can still open your gift below.'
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
      this.setupLevelMonitor(this.stream);
      this.callbacks.onStreamReady(this.stream, this.mode);
      return true;
    } catch (err) {
      const message = this.describeMediaError(err);
      this.callbacks.onStreamError(message);
      return false;
    }
  }

  public startRecording(): boolean {
    if (!this.stream) {
      this.callbacks.onStreamError('Camera or microphone is not ready yet.');
      return false;
    }
    if (typeof MediaRecorder === 'undefined') {
      this.callbacks.onStreamError('MediaRecorder is unavailable in this browser.');
      return false;
    }

    this.revokeLatestRecording();
    this.chunks = [];

    const mimeType = this.pickSupportedMimeType(this.mode);
    const options: MediaRecorderOptions = mimeType ? { mimeType } : {};

    try {
      this.recorder = new MediaRecorder(this.stream, options);
    } catch {
      this.recorder = new MediaRecorder(this.stream);
    }

    this.recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.onstop = () => {
      const elapsedSeconds = Math.max(1, Math.round((Date.now() - this.startTimeMs) / 1000));
      const finalMime =
        this.recorder?.mimeType || mimeType || (this.mode === 'video' ? 'video/webm' : 'audio/webm');
      const blob = new Blob(this.chunks, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const fileExtension = finalMime.includes('mp4') ? 'mp4' : 'webm';

      this.latestRecording = {
        blob,
        url,
        mimeType: finalMime,
        mode: this.mode,
        durationSeconds: elapsedSeconds,
        fileExtension,
      };
      this.callbacks.onFinished(this.latestRecording);
    };

    this.startTimeMs = Date.now();
    this.callbacks.onTick(0);
    this.recorder.start(250);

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

  private revokeLatestRecording(): void {
    if (this.latestRecording) {
      URL.revokeObjectURL(this.latestRecording.url);
      this.latestRecording = null;
    }
  }

  public dispose(): void {
    this.stopRecording();
    this.stopMediaTracks();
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

  private pickSupportedMimeType(mode: RecordingMode): string {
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
        return 'Camera or microphone permission was denied. Allow access in your browser bar and tap "Enable Camera & Mic", or continue below.';
      }
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        return 'No camera or microphone was detected on this device. Try Voice Only or continue below.';
      }
      if (err.name === 'NotReadableError') {
        return 'Your camera is currently being used by another app.';
      }
    }
    return 'Could not access camera/microphone. You can try again or continue to your gift.';
  }
}
