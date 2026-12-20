import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { build as viteBuild } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpDir = path.resolve(rootDir, '.standalone-tmp');

function escapeControlChars(text) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, (ch) =>
    '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')
  );
}

function escapeInlineStyle(css) {
  return escapeControlChars(css.replace(/<\/style/gi, '<\\/style'));
}

function escapeInlineScript(js) {
  // Prevent closing the enclosing <script> tag, avoid HTML comment quirks,
  // and eliminate raw control characters forbidden by HTML5 / parse5.
  return escapeControlChars(
    js
      .replace(/<\/script/gi, '<\\/script')
      .replace(/<!--/g, '<\\!--')
  );
}

async function buildTailwindCss() {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const cssSource = path.join(tmpDir, 'standalone.css');
  fs.writeFileSync(
    cssSource,
    '@import "../src/styles/index.css";\n@source "../src";\n',
    'utf8'
  );

  const cssEntry = path.join(tmpDir, 'entry.html');
  fs.writeFileSync(
    cssEntry,
    '<!doctype html><html><head><link rel="stylesheet" href="./standalone.css"></head><body></body></html>',
    'utf8'
  );

  await viteBuild({
    root: tmpDir,
    base: './',
    logLevel: 'warn',
    plugins: [tailwindcss()],
    build: {
      outDir: path.join(tmpDir, 'out'),
      emptyOutDir: true,
      minify: true,
      cssCodeSplit: false,
      rollupOptions: {
        input: cssEntry,
      },
    },
  });

  const assetsDir = path.join(tmpDir, 'out', 'assets');
  const cssFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.css'));
  if (!cssFile) {
    throw new Error('Failed to locate compiled Tailwind CSS file.');
  }
  return fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
}

const optionalJspdfStubs = {
  name: 'stub-optional-jspdf-deps',
  setup(build) {
    // src/utils/exportReports.ts only uses programmatic jsPDF vector drawing,
    // never .html() / DOMPurify / Canvg. Stubbing avoids dynamic import() chunks.
    build.onResolve({ filter: /^(html2canvas|dompurify|canvg)$/ }, (args) => ({
      path: args.path,
      namespace: 'empty-stub',
    }));
    build.onLoad({ filter: /.*/, namespace: 'empty-stub' }, () => ({
      contents: 'export default function () { return Promise.reject(new Error("Not bundled in standalone build")); } export const sanitize = (s) => s;',
      loader: 'js',
    }));
  },
};

async function buildJsBundle() {
  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/main.tsx')],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'ManeuverMarginApp',
    platform: 'browser',
    target: ['chrome100', 'edge100', 'safari15', 'firefox100'],
    minify: true,
    charset: 'ascii',
    treeShaking: true,
    legalComments: 'none',
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env': '{}',
      'import.meta.env.DEV': 'false',
      'import.meta.env.PROD': 'true',
      'import.meta.env.MODE': '"production"',
    },
    loader: {
      '.css': 'empty',
      '.json': 'json',
      '.svg': 'dataurl',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.jpeg': 'dataurl',
      '.webp': 'dataurl',
      '.woff2': 'dataurl',
    },
    alias: {
      '@': rootDir,
    },
    plugins: [optionalJspdfStubs],
  });

  if (!result.outputFiles || result.outputFiles.length === 0) {
    throw new Error('esbuild did not emit a JS bundle.');
  }
  return result.outputFiles[0].text;
}

async function main() {
  try {
    console.log('1/3 Compiling Tailwind v4 CSS...');
    const css = await buildTailwindCss();
    console.log(`    CSS size: ${(css.length / 1024).toFixed(1)} KB`);

    console.log('2/3 Bundling React + Three.js + Workspace as standalone IIFE...');
    const js = await buildJsBundle();
    console.log(`    JS size:  ${(js.length / 1024).toFixed(1)} KB`);

    console.log('3/3 Writing self-contained index.html...');
    const faviconSvg = encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#100F0E"/><path d="M12 46 L24 18 H32 L40 36 L46 22 H52 L41 46 H35 L27 28 L18 46 Z" fill="#D99A65"/></svg>'
    );

    const html = `<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ManeuverMargin — The Space Between Danger and Safety</title>
    <meta name="description" content="An interactive 3D road-safety physics simulation exploring braking, steering, sightline occlusion, and urban road interventions." />
    <meta property="og:title" content="ManeuverMargin — The Space Between Danger and Safety" />
    <meta property="og:description" content="Explore the physics of avoidance through an interactive 3D urban intersection simulation." />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg}" />
    <style>${escapeInlineStyle(css)}</style>
  </head>
  <body class="bg-[#100F0E] text-[#F4E9DD] antialiased selection:bg-[#D99A65]/30 selection:text-[#F4E9DD]">
    <noscript>
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#100F0E;color:#F4E9DD;font-family:system-ui,sans-serif;padding:24px;text-align:center;">
        <div>
          <p style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#D99A65;margin-bottom:8px;">ManeuverMargin</p>
          <h1 style="font-size:20px;margin:0 0 8px;">JavaScript is required</h1>
          <p style="font-size:13px;color:#A47753;margin:0;">Please enable JavaScript in your browser to run ManeuverMargin.</p>
        </div>
      </div>
    </noscript>
    <div id="root"></div>
    <script>${escapeInlineScript(js)}</script>
  </body>
</html>
`;

    const outPath = path.join(rootDir, 'index.html');
    fs.writeFileSync(outPath, html, 'utf8');
    console.log(`Done! Wrote standalone index.html (${(Buffer.byteLength(html, 'utf8') / 1024 / 1024).toFixed(2)} MB)`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
