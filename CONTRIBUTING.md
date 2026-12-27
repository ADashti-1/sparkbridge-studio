# Contributing to SparkBridge Studio

Thanks for contributing! SparkBridge Studio is a cross-device monorepo targeting Web/PWA, Android, iOS, Windows, macOS, and Linux.

## Local Development

```bash
npm install
npm run typecheck
npm run test
npm run build
```

## Pull Request Checklist

1. Ensure `npm run typecheck`, `npm run test`, and `npm run build` pass.
2. Never commit `.env` files, API keys, APKs, or build artifacts.
3. Keep hardware protocol changes in `packages/hardware-protocol` with unit tests.
4. Test responsive layouts on both mobile/portrait and desktop/landscape viewports.
