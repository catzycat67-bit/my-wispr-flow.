# FlowVoice

**FlowVoice** is a fast, mobile-first, open-source Progressive Web App (PWA) alternative to Wispr Flow. It runs as a **100% static frontend-only web app** (React + TypeScript + Vite + Tailwind CSS v4) with **zero backend server**, sending recorded voice audio directly from your browser to the Gemini REST API (`v1beta/models/gemini-3.5-flash-lite:generateContent`) using your own Google AI Studio API key.

## Features

- **Tap-to-Dictate & Hold-to-Dictate:** Large thumb-friendly microphone dock with a live 20-bar Web Audio frequency visualizer and millisecond timer (`< 280ms` tap latches recording; holding submits as soon as you release your thumb).
- **Single-Call Audio-to-Clean-Text:** Cross-device `MediaRecorder` detection (`audio/webm;codecs=opus`, `audio/webm`, `audio/mp4`) converts audio to Base64 `inlineData` and performs transcription + Wispr-style cleanup (removing filler words, resolving mid-sentence self-corrections, fixing punctuation) in one Gemini REST call (`gemini-3.5-flash-lite` default, `gemini-3.8-flash` selectable).
- **5 Quick-Switch Output Modes:**
  - **Clean:** Natural, polished dictation with filler words removed.
  - **Message:** Casual, concise phrasing for WhatsApp, SMS, Slack, and DMs.
  - **Email:** Structured professional email with greeting and sign-off.
  - **Bullets:** Distills rambling thoughts into crisp `- ` bullet points.
  - **Translate:** Speak in any language and output clean text in your target language.
- **Instant Auto-Copy, Editable Workspace & Local History:** Auto-copies finished text to your clipboard (with a 1-tap fallback banner for iOS Safari async clipboard policies), supports **Replace** or **Append** editor modes, and saves past dictations in `localStorage` with search, mode filtering, 1-tap copy, and delete.
- **BYOK Privacy & Custom Dictionary:** Your Gemini API key and comma-separated Custom Dictionary (names, slang, brand terms) stay strictly in browser `localStorage`.
- **Installable Mobile PWA:** Includes `manifest.json`, custom 192/512/Apple Touch icons, `apple-mobile-web-app-capable` standalone tags, safe-area inset padding, and an offline app-shell Service Worker.

## Local Development

```bash
npm install
npm run dev
```

## Static Deployment (Zero Backend Required)

`vite.config.ts` uses `base: './'`, so the static bundle in `dist/` works out of the box on root domains and subpath hosts alike:

```bash
npm run build
```

- **Vercel / Netlify:** Set Build Command to `npm run build` and Output Directory to `dist`.
- **GitHub Pages:** Deploy the `dist/` directory directly via `actions/deploy-pages` or `gh-pages`.
