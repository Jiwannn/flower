import { ANNIVERSARY_CONFIG } from '../config/anniversary';
import { AmbientAudioPlayer } from '../audio/ambientAudio';
import {
  ReactionRecorder,
  type RecordedReaction,
} from '../recorder/ReactionRecorder';
import {
  CompositeRecorderStream,
  type CompositeStage,
} from '../recorder/CompositeRecorder';
import { BouquetScene, type LensPreset, type LightingMood } from '../scene/BouquetScene';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el as T;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export class AppController {
  private readonly sceneContainer = byId<HTMLDivElement>('scene-container');
  private readonly recorderGate = byId<HTMLElement>('recorder-gate');
  private readonly unwrapCurtain = byId<HTMLDivElement>('unwrap-curtain');
  private readonly bouquetHud = byId<HTMLElement>('bouquet-hud');

  // Gate text
  private readonly gateEyebrow = byId<HTMLParagraphElement>('gate-eyebrow');
  private readonly gateTitle = byId<HTMLHeadingElement>('gate-title');
  private readonly gateSubtitle = byId<HTMLParagraphElement>('gate-subtitle');
  private readonly curtainEyebrow = byId<HTMLParagraphElement>('curtain-eyebrow');
  private readonly curtainTitle = byId<HTMLHeadingElement>('curtain-title');

  // Recorder controls & media
  private readonly modeVideoBtn = byId<HTMLButtonElement>('mode-video-btn');
  private readonly modeAudioBtn = byId<HTMLButtonElement>('mode-audio-btn');
  private readonly liveVideo = byId<HTMLVideoElement>('live-video');
  private readonly playbackVideo = byId<HTMLVideoElement>('playback-video');
  private readonly audioVisualizer = byId<HTMLDivElement>('audio-visualizer');
  private readonly audioStatusLabel = byId<HTMLSpanElement>('audio-status-label');
  private readonly playbackAudio = byId<HTMLAudioElement>('playback-audio');
  private readonly cameraPlaceholder = byId<HTMLDivElement>('camera-placeholder');
  private readonly cameraStatusText = byId<HTMLParagraphElement>('camera-status-text');
  private readonly retryMediaBtn = byId<HTMLButtonElement>('retry-media-btn');
  private readonly recBadge = byId<HTMLDivElement>('rec-badge');
  private readonly recTimer = byId<HTMLSpanElement>('rec-timer');
  private readonly recorderError = byId<HTMLParagraphElement>('recorder-error');
  private readonly startRecBtn = byId<HTMLButtonElement>('start-rec-btn');
  private readonly activeRecActions = byId<HTMLDivElement>('active-rec-actions');
  private readonly stopRecBtn = byId<HTMLButtonElement>('stop-rec-btn');
  private readonly openWhileRecBtn = byId<HTMLButtonElement>('open-while-rec-btn');
  private readonly postRecActions = byId<HTMLDivElement>('post-rec-actions');
  private readonly rerecordBtn = byId<HTMLButtonElement>('rerecord-btn');
  private readonly downloadRecLink = byId<HTMLAnchorElement>('download-rec-link');
  private readonly unlockGiftBtn = byId<HTMLButtonElement>('unlock-gift-btn');
  private readonly skipRecBtn = byId<HTMLButtonElement>('skip-rec-btn');
  private readonly livePipBar = byId<HTMLDivElement>('live-pip-bar');
  private readonly hudPipVideo = byId<HTMLVideoElement>('hud-pip-video');
  private readonly hudRecPill = byId<HTMLButtonElement>('hud-rec-pill');
  private readonly hudRecLabel = byId<HTMLSpanElement>('hud-rec-label');
  private readonly levelBars = Array.from(
    document.querySelectorAll<HTMLSpanElement>('.level-bar')
  );

  // HUD & Modals
  private readonly hudDate = byId<HTMLSpanElement>('hud-date');
  private readonly hudHeadline = byId<HTMLHeadingElement>('hud-headline');
  private readonly hudRecordBtn = byId<HTMLButtonElement>('hud-record-btn');
  private readonly tourBtn = byId<HTMLButtonElement>('tour-btn');
  private readonly flowerShowerBtn = byId<HTMLButtonElement>('flower-shower-btn');
  private readonly toggleLetterBtn = byId<HTMLButtonElement>('toggle-letter-btn');
  private readonly viewReactionBtn = byId<HTMLButtonElement>('view-reaction-btn');
  private readonly toggleAudioBtn = byId<HTMLButtonElement>('toggle-audio-btn');
  private readonly lensBtn = byId<HTMLButtonElement>('lens-btn');
  private readonly replayBloomBtn = byId<HTMLButtonElement>('replay-bloom-btn');
  private readonly moodButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.mood-btn')
  );

  private readonly flowerNoteToast = byId<HTMLElement>('flower-note-toast');
  private readonly flowerNoteSpecies = byId<HTMLSpanElement>('flower-note-species');
  private readonly flowerNoteText = byId<HTMLParagraphElement>('flower-note-text');
  private readonly closeNoteBtn = byId<HTMLButtonElement>('close-note-btn');

  private readonly letterModal = byId<HTMLDivElement>('letter-modal');
  private readonly closeLetterBtn = byId<HTMLButtonElement>('close-letter-btn');
  private readonly letterDate = byId<HTMLParagraphElement>('letter-date');
  private readonly letterHeading = byId<HTMLHeadingElement>('letter-heading');
  private readonly letterBody = byId<HTMLDivElement>('letter-body');
  private readonly letterSignature = byId<HTMLParagraphElement>('letter-signature');

  private readonly reactionModal = byId<HTMLDivElement>('reaction-modal');
  private readonly closeReactionBtn = byId<HTMLButtonElement>('close-reaction-btn');
  private readonly modalPlaybackVideo = byId<HTMLVideoElement>('modal-playback-video');
  private readonly modalPlaybackAudio = byId<HTMLAudioElement>('modal-playback-audio');
  private readonly modalDownloadLink = byId<HTMLAnchorElement>('modal-download-link');

  private readonly ambientAudio = new AmbientAudioPlayer();
  private readonly recorder: ReactionRecorder;
  private readonly composite = new CompositeRecorderStream();
  private readonly bouquetScene: BouquetScene;

  private noteHideTimer: number | null = null;
  private isActivelyRecording = false;
  private hasOpenedGift = false;
  private compositeStage: CompositeStage = 'gate';
  private activeNoteForComposite: { species: string; message: string } | null = null;
  private musicDeferredForRecording = false;
  private lensPreset: LensPreset = '50mm';

  constructor() {
    this.populateCopy();

    this.bouquetScene = new BouquetScene(
      this.sceneContainer,
      ANNIVERSARY_CONFIG.flowerNotes.length,
      {
        recipientName: ANNIVERSARY_CONFIG.recipientName,
        tagSubtitle: ANNIVERSARY_CONFIG.tagSubtitle,
        dateLabel: ANNIVERSARY_CONFIG.giftDateLabel,
      },
      (species, noteIndex) => this.showFlowerNote(species, noteIndex)
    );

    this.bouquetScene.setAfterRenderCallback((webglCanvas) => {
      if (!this.isActivelyRecording) return;
      const pipReady =
        !this.hudPipVideo.classList.contains('is-hidden') &&
        this.hudPipVideo.srcObject &&
        this.hudPipVideo.readyState >= 2;
      const activeVideoEl = pipReady ? this.hudPipVideo : this.liveVideo;

      this.composite.drawFrame(webglCanvas, {
        stage: this.compositeStage,
        mode: this.recorder.getMode(),
        videoEl: activeVideoEl,
        recipientName: ANNIVERSARY_CONFIG.recipientName,
        giftLabel: ANNIVERSARY_CONFIG.giftLabel,
        activeNote: this.activeNoteForComposite,
      });
    });

    this.recorder = new ReactionRecorder({
      onStreamReady: (stream, mode) => this.handleStreamReady(stream, mode),
      onStreamError: (msg) => this.handleStreamError(msg),
      onTick: (secs) => {
        const formatted = formatTimer(secs);
        this.recTimer.textContent = formatted;
        this.hudRecLabel.textContent = `${formatted} · Stop`;
      },
      onAudioLevel: (bars) => this.renderAudioLevels(bars),
      onFinished: (recording) => this.handleRecordingFinished(recording),
      onRecordError: () => {
        this.isActivelyRecording = false;
        this.livePipBar.classList.add('is-hidden');
        this.hudRecordBtn.classList.remove('is-hidden');
      },
    });

    this.bindEvents();
    void this.recorder.initStream();
  }

  private populateCopy(): void {
    const cfg = ANNIVERSARY_CONFIG;
    this.gateEyebrow.textContent = cfg.giftLabel;
    this.gateTitle.textContent = cfg.gateTitle;
    this.gateSubtitle.textContent = cfg.gateSubtitle;

    this.curtainEyebrow.textContent = cfg.recipientName;
    this.curtainTitle.textContent = cfg.giftLabel;

    this.hudDate.textContent = cfg.giftDateLabel;
    this.hudHeadline.textContent = cfg.headline;

    this.letterDate.textContent = cfg.giftLabel;
    this.letterHeading.textContent = cfg.letterSalutation;
    this.letterBody.innerHTML = '';
    for (const para of cfg.letterParagraphs) {
      const p = document.createElement('p');
      p.textContent = para;
      this.letterBody.appendChild(p);
    }
    this.letterSignature.textContent = `${cfg.letterClosing} ${cfg.senderName}`;
  }

  private bindEvents(): void {
    this.modeVideoBtn.addEventListener('click', () => void this.switchMode('video'));
    this.modeAudioBtn.addEventListener('click', () => void this.switchMode('audio'));

    this.retryMediaBtn.addEventListener('click', () => {
      this.recorderError.classList.add('is-hidden');
      this.cameraStatusText.textContent = 'Requesting permission…';
      void this.recorder.initStream();
    });

    this.startRecBtn.addEventListener('click', () => this.startRecording());
    this.stopRecBtn.addEventListener('click', () => this.stopRecording());
    this.openWhileRecBtn.addEventListener('click', () => void this.unwrapGift());
    this.hudRecPill.addEventListener('click', () => this.stopRecording());
    this.hudRecordBtn.addEventListener('click', () => void this.startHudRecording());
    this.rerecordBtn.addEventListener('click', () => void this.resetToLivePreview());
    this.unlockGiftBtn.addEventListener('click', () => void this.unwrapGift());
    this.skipRecBtn.addEventListener('click', () => void this.unwrapGift());

    this.tourBtn.addEventListener('click', () => this.bouquetScene.focusNextFlower());
    this.flowerShowerBtn.addEventListener('click', () =>
      this.bouquetScene.triggerFlowerShower()
    );
    this.toggleLetterBtn.addEventListener('click', () =>
      this.letterModal.classList.remove('is-hidden')
    );
    this.closeLetterBtn.addEventListener('click', () =>
      this.letterModal.classList.add('is-hidden')
    );
    this.letterModal.addEventListener('click', (e) => {
      if (e.target === this.letterModal) this.letterModal.classList.add('is-hidden');
    });

    this.viewReactionBtn.addEventListener('click', () => this.openReactionModal());
    this.closeReactionBtn.addEventListener('click', () => this.closeReactionModal());
    this.reactionModal.addEventListener('click', (e) => {
      if (e.target === this.reactionModal) this.closeReactionModal();
    });

    this.toggleAudioBtn.addEventListener('click', () => void this.toggleMusic());
    this.lensBtn.addEventListener('click', () => this.toggleLens());
    this.replayBloomBtn.addEventListener('click', () => this.bouquetScene.triggerBloom());
    this.closeNoteBtn.addEventListener('click', () =>
      this.flowerNoteToast.classList.add('is-hidden')
    );

    for (const btn of this.moodButtons) {
      btn.addEventListener('click', () => {
        const mood = (btn.dataset.mood as LightingMood) || 'golden';
        this.bouquetScene.setMood(mood);
        for (const b of this.moodButtons) {
          b.classList.toggle('is-active', b === btn);
        }
      });
    }
  }

  private async switchMode(mode: 'video' | 'audio'): Promise<void> {
    if (this.recorder.getMode() === mode) return;

    this.modeVideoBtn.classList.toggle('is-active', mode === 'video');
    this.modeVideoBtn.setAttribute('aria-selected', String(mode === 'video'));
    this.modeAudioBtn.classList.toggle('is-active', mode === 'audio');
    this.modeAudioBtn.setAttribute('aria-selected', String(mode === 'audio'));

    this.resetButtonsForIdle();
    this.recorderError.classList.add('is-hidden');
    this.cameraPlaceholder.classList.remove('is-hidden');
    this.cameraStatusText.textContent =
      mode === 'video' ? 'Loading camera…' : 'Loading mic…';

    await this.recorder.setMode(mode);
  }

  private handleStreamReady(stream: MediaStream, mode: 'video' | 'audio'): void {
    this.cameraPlaceholder.classList.add('is-hidden');
    this.retryMediaBtn.classList.add('is-hidden');
    this.recorderError.classList.add('is-hidden');
    this.startRecBtn.disabled = false;

    this.playbackVideo.classList.add('is-hidden');
    this.playbackAudio.classList.add('is-hidden');

    if (mode === 'video') {
      this.audioVisualizer.classList.add('is-hidden');
      this.liveVideo.classList.remove('is-hidden');
      this.liveVideo.srcObject = stream;
      void this.liveVideo.play().catch(() => {});
    } else {
      this.liveVideo.srcObject = null;
      this.liveVideo.classList.add('is-hidden');
      this.audioVisualizer.classList.remove('is-hidden');
      this.audioStatusLabel.textContent = 'Mic ready';
    }
  }

  private handleStreamError(message: string): void {
    this.startRecBtn.disabled = true;
    this.liveVideo.classList.add('is-hidden');
    this.audioVisualizer.classList.add('is-hidden');
    this.cameraPlaceholder.classList.remove('is-hidden');
    this.cameraStatusText.textContent = 'Recording device unavailable';
    this.retryMediaBtn.classList.remove('is-hidden');
    this.recorderError.textContent = message;
    this.recorderError.classList.remove('is-hidden');
  }

  private startRecording(): void {
    if (!this.recorder.hasLiveStream()) {
      this.recorderError.textContent = 'Allow camera & microphone access first before recording.';
      this.recorderError.classList.remove('is-hidden');
      return;
    }

    this.recorderError.classList.add('is-hidden');
    const webglCanvas = this.sceneContainer.querySelector('canvas');
    const compositeStream = this.composite.createStream(
      this.recorder.getStream(),
      webglCanvas,
      {
        stage: this.compositeStage,
        mode: this.recorder.getMode(),
        videoEl: this.liveVideo,
        recipientName: ANNIVERSARY_CONFIG.recipientName,
        giftLabel: ANNIVERSARY_CONFIG.giftLabel,
        activeNote: this.activeNoteForComposite,
      }
    );
    const started = compositeStream
      ? this.recorder.startRecording(compositeStream, this.recorder.getMode())
      : this.recorder.startRecording();
    if (!started) return;

    this.isActivelyRecording = true;
    this.startRecBtn.classList.add('is-hidden');
    this.postRecActions.classList.add('is-hidden');
    this.activeRecActions.classList.remove('is-hidden');
    this.recBadge.classList.remove('is-hidden');
    this.modeVideoBtn.disabled = true;
    this.modeAudioBtn.disabled = true;

    if (this.recorder.getMode() === 'audio') {
      this.audioVisualizer.classList.add('is-recording');
      this.audioStatusLabel.textContent = 'Recording…';
    }
  }

  private async startHudRecording(): Promise<void> {
    if (this.isActivelyRecording) return;

    // Pause ambient audio so mic capture stays clean on mobile
    if (this.ambientAudio.isPlaying()) {
      this.ambientAudio.stop();
      this.updateMusicButton(false);
      this.musicDeferredForRecording = true;
    }

    let started = false;
    if (this.recorder.hasLiveStream() || (await this.recorder.initStream())) {
      const webglCanvas = this.sceneContainer.querySelector('canvas');
      const compositeStream = this.composite.createStream(
        this.recorder.getStream(),
        webglCanvas,
        {
          stage: this.compositeStage,
          mode: this.recorder.getMode(),
          videoEl: this.liveVideo,
          recipientName: ANNIVERSARY_CONFIG.recipientName,
          giftLabel: ANNIVERSARY_CONFIG.giftLabel,
          activeNote: this.activeNoteForComposite,
        }
      );
      started = compositeStream
        ? this.recorder.startRecording(compositeStream, this.recorder.getMode())
        : this.recorder.startRecording();
    } else {
      window.alert(
        'Camera and microphone permission is required to record your face or voice. Please allow it in your browser settings (and make sure the link is HTTPS).'
      );
      if (this.musicDeferredForRecording) {
        this.musicDeferredForRecording = false;
        void this.ambientAudio.start();
        this.updateMusicButton(true);
      }
    }

    if (!started) return;
    this.isActivelyRecording = true;
    this.hudRecordBtn.classList.add('is-hidden');
    this.showLivePipBar();
  }

  private stopRecording(): void {
    this.isActivelyRecording = false;
    this.recorder.stopRecording();
    this.activeRecActions.classList.add('is-hidden');
    this.recBadge.classList.add('is-hidden');
    this.audioVisualizer.classList.remove('is-recording');
    this.modeVideoBtn.disabled = false;
    this.modeAudioBtn.disabled = false;
  }

  private handleRecordingFinished(recording: RecordedReaction): void {
    this.isActivelyRecording = false;
    this.composite.stop();
    this.livePipBar.classList.add('is-hidden');
    this.hudPipVideo.srcObject = null;
    this.hudPipVideo.classList.add('is-hidden');

    if (this.hasOpenedGift) {
      this.recorder.stopMediaTracks();
      this.hudRecordBtn.classList.remove('is-hidden');
      if (this.musicDeferredForRecording) {
        this.musicDeferredForRecording = false;
        void this.ambientAudio.start();
        this.updateMusicButton(true);
      }
    } else {
      this.postRecActions.classList.remove('is-hidden');
      this.downloadRecLink.href = recording.url;
      this.downloadRecLink.download = `surprise-reaction.${recording.fileExtension}`;
      this.downloadRecLink.textContent = 'Save';

      this.liveVideo.classList.add('is-hidden');
      this.audioVisualizer.classList.add('is-hidden');
      this.playbackVideo.src = recording.url;
      this.playbackVideo.classList.remove('is-hidden');
    }

    this.viewReactionBtn.classList.remove('is-hidden');
  }

  private showLivePipBar(): void {
    const activeMode = this.recorder.getActiveRecordMode();
    const stream = this.recorder.getStream();
    if (activeMode === 'video' && stream) {
      this.hudPipVideo.srcObject = stream;
      this.hudPipVideo.classList.remove('is-hidden');
      void this.hudPipVideo.play().catch(() => {});
    } else {
      this.hudPipVideo.srcObject = null;
      this.hudPipVideo.classList.add('is-hidden');
    }
    this.livePipBar.classList.remove('is-hidden');
  }

  private async resetToLivePreview(): Promise<void> {
    this.resetButtonsForIdle();
    await this.recorder.initStream();
  }

  private resetButtonsForIdle(): void {
    this.postRecActions.classList.add('is-hidden');
    this.activeRecActions.classList.add('is-hidden');
    this.recBadge.classList.add('is-hidden');
    this.startRecBtn.classList.remove('is-hidden');
    this.playbackVideo.pause();
    this.playbackAudio.pause();
  }

  private renderAudioLevels(bars: number[]): void {
    for (let i = 0; i < this.levelBars.length; i++) {
      const level = bars[i] ?? 0;
      const heightPx = Math.round(6 + level * 22);
      this.levelBars[i].style.height = `${heightPx}px`;
    }
  }

  private async unwrapGift(): Promise<void> {
    if (this.hasOpenedGift) return;
    this.hasOpenedGift = true;

    const keepRecordingDuringReveal = this.isActivelyRecording;
    this.playbackVideo.pause();
    this.playbackAudio.pause();

    if (keepRecordingDuringReveal) {
      // Mount live camera PiP BEFORE hiding the gate so mobile browsers never pause the camera stream
      this.showLivePipBar();
      this.hudRecordBtn.classList.add('is-hidden');
      this.musicDeferredForRecording = true;
    } else {
      this.recorder.stopMediaTracks();
      await this.ambientAudio.start();
      this.updateMusicButton(true);
    }

    // Show solid opaque curtain immediately behind the gate so flowers never peek through
    this.unwrapCurtain.classList.remove('is-hidden');
    this.unwrapCurtain.classList.add('is-visible');
    this.compositeStage = 'curtain';
    this.recorderGate.classList.add('is-leaving');

    window.setTimeout(() => {
      this.recorderGate.classList.add('is-hidden');
      this.bouquetHud.classList.remove('is-hidden');
      this.compositeStage = 'bouquet';
      this.bouquetScene.triggerBloom();

      requestAnimationFrame(() => {
        this.bouquetHud.classList.add('is-visible');
        this.unwrapCurtain.classList.remove('is-visible');
      });

      window.setTimeout(() => {
        this.unwrapCurtain.classList.add('is-hidden');
      }, 950);

      window.setTimeout(() => {
        this.showFlowerNote(ANNIVERSARY_CONFIG.flowerNotes[0].species, 0);
      }, 4400);
    }, 3000);
  }

  private showFlowerNote(species: string, noteIndex: number): void {
    const notes = ANNIVERSARY_CONFIG.flowerNotes;
    const note = notes[noteIndex % notes.length];
    const resolvedSpecies = species || note.species;
    this.activeNoteForComposite = { species: resolvedSpecies, message: note.message };
    this.flowerNoteSpecies.textContent = resolvedSpecies;
    this.flowerNoteText.textContent = `“${note.message}”`;
    this.flowerNoteToast.classList.remove('is-hidden');

    if (this.noteHideTimer !== null) {
      window.clearTimeout(this.noteHideTimer);
    }
    this.noteHideTimer = window.setTimeout(() => {
      this.flowerNoteToast.classList.add('is-hidden');
      this.activeNoteForComposite = null;
    }, 7500);
  }

  private openReactionModal(): void {
    const rec = this.recorder.getLatestRecording();
    if (!rec) return;

    this.modalDownloadLink.href = rec.url;
    this.modalDownloadLink.download = `surprise-reaction.${rec.fileExtension}`;

    if (rec.mode === 'audio' && !rec.mimeType.startsWith('video/')) {
      this.modalPlaybackVideo.classList.add('is-hidden');
      this.modalPlaybackAudio.src = rec.url;
      this.modalPlaybackAudio.classList.remove('is-hidden');
    } else {
      this.modalPlaybackAudio.classList.add('is-hidden');
      this.modalPlaybackVideo.src = rec.url;
      this.modalPlaybackVideo.classList.remove('is-hidden');
    }

    this.reactionModal.classList.remove('is-hidden');
  }

  private closeReactionModal(): void {
    this.modalPlaybackVideo.pause();
    this.modalPlaybackAudio.pause();
    this.reactionModal.classList.add('is-hidden');
  }

  private toggleLens(): void {
    this.lensPreset = this.lensPreset === '50mm' ? '85mm' : '50mm';
    this.bouquetScene.setLensPreset(this.lensPreset);
    this.lensBtn.textContent = `Lens: ${this.lensPreset}`;
  }

  private async toggleMusic(): Promise<void> {
    const playing = await this.ambientAudio.toggle();
    this.updateMusicButton(playing);
  }

  private updateMusicButton(playing: boolean): void {
    this.toggleAudioBtn.textContent = playing ? 'Music: On' : 'Music: Off';
    this.toggleAudioBtn.setAttribute('aria-pressed', String(playing));
  }

  public dispose(): void {
    if (this.noteHideTimer !== null) {
      window.clearTimeout(this.noteHideTimer);
      this.noteHideTimer = null;
    }
    this.composite.stop();
    this.recorder.dispose();
    this.ambientAudio.dispose();
    this.bouquetScene.dispose();
  }
}
