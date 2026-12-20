<div align="center">

<br />

# 💎 DUAL PRISM SLIME

### *Mirrored Dual-Lane 3D Jelly Runner • 2P Split-Control Co-op • YouTube Playables Ready*

[![Play Live](https://img.shields.io/badge/▶%20PLAY%20LIVE-GitHub%20Pages-ff3eb5?style=for-the-badge&labelColor=1b0d36)](https://tigergaming08319.github.io/Dual-Prism-Slime/)
[![YouTube Playables](https://img.shields.io/badge/YouTube%20Playables-SDK%20v1-ff0000?style=for-the-badge&logo=youtube&logoColor=white)](https://developers.google.com/youtube/gaming/playables)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.186.1-111111?style=for-the-badge&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Howler.js](https://img.shields.io/badge/Audio-Howler%20%2B%20Web%20Audio-20e3ff?style=for-the-badge&labelColor=1b0d36)](https://howlerjs.com/)

<p>
  Command twin luminous jelly slimes racing down parallel neon-crystal highways.<br />
  Weave mirrored hazards solo or team up in 2-Player Split-Control Co-op, fuse into a <strong>3s Merge-Smash</strong> juggernaut, unleash the <strong>Hyper Team Super Beam</strong>, and shatter towering Prism Bosses across 50+ progressive levels.
</p>

[🎮 **Play Live on GitHub Pages**](https://tigergaming08319.github.io/Dual-Prism-Slime/) •
[✨ **Features**](#-features) •
[🕹️ **Controls**](#-controls) •
[📺 **YouTube Playables SDK**](#-youtube-playables-sdk-v1) •
[🛠️ **Build & Run**](#-build--local-development)

</div>

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌈 Dual-Lane Action &amp; Merge Mechanics</h3>
      <ul>
        <li><strong>Solo Mirrored Runner:</strong> Steer Slime A and Slime B in opposite mirrored directions simultaneously across parallel 3-sublane tracks.</li>
        <li><strong>Merge-Smash (3.0s):</strong> Fuse both slimes into one giant rainbow prism titan that smashes through crystal walls and dynamic barriers.</li>
        <li><strong>Hyper Team Super Beam:</strong> Collect crystals and hit <em>Sync Bonuses</em> to charge the shared meter to 100%, then unleash a forward prism beam that clears obstacles and triggers <strong>Core Break</strong> interrupts.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🤝 2-Player Split-Control Co-op &amp; Stages</h3>
      <ul>
        <li><strong>Independent Dual Controls:</strong> Player 1 (Slime A) and Player 2 (Slime B) steer independently on shared keyboard, split-screen touch, or dual gamepads.</li>
        <li><strong>3 Themed Co-op Stages:</strong> Race through <em>Neon Prism Factory</em>, <em>Gravity Rift Canyon</em>, and <em>Shatterglass Citadel</em> with stage-specific hazards and leaderboards.</li>
        <li><strong>5 Co-op Badges:</strong> Earn <em>Flawless Dodge</em>, <em>Prism Legends</em>, <em>Sync Masters</em>, <em>Crystal Duo</em>, and <em>Unbreakable Bond</em>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>👾 Prism Bosses &amp; Dynamic Hazards</h3>
      <ul>
        <li><strong>Boss Encounters:</strong> Outmaneuver sweeping lasers from the <em>Mechanical Prism Titan</em> and sync safe zones against the <em>Twin-Core Prism Warden</em>.</li>
        <li><strong>Gravity Wells &amp; Sticky Flips:</strong> Violet <em>Pull</em> and cyan <em>Push</em> wells warp lane trajectories with real-time pitch-bending synth audio, while sticky tiles invert steering for 1.8s.</li>
        <li><strong>Prism Powerups:</strong> Grab <em>Triplet Split (x3)</em> wingmen for tight weaving + wider crystal reach, or <em>Prism Shield</em> invulnerability to smash barriers.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🎨 Slime Studio, 50+ Levels &amp; 8K Clarity</h3>
      <ul>
        <li><strong>11 Visual Realms:</strong> Progress through 50 designed levels (from <em>Candy Prism</em> to <em>Prism Apex</em>) and endless <em>Infinity Prism</em> mastery (51+).</li>
        <li><strong>Slime Studio Customization:</strong> Unlock <strong>14 Face Portraits</strong> and <strong>14 Jelly Themes</strong> independently for Slime A and Slime B via distance, crystal, and level milestones.</li>
        <li><strong>Post-Processing Pipeline:</strong> WebGL2 MSAA, selective <code>UnrealBloomPass</code>, contrast-adaptive sharpening (<em>Ultra 8K / High</em> presets), and procedural studio reflections.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🕹️ Controls

| Action | Solo (Mirrored) | 2P Co-op (Desktop) | Touch / Mobile | Gamepad |
| :--- | :--- | :--- | :--- | :--- |
| **Move Slime A** | `A` / `D` / `◀` / `▶` | `A` / `D` | Swipe (Solo) / Left Half Swipe (Co-op) | Left Stick / D-Pad |
| **Move Slime B** | Mirrored automatically | `◀` / `▶` | Mirrored (Solo) / Right Half Swipe (Co-op) | Pad 2 or Right Stick |
| **Merge-Smash** | `Space` / `Enter` | `Space` / `Enter` | Tap canvas (Solo) / `MERGE-SMASH` btn | `A` / `RB` |
| **Team Super Beam** | `Shift` / `E` | `Shift` / `E` | `TEAM SUPER` button | `Y` / `LB` |
| **Pause / Mute** | `P` / `Esc` (Pause) • `M` (Mute) | `P` / `Esc` • `M` | Top-right HUD `⏸` / `🔊` | `Start` (Pause) |

---

## 📺 YouTube Playables SDK v1

`Dual Prism Slime` is integrated with the **YouTube Playables SDK (`https://www.youtube.com/game_api/v1`)** and compiled as a **CSP-compliant, self-contained bundle** (`three` and `howler` bundled in `dist/bundle.js`, zero external CDN script dependencies).

<details>
<summary><strong>Implemented SDK APIs &amp; Certification Checklist</strong></summary>

| Category | SDK API | Implementation |
| :--- | :--- | :--- |
| **Bootstrap** | `<script src="https://www.youtube.com/game_api/v1">` | Loaded first in `index.html` `<head>` before any game script (`window.ytgame` is never overwritten). |
| **Type Safety** | `ytgame` TypeScript declarations | Full v1 declarations in `src/ytgame.d.ts` and safe wrapper in `src/ytPlayables.ts`. |
| **Lifecycle** | `ytgame.game.firstFrameReady()` | Called immediately after the first rendered WebGL frame in `src/main.ts`. |
| **Lifecycle** | `ytgame.game.gameReady()` | Called strictly after `firstFrameReady()`, once assets, fonts, cloud save, and language finish loading and `#boot-splash` is hidden. |
| **Environment** | `ytgame.IN_PLAYABLES_ENV` | Forks persistence cleanly between YouTube cloud save and local/`localStorage` fallback (`src/platform.ts` &amp; `src/coopLeaderboard.ts`). |
| **Cloud Save** | `ytgame.game.loadData()` / `saveData()` | Validates well-formed UTF-16 (`ensureWellFormedUtf16`) and enforces the `<= 3 MiB` limit with immediate `flushSave()` on pause. |
| **Audio Sync** | `isAudioEnabled()` &amp; `onAudioEnabledChange()` | Synchronizes Howler BGM/SFX, announcer clips, and Web Audio synthesis while preserving user mute preference (`src/audio.ts`). |
| **System Events** | `onPause()` &amp; `onResume()` | Freezes simulation &amp; inputs, suspends audio, flushes cloud save, and refreshes YouTube locale on resume. |
| **Locale** | `ytgame.system.getLanguage()` | Drives in-memory BCP-47 UI localization (`src/i18n.ts` — never reads `navigator.language`, never persisted in cloud save). |
| **Engagement** | `ytgame.engagement.sendScore()` | Submits integer scores on Game Over, Co-op Boss Victory, and after 2X Score rewards (`<= Number.MAX_SAFE_INTEGER`). |
| **Engagement** | `ytgame.engagement.openYTContent()` | Safely wrapped in `src/ytPlayables.ts` for `VIDEO` and `PLAYABLE` content. |
| **Health** | `logError()` &amp; `logWarning()` | Rate-limited reporting wired to global `error` / `unhandledrejection` hooks and recoverable load/storage warnings. |
| **Monetization** | `requestInterstitialAd()` | Triggered on post-Game Over transitions (`>= 10s` runs, 60s cooldown) with simulation, input, and audio paused. |
| **Monetization** | `requestRewardedAd(rewardId)` | Opt-in rewarded buttons: **Revive + Prism Shield** (`dual-prism-slime-revive-run-v1`) and **2X Score** (`dual-prism-slime-double-score-v1`). |

</details>

---

## 📁 Project Structure

```text
Dual_Prism_Slime/
├── index.html                 # Root entry (YouTube Playables SDK v1 + HUD, Slime Studio & Co-op overlays)
├── dist/
│   └── bundle.js              # Self-contained esbuild bundle (Three.js + Howler + game logic)
├── assets/
│   ├── audio/                 # BGM, arcade announcer voice clips & SFX
│   ├── fonts/                 # Local LilitaOne & VarelaRound TTF fonts
│   ├── models/                # GLB 3D prism crystal & wall models
│   └── textures/              # PBR track/crystal albedo, normal, roughness & sky backdrop
├── src/
│   ├── main.ts                # Core game loop, post-processing, Playables lifecycle & ad flows
│   ├── course.ts              # Twin-lane procedural course, gravity wells, moving barriers & pickups
│   ├── boss.ts / coopBoss.ts  # Mechanical Prism Titan & Twin-Core Prism Warden boss fights
│   ├── teamSuperBeam.ts       # Hyper Team Super Beam rig & Core Break visuals
│   ├── slimeMesh.ts           # Jelly slime shaders, merged titan & Triplet wingmen
│   ├── faceTexture.ts         # Procedural Slime Studio sticker renderer
│   ├── customization.ts       # 14 Face Portraits & 14 Jelly Themes with milestone unlocks
│   ├── achievements.ts        # 5 Cooperative achievement badges
│   ├── coopStages.ts          # 3 Co-op stages (Neon Factory, Gravity Rift, Shatterglass)
│   ├── coopLeaderboard.ts     # Stage & all-stage Co-op rankings
│   ├── levels.ts              # 50+ progressive levels across 11 realms
│   ├── environment.ts         # Procedural candy-prism studio environment map
│   ├── particles.ts           # Jelly bursts, crystal shatters, trails & shockwaves
│   ├── audio.ts               # Howler + Web Audio synthesis engine with Playables mute/pause sync
│   ├── input.ts               # Keyboard, multi-touch split swipe & dual-gamepad controller
│   ├── hud.ts                 # HUD, Slime Studio, Co-op Summary & Rewarded Ad UI controller
│   ├── platform.ts            # Cloud save (ytgame.game.saveData/loadData) & local fallback
│   ├── i18n.ts                # ytgame.system.getLanguage() BCP-47 localization helper
│   ├── ytPlayables.ts         # YouTube Playables SDK v1 wrapper
│   ├── ytgame.d.ts            # Official YouTube Playables TypeScript declarations
│   └── types.ts               # Shared interfaces & GameHandle state snapshot
├── package.json
├── tsconfig.json
├── .nojekyll                  # Ensures GitHub Pages serves dist/ and assets cleanly
└── LICENSES.txt
```

---

## 🛠️ Build & Local Development

```bash
# Install dependencies
npm install

# Run strict TypeScript typechecking
npm run typecheck

# Bundle self-contained dist/bundle.js (esbuild)
npm run build

# Serve locally on any static HTTP server (e.g., port 8080)
npx http-server . -p 8080 -c-1
```

> **Note:** Outside YouTube Playables, `https://www.youtube.com/game_api/v1` acts as a local no-op stub and persistence automatically falls back to `localStorage`.

---

<div align="center">
  <sub>Built with TypeScript, Three.js, WebGL2 Post-Processing, and Howler + Web Audio • Live on <a href="https://tigergaming08319.github.io/Dual-Prism-Slime/">GitHub Pages</a></sub>
</div>
