# Wavetype

Juego arcade de mecanografía en español en el navegador donde mantienes a raya una ola que sube continuamente escribiendo con rapidez y precisión.

**Versión actual:** `v1.0.0` · **[Jugar en GitHub Pages](https://pmms22.github.io/wavetype/)**

## Cómo se juega

- Pensado para **escritorio y teclado físico** (en pantallas estrechas o táctiles se muestra un aviso).
- La partida empieza en cuanto escribes la primera letra correcta.
- Cada carácter correcto hace retroceder la ola; mientras tanto, el agua sube de forma continua cada vez más rápido.
- Cada fallo bloquea el avance del cursor, impulsa la ola hacia arriba y reinicia la racha a cero.
- Cuando el agua alcanza la parte superior (`¡La ola te ha alcanzado!`), se muestran la **Puntuación**, **WPM**, **Precisión** y **Racha máx.**, y puedes reiniciar al instante pulsando `Enter`, `Espacio` o el botón **Volver a jugar**.

## Características de la v1.0.0

- **Dos modos de tildes:** **Estrictas** (`á é í ó ú ü` obligatorias) y **Opcionales** (tildes opcionales; la `ñ` es siempre obligatoria en ambos modos), con récord local independiente por modo guardado en `localStorage`.
- **Progresión continua:** banco offline de más de 800 palabras en español organizado en 4 bandas de dificultad progresiva (`simple`, `everyday`, `accented`, `complex`), sin cortes entre niveles.
- **Racha y puntuación:** multiplicador progresivo por palabras consecutivas completadas sin fallos (hasta `3.0x`).
- **Teclas muertas en español:** captura de composición mediante un `<input>` oculto enfocado, compatible con Chromium y Firefox (incluido Linux/Wayland), además de indicador de `Bloq Mayús`.
- **Océano animado y audio procedural:** renderizado híbrido Canvas 2D + DOM que oscurece la atmósfera conforme se acerca la tormenta, y efectos de sonido generados con Web Audio API (con botón para silenciar).
- **Cero dependencias en runtime:** Vanilla TypeScript + Vite.

## Desarrollo local

Requisitos: **Node.js 22+** y **npm**.

```bash
npm ci            # Instala dependencias (o npm install)
npm run dev       # Arranca el servidor de desarrollo con Vite
npm run build     # Ejecuta typecheck y genera el build de producción en dist/
npm run preview   # Sirve localmente el build de producción
npm run check     # Ejecuta Biome lint, typecheck (app y node) y tests unitarios (Vitest)
npm run test:e2e  # Ejecuta las pruebas E2E con Playwright en Chromium y Firefox
```

## Arquitectura y documentación

- `src/domain/` — lógica pura del juego (motor de partida, física de la ola, ortografía, puntuación, banco y flujo de palabras, sin dependencias del DOM).
- `src/adapters/` — adaptadores de APIs del navegador (reloj, aleatoriedad, almacenamiento, audio Web Audio y renderizador Canvas 2D).
- `src/ui/` — vistas DOM (juego, pantalla de resultados y aviso para móvil).
- `src/mountApp.ts` — punto de unión entre dominio, adaptadores y vistas.
- `tests/` — tests unitarios y de integración con Vitest (`mountTestApp`).
- `e2e/` — pruebas E2E en navegador real con Playwright.

Documentación del proyecto:

- [GLOSSARY.md](GLOSSARY.md) — vocabulario canónico del dominio.
- [CODING_STANDARDS.md](CODING_STANDARDS.md) — estándares de código y límites arquitectónicos.
- ADRs (decisiones de arquitectura):
  - [0001 — Vanilla TypeScript con renderizado híbrido Canvas 2D y DOM](docs/adr/0001-vanilla-ts-canvas-dom-hybrid.md)
  - [0002 — Abstracción de entrada alrededor de `WordTarget`](docs/adr/0002-word-target-input-abstraction.md)
  - [0003 — Captura de teclas muertas mediante input oculto enfocado](docs/adr/0003-hidden-input-dead-key-composition.md)

## Despliegue

- La integración continua corre en `.github/workflows/ci.yml` (`check` y `e2e`).
- El despliegue a [GitHub Pages](https://pmms22.github.io/wavetype/) se ejecuta automáticamente al hacer push a `main` (o manualmente vía `workflow_dispatch`) mediante `.github/workflows/deploy.yml`.
- `main` mantiene la versión estable (`v1.0.0`) publicada mientras el desarrollo de la `v2` se realiza en ramas aparte.
