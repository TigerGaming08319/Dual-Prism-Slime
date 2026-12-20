import * as THREE from 'three';
import type { FacePortraitId } from './customization';
import type { SlimeExpression } from './types';

interface PortraitPalette {
  bgInner: string;
  bgMid: string;
  bgOuter: string;
  border: string;
  hair: string;
  hairHighlight: string;
  irisTop: string;
  irisBot: string;
  blush: string;
}

const PORTRAIT_PALETTES: Record<FacePortraitId, PortraitPalette> = {
  prism_pop: {
    bgInner: '#fff7fb',
    bgMid: '#ffe0f2',
    bgOuter: '#ffb8e2',
    border: 'rgba(255, 255, 255, 0.94)',
    hair: '#5e1a7a',
    hairHighlight: '#ff9ee6',
    irisTop: '#ff4fc8',
    irisBot: '#58e8ff',
    blush: 'rgba(255, 92, 168, 0.62)',
  },
  starlight_cat: {
    bgInner: '#fffaf0',
    bgMid: '#ffe6c4',
    bgOuter: '#ffbe82',
    border: '#fff7d6',
    hair: '#ff70a6',
    hairHighlight: '#ffe88c',
    irisTop: '#ffae24',
    irisBot: '#ff3fa4',
    blush: 'rgba(255, 112, 136, 0.65)',
  },
  cyber_visor: {
    bgInner: '#eaffff',
    bgMid: '#c4f5ff',
    bgOuter: '#70d8ff',
    border: '#a6ffff',
    hair: '#172959',
    hairHighlight: '#38f2ff',
    irisTop: '#00ffd5',
    irisBot: '#2998ff',
    blush: 'rgba(56, 240, 255, 0.55)',
  },
  crown_royal: {
    bgInner: '#fffdf2',
    bgMid: '#fff0bd',
    bgOuter: '#ffc86e',
    border: '#ffe97d',
    hair: '#78228c',
    hairHighlight: '#ffd866',
    irisTop: '#3e8bff',
    irisBot: '#ff52c8',
    blush: 'rgba(255, 118, 178, 0.6)',
  },
  astro_bunny: {
    bgInner: '#f7f2ff',
    bgMid: '#dec9ff',
    bgOuter: '#a682ff',
    border: '#f0e2ff',
    hair: '#2b1963',
    hairHighlight: '#7cf4ff',
    irisTop: '#9c4dff',
    irisBot: '#46f7ff',
    blush: 'rgba(196, 108, 255, 0.58)',
  },
  devil_berry: {
    bgInner: '#fff2f5',
    bgMid: '#ffc8d6',
    bgOuter: '#ff7aa0',
    border: '#ffd6e2',
    hair: '#4a0d36',
    hairHighlight: '#ff487c',
    irisTop: '#ff365e',
    irisBot: '#ffbe2e',
    blush: 'rgba(255, 56, 106, 0.62)',
  },
  halo_angel: {
    bgInner: '#ffffff',
    bgMid: '#ddf7ff',
    bgOuter: '#a6e4ff',
    border: '#fff5b8',
    hair: '#7e63ff',
    hairHighlight: '#fff6a6',
    irisTop: '#4ee6ff',
    irisBot: '#c67dff',
    blush: 'rgba(255, 146, 206, 0.55)',
  },
  galaxy_empress: {
    bgInner: '#f3ebff',
    bgMid: '#c49eff',
    bgOuter: '#6b36cc',
    border: '#ffe875',
    hair: '#1a0a3d',
    hairHighlight: '#ff78e6',
    irisTop: '#ff45d4',
    irisBot: '#ffe45e',
    blush: 'rgba(255, 108, 224, 0.64)',
  },
  starry_eyed: {
    bgInner: '#fff9ff',
    bgMid: '#e8d4ff',
    bgOuter: '#9b7aff',
    border: '#fff2a6',
    hair: '#3a1c78',
    hairHighlight: '#ffe878',
    irisTop: '#5b38ff',
    irisBot: '#38e8ff',
    blush: 'rgba(255, 118, 208, 0.62)',
  },
  cheeky_wink: {
    bgInner: '#fff9f2',
    bgMid: '#ffd9c7',
    bgOuter: '#ff96b2',
    border: '#fff5df',
    hair: '#d93870',
    hairHighlight: '#ffd27a',
    irisTop: '#ff5286',
    irisBot: '#ffb84d',
    blush: 'rgba(255, 92, 132, 0.65)',
  },
  sleepy_cozy: {
    bgInner: '#f7fbff',
    bgMid: '#d4ecff',
    bgOuter: '#9cc4ff',
    border: '#eef7ff',
    hair: '#4c5e9c',
    hairHighlight: '#b8e8ff',
    irisTop: '#7c9eff',
    irisBot: '#c7a6ff',
    blush: 'rgba(255, 146, 186, 0.56)',
  },
  cat_whisker: {
    bgInner: '#f7fff9',
    bgMid: '#d1fae5',
    bgOuter: '#7ee6c4',
    border: '#fff9e6',
    hair: '#ff9457',
    hairHighlight: '#ffe49e',
    irisTop: '#14c98e',
    irisBot: '#ffe052',
    blush: 'rgba(255, 126, 152, 0.64)',
  },
  pixel_shades: {
    bgInner: '#f0ffff',
    bgMid: '#b5f4ff',
    bgOuter: '#6e7eff',
    border: '#72ffff',
    hair: '#141d52',
    hairHighlight: '#ff4fd8',
    irisTop: '#00e5ff',
    irisBot: '#ff38c8',
    blush: 'rgba(255, 84, 196, 0.48)',
  },
  blushing_kawaii: {
    bgInner: '#fff7fa',
    bgMid: '#ffd6ea',
    bgOuter: '#ffa3d0',
    border: '#ffffff',
    hair: '#ff66b2',
    hairHighlight: '#fff0a6',
    irisTop: '#ff4da6',
    irisBot: '#a366ff',
    blush: 'rgba(255, 76, 142, 0.75)',
  },
};

