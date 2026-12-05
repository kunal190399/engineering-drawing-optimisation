# AI-Driven Engineering Drawing Interpretation & Optimisation

Read panel dimensions with OCR, detect keep-outs with computer vision, and rank validated component placements by coverage and estimated cost.

![Project screenshot](media/drawing.png)

[Watch the working demo](media/drawing.webm)

## Run locally

Use Node.js 22 or newer.

```sh
npm ci
npm start
```

Open http://127.0.0.1:4173. Set `PORT` to use a different port.

## How it works

Use the supplied sample or upload a panel PNG cropped to the physical panel boundary. The annotation format is `PANEL 900 x 550` with dimensions in millimetres. Place solid red connected regions over keep-outs. The image scales independently on each axis and each region becomes a bounding rectangle. The demo checks 15 mm edge and obstacle clearances and 40 mm component spacing. Coverage is the fraction of eligible grid cells within a component's service radius. Estimated cost uses a $65 component price and $0.12 per millimetre of straight-line cable to the designated bottom-left connection point. The search returns up to five feasible recommendations from its sampled candidates.

## HTTP API

- `POST /api/drawing?count=4&budget=550` accepts raw PNG bytes.

## Verify the browser workflow

```sh
npx playwright install chromium
npm run capture -- --verify
```

Run `npm run capture` to regenerate the screenshot and recording. The verification uses synthetic sample inputs.
