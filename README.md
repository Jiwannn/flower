# Eternal Bloom — 3D Anniversary Bouquet Surprise

A romantic, interactive 3D flower bouquet written in **TypeScript** and **Three.js** with a pre-reveal reaction recorder so your girlfriend records a short video or voice message before unwrapping her gift.

## Features

- **Record Before Opening**: Uses the browser `MediaRecorder` API (`Video + Voice` or `Voice Only`) with a live mirrored viewfinder, audio level visualizer, preview playback, re-record, and keepsake download before unlocking the surprise.
- **Realistic 3D Bouquet (38 Stems)**:
  - **Garden Roses** (Velvet Crimson, Blush, Coral Juliet, Ivory Champagne) with multi-whorl golden-angle phyllotaxis petals, reflexed outer lips, calyx sepals, thorns, and compound serrated leaves.
  - **Peonies & Ranunculus** with dense crinkled petals and golden stamen crowns.
  - **Stargazer & Casablanca Lilies** with arched speckled tepals, curved filaments, and pollen anthers.
  - **Baby's Breath & Silver Dollar Eucalyptus** filler stems arranged in a sculpted glass vase with translucent water and a satin ribbon.
- **Interactive Love Notes & Atmospheres**:
  - Tap/click any flower to reveal a personalized love note.
  - Toggle between **Golden Hour**, **Candlelight**, and **Morning Dew** lighting moods.
  - Open the full **Love Letter** drawer, replay/download her recorded reaction, or re-trigger the **Bloom** animation.
  - Gentle procedural Web Audio ambient music (no external audio files required).

## Personalize Your Gift

Edit [`src/config/anniversary.ts`](src/config/anniversary.ts) to customize:
- Her name, your name, and anniversary date
- The love letter salutation, paragraphs, and closing
- The flower-click love notes (`flowerNotes`)

## Run Locally

```bash
npm install
npm run dev
```

To type-check and build for production:

```bash
npm run build
```

> **Note on Camera/Microphone Permissions:** Browsers allow `getUserMedia` on `http://localhost` and `https://` URLs. When hosting online for her to open, deploy over HTTPS (e.g. Vercel, Netlify, or Cloudflare Pages).
