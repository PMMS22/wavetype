import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const DIST_DIR = path.join(REPO_ROOT, 'dist');
const INDEX_PATH = path.join(DIST_DIR, 'index.html');
const OUT_FILE = path.join(REPO_ROOT, '.scratch', 'input-trace.json');

if (!fs.existsSync(INDEX_PATH)) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const CAPTURE_SCRIPT = `<script>
(function () {
  var EVENT_TYPES = [
    'keydown',
    'keypress',
    'keyup',
    'compositionstart',
    'compositionupdate',
    'compositionend',
    'beforeinput',
    'input',
    'textInput'
  ];

  var events = [];
  var nextIdx = 0;
  var counterEl = null;
  var probeInput = null;
  var statusEl = null;

  function describeNode(node) {
    if (!node) return null;
    if (node === window) return 'window';
    if (node === document) return 'document';
    if (node.nodeType !== 1) return String(node.nodeName || node);
    var desc = node.tagName.toLowerCase();
    if (node.id) desc += '#' + node.id;
    if (node.className && typeof node.className === 'string') {
      var cls = node.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
      if (cls.length) desc += '.' + cls.join('.');
    }
    return desc;
  }

  function snapshotDom() {
    var activeWordEl = document.querySelector('[data-word-active="true"]');
    var activeCharEl = document.querySelector('[data-char-state="active"]');
    var strictBtn = document.querySelector('[data-accent-mode="strict"]');
    var startHintEl = document.querySelector('[data-start-hint]');
    return {
      activeWord: activeWordEl
        ? (activeWordEl.dataset.wordText != null ? activeWordEl.dataset.wordText : activeWordEl.textContent)
        : null,
      activeChar: activeCharEl ? (activeCharEl.dataset.char != null ? activeCharEl.dataset.char : activeCharEl.textContent) : null,
      activeCharKind: activeCharEl ? (activeCharEl.dataset.charKind != null ? activeCharEl.dataset.charKind : null) : null,
      activeCharMistake: activeCharEl ? (activeCharEl.dataset.mistake != null ? activeCharEl.dataset.mistake : null) : null,
      strictPressed: strictBtn ? strictBtn.getAttribute('aria-pressed') : null,
      startHintHidden: startHintEl ? !!startHintEl.hidden : null
    };
  }

  function updateCounter() {
    if (counterEl) {
      counterEl.textContent = 'Eventos: ' + events.length;
    }
  }

  function recordEvent(e) {
    var target = e.target;
    var isProbe = !!(target && target.id === 'wt-diag-probe-input');
    var capsLock = null;
    if (typeof e.getModifierState === 'function') {
      try {
        capsLock = e.getModifierState('CapsLock');
      } catch (_) {
        capsLock = null;
      }
    }

    var record = {
      idx: nextIdx++,
      t: Math.round(e.timeStamp * 10) / 10,
      phase: isProbe ? 'probe' : 'app',
      type: e.type,
      target: describeNode(target),
      activeElement: describeNode(document.activeElement),
      key: 'key' in e ? e.key : undefined,
      code: 'code' in e ? e.code : undefined,
      keyCode: 'keyCode' in e ? e.keyCode : undefined,
      charCode: 'charCode' in e ? e.charCode : undefined,
      which: 'which' in e ? e.which : undefined,
      location: 'location' in e ? e.location : undefined,
      repeat: 'repeat' in e ? e.repeat : undefined,
      isComposing: 'isComposing' in e ? e.isComposing : undefined,
      ctrlKey: 'ctrlKey' in e ? e.ctrlKey : undefined,
      altKey: 'altKey' in e ? e.altKey : undefined,
      metaKey: 'metaKey' in e ? e.metaKey : undefined,
      shiftKey: 'shiftKey' in e ? e.shiftKey : undefined,
      capsLock: capsLock,
      data: 'data' in e ? e.data : undefined,
      inputType: 'inputType' in e ? e.inputType : undefined,
      before: snapshotDom(),
      after: null,
      probeValue: null
    };

    events.push(record);
    updateCounter();

    queueMicrotask(function () {
      record.after = snapshotDom();
      record.probeValue = probeInput ? probeInput.value : null;
    });
  }

  for (var i = 0; i < EVENT_TYPES.length; i++) {
    window.addEventListener(EVENT_TYPES[i], recordEvent, { capture: true });
  }

  function stopBubble(e) {
    e.stopPropagation();
  }

  function mountPanel() {
    var bar = document.createElement('div');
    bar.id = 'wt-diag-bar';
    bar.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:16px',
      'z-index:99999',
      'width:340px',
      'max-width:calc(100vw - 32px)',
      'background:#0f172a',
      'color:#f8fafc',
      'border:1px solid #38bdf8',
      'border-radius:10px',
      'padding:12px 14px',
      'box-shadow:0 12px 32px rgba(0,0,0,0.45)',
      'font-family:system-ui,-apple-system,sans-serif',
      'font-size:12px',
      'line-height:1.4'
    ].join(';');

    var title = document.createElement('div');
    title.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700;color:#7dd3fc;';
    var titleText = document.createElement('span');
    titleText.textContent = 'Captura de eventos (Input/IME)';
    counterEl = document.createElement('span');
    counterEl.style.cssText = 'font-weight:600;color:#e2e8f0;background:#1e293b;padding:2px 6px;border-radius:6px;';
    counterEl.textContent = 'Eventos: 0';
    title.appendChild(titleText);
    title.appendChild(counterEl);

    var instructions = document.createElement('ol');
    instructions.style.cssText = 'margin:0 0 8px 16px;padding:0;color:#e2e8f0;';
    var steps = [
      'En el juego (modo Estrictas), reproduce el problema con tildes o ñ.',
      'En esta caja de prueba, escribe "café pingüino".',
      'Pulsa Guardar traza.'
    ];
    for (var s = 0; s < steps.length; s++) {
      var li = document.createElement('li');
      li.style.marginBottom = '2px';
      li.textContent = steps[s];
      instructions.appendChild(li);
    }

    probeInput = document.createElement('input');
    probeInput.id = 'wt-diag-probe-input';
    probeInput.type = 'text';
    probeInput.placeholder = 'Paso 2: escribe aquí café pingüino';
    probeInput.autocomplete = 'off';
    probeInput.style.cssText = [
      'width:100%',
      'box-sizing:border-box',
      'padding:7px 9px',
      'margin-bottom:8px',
      'border-radius:6px',
      'border:1px solid #475569',
      'background:#1e293b',
      'color:#f8fafc',
      'font-size:13px',
      'outline:none'
    ].join(';');

    for (var j = 0; j < EVENT_TYPES.length; j++) {
      probeInput.addEventListener(EVENT_TYPES[j], stopBubble, false);
    }

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;';

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.textContent = 'Limpiar';
    clearBtn.style.cssText = 'flex:1;padding:6px 10px;border-radius:6px;border:1px solid #475569;background:#1e293b;color:#f8fafc;cursor:pointer;font-weight:600;';
    clearBtn.addEventListener('keydown', stopBubble, false);
    clearBtn.addEventListener('click', function () {
      events = [];
      nextIdx = 0;
      probeInput.value = '';
      statusEl.textContent = '';
      updateCounter();
    });

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.textContent = 'Guardar traza';
    saveBtn.style.cssText = 'flex:2;padding:6px 10px;border-radius:6px;border:1px solid #0284c7;background:#0ea5e9;color:#082f49;cursor:pointer;font-weight:700;';
    saveBtn.addEventListener('keydown', stopBubble, false);
    saveBtn.addEventListener('click', function () {
      saveBtn.disabled = true;
      statusEl.style.color = '#bae6fd';
      statusEl.textContent = 'Enviando traza...';
      var payload = {
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        capturedAt: new Date().toISOString(),
        probeFinalValue: probeInput.value,
        events: events
      };
      fetch('/__trace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          statusEl.style.color = '#4ade80';
          statusEl.textContent = '¡Traza guardada! Ya puedes cerrar esta pestaña.';
        })
        .catch(function (err) {
          saveBtn.disabled = false;
          statusEl.style.color = '#f87171';
          statusEl.textContent = 'Error al guardar: ' + err.message;
        });
    });

    btnRow.appendChild(clearBtn);
    btnRow.appendChild(saveBtn);

    statusEl = document.createElement('div');
    statusEl.style.cssText = 'margin-top:6px;font-weight:600;min-height:16px;';

    bar.appendChild(title);
    bar.appendChild(instructions);
    bar.appendChild(probeInput);
    bar.appendChild(btnRow);
    bar.appendChild(statusEl);
    document.body.appendChild(bar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountPanel);
  } else {
    mountPanel();
  }
})();
</script>`;

