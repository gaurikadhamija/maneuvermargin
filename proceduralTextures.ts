import * as THREE from 'three';

/** Deterministic mini PRNG for crisp repeatable surface grain */
function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TextureBundle {
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  footpathAlbedo: THREE.CanvasTexture;
  kerbStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lightGlow: THREE.CanvasTexture;
  zebraStripe: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): TextureBundle {
  const rng = mulberry(42071);

  // 1. Asphalt Albedo (dark warm charcoal with subtle aggregate and tire wear bands)
  const aCanvas = document.createElement('canvas');
  aCanvas.width = 512;
  aCanvas.height = 512;
  const actx = aCanvas.getContext('2d')!;
  actx.fillStyle = '#1C1A18';
  actx.fillRect(0, 0, 512, 512);

  // Tire wear lanes
  const wearGrad = actx.createLinearGradient(0, 0, 0, 512);
  wearGrad.addColorStop(0.0, 'rgba(10,9,8,0.35)');
  wearGrad.addColorStop(0.22, 'rgba(42,36,31,0.22)');
  wearGrad.addColorStop(0.32, 'rgba(12,11,10,0.3)');
  wearGrad.addColorStop(0.5, 'rgba(26,23,20,0.1)');
  wearGrad.addColorStop(0.68, 'rgba(12,11,10,0.3)');
  wearGrad.addColorStop(0.78, 'rgba(42,36,31,0.22)');
  wearGrad.addColorStop(1.0, 'rgba(10,9,8,0.35)');
  actx.fillStyle = wearGrad;
  actx.fillRect(0, 0, 512, 512);

  // Fine mineral aggregate flecks
  for (let i = 0; i < 16000; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 22 + Math.floor(rng() * 32);
    const warm = Math.floor(rng() * 8);
    actx.fillStyle = `rgb(${v + warm}, ${v + Math.floor(warm * 0.55)}, ${v})`;
    const sz = rng() > 0.9 ? 2 : 1;
    actx.fillRect(x, y, sz, sz);
  }

  // Subtle weathered tar hairline seams
  actx.strokeStyle = 'rgba(8,7,6,0.45)';
  actx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    actx.beginPath();
    let sx = rng() * 512;
    let sy = rng() * 512;
    actx.moveTo(sx, sy);
    for (let s = 0; s < 10; s++) {
      sx += (rng() - 0.5) * 40;
      sy += (rng() - 0.5) * 24;
      actx.lineTo(sx, sy);
    }
    actx.stroke();
  }

  const asphaltAlbedo = new THREE.CanvasTexture(aCanvas);
  asphaltAlbedo.wrapS = asphaltAlbedo.wrapT = THREE.RepeatWrapping;
  asphaltAlbedo.repeat.set(8, 2);
  asphaltAlbedo.colorSpace = THREE.SRGBColorSpace;
  asphaltAlbedo.anisotropy = maxAnisotropy;

  // 2. Asphalt Roughness (linear data map, dark patches act slightly slicker)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rctx = rCanvas.getContext('2d')!;
  rctx.fillStyle = '#B8B8B8';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rad = 6 + rng() * 24;
    const g = rctx.createRadialGradient(x, y, 0, x, y, rad);
    const val = rng() > 0.45 ? 150 : 215;
    g.addColorStop(0, `rgba(${val},${val},${val},0.22)`);
    g.addColorStop(1, 'rgba(180,180,180,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.arc(x, y, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  const asphaltRoughness = new THREE.CanvasTexture(rCanvas);
  asphaltRoughness.wrapS = asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.repeat.set(8, 2);
  asphaltRoughness.anisotropy = maxAnisotropy;

  // 3. Concrete Footpath Pavers
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 256;
  fCanvas.height = 256;
  const fctx = fCanvas.getContext('2d')!;
  fctx.fillStyle = '#2B2520';
  fctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = 38 + Math.floor(rng() * 14);
      fctx.fillStyle = `rgb(${shade + 5}, ${shade + 1}, ${shade - 2})`;
      fctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
    }
  }
  fctx.strokeStyle = '#14110F';
  fctx.lineWidth = 2;
  for (let k = 0; k <= 256; k += step) {
    fctx.beginPath(); fctx.moveTo(k, 0); fctx.lineTo(k, 256); fctx.stroke();
    fctx.beginPath(); fctx.moveTo(0, k); fctx.lineTo(256, k); fctx.stroke();
  }
  const footpathAlbedo = new THREE.CanvasTexture(fCanvas);
  footpathAlbedo.wrapS = footpathAlbedo.wrapT = THREE.RepeatWrapping;
  footpathAlbedo.repeat.set(16, 2);
  footpathAlbedo.colorSpace = THREE.SRGBColorSpace;
  footpathAlbedo.anisotropy = maxAnisotropy;

  // 4. Kerbstone Stripes (Indian urban weathered charcoal & warm ivory)
  const kCanvas = document.createElement('canvas');
  kCanvas.width = 256;
  kCanvas.height = 32;
  const kctx = kCanvas.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    kctx.fillStyle = i % 2 === 0 ? '#181512' : '#B9A38E';
    kctx.fillRect(i * 32, 0, 32, 32);
  }
  // Subtle grime edge
  const kg = kctx.createLinearGradient(0, 0, 0, 32);
  kg.addColorStop(0, 'rgba(0,0,0,0.0)');
  kg.addColorStop(1, 'rgba(16,15,14,0.55)');
  kctx.fillStyle = kg;
  kctx.fillRect(0, 0, 256, 32);
  const kerbStripe = new THREE.CanvasTexture(kCanvas);
  kerbStripe.wrapS = THREE.RepeatWrapping;
  kerbStripe.wrapT = THREE.ClampToEdgeWrapping;
  kerbStripe.repeat.set(14, 1);
  kerbStripe.colorSpace = THREE.SRGBColorSpace;
  kerbStripe.anisotropy = maxAnisotropy;

  // 5. Soft Radial Contact Shadow
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 128;
  cCanvas.height = 128;
  const cctx = cCanvas.getContext('2d')!;
  const cg = cctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  cg.addColorStop(0, 'rgba(0,0,0,0.85)');
  cg.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  cg.addColorStop(1, 'rgba(0,0,0,0)');
  cctx.fillStyle = cg;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(cCanvas);

  // 6. Soft Amber Light Glow Sprite
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 128;
  gCanvas.height = 128;
  const gctx = gCanvas.getContext('2d')!;
  const gg = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gg.addColorStop(0, 'rgba(244,233,221,1)');
  gg.addColorStop(0.28, 'rgba(235,193,156,0.75)');
  gg.addColorStop(0.6, 'rgba(217,154,101,0.22)');
  gg.addColorStop(1, 'rgba(217,154,101,0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 128, 128);
  const lightGlow = new THREE.CanvasTexture(gCanvas);
  lightGlow.colorSpace = THREE.SRGBColorSpace;

  // 7. Zebra Crossing Texture (slightly glowing warm ivory paint)
  const zCanvas = document.createElement('canvas');
  zCanvas.width = 256;
  zCanvas.height = 512;
  const zctx = zCanvas.getContext('2d')!;
  zctx.clearRect(0, 0, 256, 512);
  const stripeCount = 7;
  const stripeH = 38;
  const gap = (512 - stripeCount * stripeH) / (stripeCount + 1);
  for (let i = 0; i < stripeCount; i++) {
    const y = gap + i * (stripeH + gap);
    zctx.fillStyle = 'rgba(244, 233, 221, 0.78)';
    zctx.fillRect(14, y, 228, stripeH);
    // Subtle road-wear abrasion
    zctx.fillStyle = 'rgba(28, 25, 22, 0.16)';
    zctx.fillRect(58, y + 6, 48, stripeH - 12);
    zctx.fillRect(146, y + 10, 40, stripeH - 20);
  }
  const zebraStripe = new THREE.CanvasTexture(zCanvas);
  zebraStripe.colorSpace = THREE.SRGBColorSpace;
  zebraStripe.anisotropy = maxAnisotropy;

  return {
    asphaltAlbedo,
    asphaltRoughness,
    footpathAlbedo,
    kerbStripe,
    contactShadow,
    lightGlow,
    zebraStripe,
    dispose: () => {
      asphaltAlbedo.dispose();
      asphaltRoughness.dispose();
      footpathAlbedo.dispose();
      kerbStripe.dispose();
      contactShadow.dispose();
      lightGlow.dispose();
      zebraStripe.dispose();
    },
  };
}
