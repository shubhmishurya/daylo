# daylo

Make today count. A daily planner and goal tracker.

- [Product specification](Documentation/Daylo-Specification-v5.2.docx): what it does
- [Technical design](Documentation/Daylo-Technical-Design.md): how it is built

## Run it

Needs Node.js 26 (`nvm use`).

```sh
npm install
npm run dev        # http://localhost:3000
npm run check      # lint, types and tests
npx playwright install chromium   # once, before the browser tests
npm run build && npm run test:e2e
```