function injectCaptureScript(html) {
  const moduleScriptIdx = html.search(/<script\s+type="module"/i);
  if (moduleScriptIdx !== -1) {
    return `${html.slice(0, moduleScriptIdx) + CAPTURE_SCRIPT}\n    ${html.slice(moduleScriptIdx)}`;
  }
  const appDiv = '<div id="app"></div>';
  const appIdx = html.indexOf(appDiv);
  if (appIdx !== -1) {
    const insertAt = appIdx + appDiv.length;
    return `${html.slice(0, insertAt)}\n    ${CAPTURE_SCRIPT}${html.slice(insertAt)}`;
  }
  return `${CAPTURE_SCRIPT}\n${html}`;
}

function isInterestingEvent(ev) {
  if (ev.type === 'keyup') return false;
  if (ev.type.startsWith('composition') || ev.type.includes('input') || ev.type === 'textInput') {
    return true;
  }
  if (ev.isComposing || ev.key === 'Dead' || ev.key === 'Process') return true;
  if (typeof ev.key === 'string' && /[^a-zA-Z0-9 ]/.test(ev.key)) return true;
  if (typeof ev.before?.activeChar === 'string' && /[^a-zA-Z0-9 ]/.test(ev.before.activeChar)) {
    return true;
  }
  return ev.after?.activeCharMistake === 'true';
}

