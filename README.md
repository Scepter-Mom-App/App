# Scepter app

A prayer web app for Christian single mothers. Come boldly.

- Product spec: [`docs/SPEC.md`](docs/SPEC.md)
- Guide for Claude sessions: [`CLAUDE.md`](CLAUDE.md)
- Keys checklist: [`docs/KEYS_CHECKLIST.md`](docs/KEYS_CHECKLIST.md)

## For developers

```bash
npm install
npm run dev      # local development at http://localhost:5173
npm test         # run tests
npm run build    # production build into dist/
```

Pushing to `main` runs the tests and publishes to GitHub Pages
(`.github/workflows/deploy.yml`). App icons are generated with `node scripts/make-icons.cjs`.