function drawPortraitToContext(
  ctx: CanvasRenderingContext2D,
  portrait: FacePortraitId,
  expr: SlimeExpression
): void {
  const pal = PORTRAIT_PALETTES[portrait] ?? PORTRAIT_PALETTES.prism_pop;
  ctx.clearRect(0, 0, 512, 512);

  ctx.save();

  // Back accessories behind circular badge (e.g., bunny ears / cat ears / angel wings)
  if (portrait === 'astro_bunny') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(256 + side * 86, 98);
      ctx.rotate(side * 0.16);
      ctx.fillStyle = '#f2e8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, 36, 92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8ce0';
      ctx.beginPath();
      ctx.ellipse(0, 8, 17, 62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (portrait === 'starlight_cat' || portrait === 'cat_whisker') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(256 + side * 145, 162);
      ctx.lineTo(256 + side * 172, 48);
      ctx.lineTo(256 + side * 56, 98);
      ctx.closePath();
      ctx.fillStyle = pal.hair;
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#fff';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(256 + side * 132, 146);
      ctx.lineTo(256 + side * 150, 76);
      ctx.lineTo(256 + side * 78, 108);
      ctx.closePath();
      ctx.fillStyle = portrait === 'cat_whisker' ? '#ffc2d4' : '#ffd2e8';
      ctx.fill();
    }
  } else if (portrait === 'devil_berry') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(256 + side * 116, 128);
      ctx.quadraticCurveTo(256 + side * 170, 54, 256 + side * 124, 34);
      ctx.quadraticCurveTo(256 + side * 110, 78, 256 + side * 66, 98);
      ctx.closePath();
      ctx.fillStyle = '#ff2866';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }

  // Main glossy sticker badge circle
  ctx.beginPath();
  ctx.arc(256, 266, 198, 0, Math.PI * 2);
  const bgGrad = ctx.createRadialGradient(220, 205, 28, 256, 266, 200);
  bgGrad.addColorStop(0, pal.bgInner);
  bgGrad.addColorStop(0.7, pal.bgMid);
  bgGrad.addColorStop(1, pal.bgOuter);
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  // Subtle cosmic star sparkles for galaxy_empress, astro_bunny, or starry_eyed
  if (portrait === 'galaxy_empress' || portrait === 'astro_bunny' || portrait === 'starry_eyed') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    const pts: Array<[number, number, number]> = [
      [130, 215, 8],
      [386, 224, 9],
      [148, 378, 7],
      [368, 368, 8],
    ];
    for (const [sx, sy, sr] of pts) {
      drawMiniStar(ctx, sx, sy, sr, sr * 0.42, '#fff8a8');
    }
  }

  // Stylized swept bangs / jelly hair tuft at top of portrait
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.arc(256, 242, 162, Math.PI * 1.08, Math.PI * 1.92);
  ctx.quadraticCurveTo(332, 178, 288, 188);
  ctx.quadraticCurveTo(255, 158, 216, 192);
  ctx.quadraticCurveTo(164, 184, 114, 218);
  ctx.closePath();
  ctx.fill();

  // Hair highlight shine
  ctx.strokeStyle = pal.hairHighlight;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(256, 242, 140, Math.PI * 1.24, Math.PI * 1.48);
  ctx.stroke();

  // Top headgear accessories (crown, halo, tiara, cozy nightcap, twin kawaii bows)
  if (portrait === 'crown_royal') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(186, 128);
    ctx.lineTo(174, 58);
    ctx.lineTo(222, 92);
    ctx.lineTo(256, 42);
    ctx.lineTo(290, 92);
    ctx.lineTo(338, 58);
    ctx.lineTo(326, 128);
    ctx.closePath();
    const cg = ctx.createLinearGradient(256, 42, 256, 128);
    cg.addColorStop(0, '#fff59c');
    cg.addColorStop(1, '#ffaa1d');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    // Gems on crown
    ctx.fillStyle = '#ff38a8';
    ctx.beginPath();
    ctx.arc(256, 102, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38e8ff';
    ctx.beginPath();
    ctx.arc(212, 108, 8, 0, Math.PI * 2);
    ctx.arc(300, 108, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (portrait === 'halo_angel') {
    ctx.save();
    ctx.strokeStyle = '#fff59c';
    ctx.lineWidth = 14;
    ctx.shadowColor = '#7cf8ff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(256, 70, 96, 26, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(256, 70, 96, 26, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (portrait === 'galaxy_empress') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(176, 126);
    ctx.lineTo(212, 74);
    ctx.lineTo(256, 36);
    ctx.lineTo(300, 74);
    ctx.lineTo(336, 126);
    ctx.quadraticCurveTo(256, 108, 176, 126);
    ctx.closePath();
    const tg = ctx.createLinearGradient(176, 36, 336, 126);
    tg.addColorStop(0, '#ff6ee8');
    tg.addColorStop(0.5, '#fff59c');
    tg.addColorStop(1, '#58f2ff');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    drawMiniStar(ctx, 256, 84, 18, 8, '#ffffff');
    ctx.restore();
  } else if (portrait === 'sleepy_cozy') {
    // Soft pastel nightcap with fluffy pom-pom & sleepy Zzz
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(156, 134);
    ctx.quadraticCurveTo(212, 42, 344, 68);
    ctx.quadraticCurveTo(368, 88, 358, 122);
    ctx.quadraticCurveTo(256, 104, 156, 134);
    ctx.closePath();
    const ng = ctx.createLinearGradient(156, 56, 356, 134);
    ng.addColorStop(0, '#85b8ff');
    ng.addColorStop(1, '#b894ff');
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Fluffy cap cuff & pom-pom
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(148, 114, 212, 26, 13);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(366, 112, 22, 0, Math.PI * 2);
    ctx.fill();

    // Tiny floating "z Z" bubbles
    ctx.fillStyle = '#536dfe';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('z', 352, 206);
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('Z', 376, 178);
    ctx.restore();
  } else if (portrait === 'blushing_kawaii') {
    // Twin pastel satin hair bows
    ctx.save();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(256 + side * 116, 134);
      ctx.rotate(side * 0.34);
      ctx.fillStyle = '#ff5eb0';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(-22, 0, 24, 16, -0.2, 0, Math.PI * 2);
      ctx.ellipse(22, 0, 24, 16, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff59c';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Rosy cheek blushes
  const drawBlush = (cx: number, cy: number, radius = 40) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    g.addColorStop(0, pal.blush);
    g.addColorStop(1, 'rgba(255, 92, 168, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  const blushR = portrait === 'blushing_kawaii' ? 50 : 40;
  drawBlush(156, 314, blushR);
  drawBlush(356, 314, blushR);

  // Extra diagonal kawaii blush lines for blushing_kawaii
  if (portrait === 'blushing_kawaii') {
    ctx.strokeStyle = 'rgba(255, 76, 146, 0.78)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const base of [136, 336]) {
      for (let i = 0; i < 3; i++) {
        const bx = base + i * 16;
        ctx.beginPath();
        ctx.moveTo(bx, 326);
        ctx.lineTo(bx + 10, 304);
        ctx.stroke();
      }
    }
  }

  // Cute cheek heart sticker for cheeky_wink
  if (portrait === 'cheeky_wink') {
    drawMiniHeart(ctx, 366, 310, 15, '#ff3b8d');
  }

  // Cat whiskers for starlight_cat & cat_whisker
  if (portrait === 'starlight_cat' || portrait === 'cat_whisker') {
    ctx.strokeStyle = portrait === 'cat_whisker' ? '#9c4c24' : '#703052';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(256 + side * 102, 298);
      ctx.lineTo(256 + side * 148, 286);
      ctx.moveTo(256 + side * 104, 316);
      ctx.lineTo(256 + side * 150, 316);
      if (portrait === 'cat_whisker') {
        ctx.moveTo(256 + side * 102, 334);
        ctx.lineTo(256 + side * 144, 344);
      }
      ctx.stroke();
    }
  }

  // Little golden bell collar charm at chin for cat_whisker
  if (portrait === 'cat_whisker') {
    ctx.save();
    ctx.fillStyle = '#ffe052';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 422, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b56c00';
    ctx.beginPath();
    ctx.arc(256, 426, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Eyes & Mouth by expression
  if (expr === 'happy') {
    if (portrait === 'starry_eyed') {
      drawStarryGalaxyEye(ctx, 184, 258, pal.irisTop, pal.irisBot);
      drawStarryGalaxyEye(ctx, 328, 258, pal.irisTop, pal.irisBot);
    } else if (portrait === 'cheeky_wink') {
      drawSparkleEye(ctx, 184, 258, pal.irisTop, pal.irisBot);
      // Playful winking right eye with curved lash
      ctx.strokeStyle = '#3a0d38';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(328, 266, 28, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(352, 256);
      ctx.lineTo(368, 244);
      ctx.stroke();
    } else if (portrait === 'sleepy_cozy') {
      drawSleepyEye(ctx, 184, 264, pal.irisTop, pal.irisBot);
      drawSleepyEye(ctx, 328, 264, pal.irisTop, pal.irisBot);
    } else if (portrait === 'cat_whisker') {
      // Joyful curved happy cat-smile eyes
      ctx.strokeStyle = '#472010';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      for (const cx of [184, 328]) {
        ctx.beginPath();
        ctx.arc(cx, 268, 28, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
    } else if (portrait === 'blushing_kawaii') {
      drawKawaiiHeartEye(ctx, 184, 258, pal.irisTop, pal.irisBot);
      drawKawaiiHeartEye(ctx, 328, 258, pal.irisTop, pal.irisBot);
    } else {
      drawSparkleEye(ctx, 184, 258, pal.irisTop, pal.irisBot);
      drawSparkleEye(ctx, 328, 258, pal.irisTop, pal.irisBot);
    }

    if (portrait === 'starlight_cat' || portrait === 'cat_whisker') {
      // Cute ":3" cat smile + tiny pink nose
      ctx.fillStyle = '#ff6ea8';
      ctx.beginPath();
      ctx.moveTo(246, 304);
      ctx.lineTo(266, 304);
      ctx.lineTo(256, 316);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = portrait === 'cat_whisker' ? '#5e2410' : '#5c144a';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(236, 324, 20, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(276, 324, 20, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
    } else if (portrait === 'cheeky_wink') {
      // Cheeky grin with cute pink tongue sticking out
      ctx.strokeStyle = '#5c144a';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(256, 314, 38, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#ff68a4';
      ctx.strokeStyle = '#5c144a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(274, 352, 18, 22, 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (portrait === 'sleepy_cozy') {
      // Peaceful cozy little smile
      ctx.strokeStyle = '#3b4878';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(256, 324, 18, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (portrait === 'pixel_shades') {
      // Confident cool smirk
      ctx.strokeStyle = '#1b1d52';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(222, 336);
      ctx.quadraticCurveTo(262, 348, 294, 322);
      ctx.stroke();
    } else if (portrait === 'blushing_kawaii') {
      // Sweet tiny kawaii smile
      ctx.fillStyle = '#ff6b9e';
      ctx.strokeStyle = '#6b1848';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(256, 322, 22, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (portrait === 'devil_berry') {
      // Cheeky grin with cute little fang
      ctx.fillStyle = '#5c144a';
      ctx.beginPath();
      ctx.arc(256, 316, 44, 0.06 * Math.PI, 0.94 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff6b9e';
      ctx.beginPath();
      ctx.ellipse(256, 344, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(280, 318);
      ctx.lineTo(292, 318);
      ctx.lineTo(286, 336);
      ctx.closePath();
      ctx.fill();
    } else {
      // Cheerful open smile
      ctx.fillStyle = '#5c144a';
      ctx.beginPath();
      ctx.arc(256, 316, 44, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff6b9e';
      ctx.beginPath();
      ctx.ellipse(256, 344, 24, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Eyebrows
    ctx.strokeStyle = pal.hair;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(184, 214, 34, Math.PI * 1.18, Math.PI * 1.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(328, 214, 34, Math.PI * 1.22, Math.PI * 1.82);
    ctx.stroke();
  } else if (expr === 'hype') {
    drawStar(ctx, 184, 258, 38, 17, '#ff2fa6', '#fff57a');
    drawStar(ctx, 328, 258, 38, 17, '#00c8ff', '#fff57a');
    ctx.fillStyle = '#4e0f48';
    ctx.beginPath();
    ctx.arc(256, 308, 56, 0.04 * Math.PI, 0.96 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff6aa8';
    ctx.beginPath();
    ctx.ellipse(256, 344, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'dizzy') {
    drawSpiral(ctx, 184, 260, 34);
    drawSpiral(ctx, 328, 260, 34);
    ctx.strokeStyle = '#5c144a';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(212, 334);
    ctx.quadraticCurveTo(234, 314, 256, 334);
    ctx.quadraticCurveTo(278, 354, 300, 334);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#4a1242';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (const cx of [184, 328]) {
      ctx.beginPath();
      ctx.moveTo(cx - 26, 234);
      ctx.lineTo(cx + 26, 286);
      ctx.moveTo(cx + 26, 234);
      ctx.lineTo(cx - 26, 286);
      ctx.stroke();
    }
    ctx.fillStyle = '#5c144a';
    ctx.beginPath();
    ctx.ellipse(256, 340, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Translucent neon cyber visor overlay for cyber_visor portrait
  if (portrait === 'cyber_visor') {
    ctx.save();
    const vg = ctx.createLinearGradient(120, 226, 392, 290);
    vg.addColorStop(0, 'rgba(0, 245, 255, 0.42)');
    vg.addColorStop(0.5, 'rgba(130, 72, 255, 0.34)');
    vg.addColorStop(1, 'rgba(255, 68, 210, 0.42)');
    ctx.fillStyle = vg;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(122, 218, 268, 80, 32);
    ctx.fill();
    ctx.stroke();

    // Diagonal visor sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.moveTo(164, 222);
    ctx.lineTo(206, 222);
    ctx.lineTo(176, 294);
    ctx.lineTo(134, 294);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (portrait === 'pixel_shades') {
    drawPixelShades(ctx);
  }

  // Top-left glossy specular highlight arc over the sticker
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.ellipse(180, 162, 62, 22, -0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSparkleEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  irisTop: string,
  irisBot: string
): void {
  ctx.fillStyle = '#2d0c3b';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 29, 35, 0, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createLinearGradient(cx, cy - 20, cx, cy + 32);
  g.addColorStop(0, irisTop);
  g.addColorStop(1, irisBot);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 21, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1c0528';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 10, cy - 12, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 10, cy + 12, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawStarryGalaxyEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  irisTop: string,
  irisBot: string
): void {
  ctx.fillStyle = '#1f0842';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 33, 39, 0, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createLinearGradient(cx, cy - 26, cx, cy + 36);
  g.addColorStop(0, irisTop);
  g.addColorStop(1, irisBot);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 25, 27, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright golden 4-point star sparkle iris center
  drawMiniStar(ctx, cx, cy + 4, 19, 7, '#fff69e');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 12, cy - 14, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 13, cy + 14, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSleepyEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  irisTop: string,
  irisBot: string
): void {
  // Lower half-moon cozy eye peeking under droopy lid
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#2d2859';
  ctx.fill();

  const g = ctx.createLinearGradient(cx, cy, cx, cy + 26);
  g.addColorStop(0, irisTop);
  g.addColorStop(1, irisBot);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy + 4, 18, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // Tiny soft highlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 8, cy + 10, 5, 0, Math.PI * 2);
  ctx.fill();

  // Heavy relaxed upper eyelid
  ctx.strokeStyle = '#313866';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy);
  ctx.quadraticCurveTo(cx, cy + 8, cx + 32, cy);
  ctx.stroke();
  ctx.restore();
}

function drawKawaiiHeartEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  irisTop: string,
  irisBot: string
): void {
  drawSparkleEye(ctx, cx, cy, irisTop, irisBot);
  // Extra cute glowing pink heart catchlight inside the eye
  drawMiniHeart(ctx, cx + 8, cy + 10, 8, '#ff99d6');
}

function drawMiniHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.85);
  ctx.bezierCurveTo(
    cx - size * 1.15,
    cy + size * 0.15,
    cx - size * 1.1,
    cy - size * 0.85,
    cx,
    cy - size * 0.25
  );
  ctx.bezierCurveTo(
    cx + size * 1.1,
    cy - size * 0.85,
    cx + size * 1.15,
    cy + size * 0.15,
    cx,
    cy + size * 0.85
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPixelShades(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const px = 14;
  // Crisp retro 8-bit pixel sunglasses across both eyes
  const fillPx = (gx: number, gy: number, gw: number, gh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(116 + gx * px, 224 + gy * px, gw * px, gh * px);
  };

  // Top frame bar
  fillPx(0, 0, 20, 1, '#111122');
  // Left lens block
  fillPx(1, 1, 8, 3, '#111122');
  fillPx(2, 4, 6, 1, '#111122');
  // Bridge
  fillPx(9, 1, 2, 1, '#111122');
  // Right lens block
  fillPx(11, 1, 8, 3, '#111122');
  fillPx(12, 4, 6, 1, '#111122');

  // Neon cyan-magenta pixel border highlights on top edge
  fillPx(1, 0, 7, 1, '#26f7ff');
  fillPx(12, 0, 7, 1, '#ff4fd8');

  // Iconic diagonal white pixel glint squares on both lenses
  fillPx(2, 1, 2, 1, '#ffffff');
  fillPx(3, 2, 2, 1, '#d4ffff');
  fillPx(4, 3, 1, 1, '#ffffff');

  fillPx(12, 1, 2, 1, '#ffffff');
  fillPx(13, 2, 2, 1, '#ffd4f7');
  fillPx(14, 3, 1, 1, '#ffffff');
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  strokeColor: string,
  fillColor: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();
}

function drawMiniStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fillColor: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
}

function drawSpiral(ctx: CanvasRenderingContext2D, cx: number, cy: number, maxR: number): void {
  ctx.strokeStyle = '#4c1054';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * Math.PI * 4.5;
    const r = t * maxR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

const previewCache = new Map<FacePortraitId, string>();

/**
 * Generates an expressive, original 2D character sticker/portrait face texture
 * rendered onto a high-res canvas for Slime A (supports 8 unlockable portraits x 4 expressions).
 */
export class SlimeFaceSticker {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private currentExpr: SlimeExpression = 'happy';
  private currentPortrait: FacePortraitId = 'prism_pop';

  constructor(initialPortrait: FacePortraitId = 'prism_pop') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D context unavailable for SlimeFaceSticker');
    }
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.currentPortrait = initialPortrait;
    this.redraw();
  }

  public setExpression(expr: SlimeExpression): void {
    if (this.currentExpr === expr) return;
    this.currentExpr = expr;
    this.redraw();
  }

  public setPortrait(portrait: FacePortraitId): void {
    if (this.currentPortrait === portrait) return;
    this.currentPortrait = portrait;
    this.redraw();
  }

  private redraw(): void {
    drawPortraitToContext(this.ctx, this.currentPortrait, this.currentExpr);
    this.texture.needsUpdate = true;
  }

  public static renderPreviewDataUrl(portrait: FacePortraitId): string {
    const cached = previewCache.get(portrait);
    if (cached) return cached;

    const full = document.createElement('canvas');
    full.width = 512;
    full.height = 512;
    const fctx = full.getContext('2d');
    if (!fctx) return '';
    drawPortraitToContext(fctx, portrait, 'happy');

    const thumb = document.createElement('canvas');
    thumb.width = 128;
    thumb.height = 128;
    const tctx = thumb.getContext('2d');
    if (!tctx) return full.toDataURL('image/png');
    tctx.drawImage(full, 0, 0, 128, 128);
    const url = thumb.toDataURL('image/png');
    previewCache.set(portrait, url);
    return url;
  }
}