function printSummary(trace) {
  const events = Array.isArray(trace.events) ? trace.events : [];
  console.log('\n--- Input Trace Summary ---');
  console.log(`User-Agent: ${trace.userAgent ?? 'unknown'}`);
  console.log(`Probe final value: ${JSON.stringify(trace.probeFinalValue ?? '')}`);
  console.log(`Total events: ${events.length}`);
  console.log(`Saved to: ${OUT_FILE}`);

  const appEvents = events.filter((ev) => ev.phase === 'app' && isInterestingEvent(ev));
  console.log(`\n[App events filtered: ${appEvents.length}]`);
  for (const ev of appEvents.slice(0, 40)) {
    const detail =
      ev.data !== undefined ? `data=${JSON.stringify(ev.data)}` : `key=${JSON.stringify(ev.key)}`;
    const extra = ev.inputType ? ` inputType=${ev.inputType}` : '';
    const comp = ev.isComposing ? ' composing' : '';
    const word = ev.before?.activeWord ?? '-';
    const ch = ev.before?.activeChar ?? '-';
    const mistake = ev.after?.activeCharMistake === 'true' ? ' MISTAKE' : '';
    console.log(`  #${ev.idx} ${ev.type} ${detail}${extra}${comp} | ${word} [${ch}]${mistake}`);
  }
  if (appEvents.length > 40) {
    console.log(`  ... (${appEvents.length - 40} more in JSON)`);
  }

  const probeEvents = events.filter((ev) => ev.phase === 'probe' && isInterestingEvent(ev));
  console.log(`\n[Probe composition/input events: ${probeEvents.length}]`);
  for (const ev of probeEvents.slice(0, 40)) {
    const detail =
      ev.data !== undefined ? `data=${JSON.stringify(ev.data)}` : `key=${JSON.stringify(ev.key)}`;
    const extra = ev.inputType ? ` inputType=${ev.inputType}` : '';
    const comp = ev.isComposing ? ' composing' : '';
    console.log(
      `  #${ev.idx} ${ev.type} ${detail}${extra}${comp} | val=${JSON.stringify(ev.probeValue ?? '')}`,
    );
  }
  if (probeEvents.length > 40) {
    console.log(`  ... (${probeEvents.length - 40} more in JSON)`);
  }
}

function createServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

    if (req.method === 'POST' && reqUrl.pathname === '/__trace') {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
          fs.writeFileSync(OUT_FILE, JSON.stringify(parsed, null, 2), 'utf8');
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end('{"ok":true}');
          printSummary(parsed);
          setTimeout(() => {
            server.close(() => process.exit(0));
            process.exit(0);
          }, 200);
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }),
          );
        }
      });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
      const html = fs.readFileSync(INDEX_PATH, 'utf8');
      const injected = injectCaptureScript(html);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : injected);
      return;
    }

    const safeRel = path
      .normalize(decodeURIComponent(reqUrl.pathname))
      .replace(/^(\.\.(\/|\\|$))+/, '');
    const filePath = path.resolve(DIST_DIR, `.${path.sep}${safeRel}`);
    if (!filePath.startsWith(path.resolve(DIST_DIR) + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

let server = createServer();
let triedFallback = false;

function listen(port) {
  server.once('error', (err) => {
    if (err && err.code === 'EADDRINUSE' && !triedFallback && port === 4179) {
      triedFallback = true;
      server = createServer();
      listen(4180);
      return;
    }
    console.error('Server failed to start:', err);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Capture server listening at http://127.0.0.1:${port}`);
  });
}

listen(4179);
