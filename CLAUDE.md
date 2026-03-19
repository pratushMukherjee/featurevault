# FeatureVault - Dev Notes

## Architecture

- **Express + TypeScript** REST API with CommonJS modules
- **better-sqlite3** for synchronous, high-performance SQLite access
- **In-memory LRU cache** for hot feature serving (no external dependencies)
- Service layer pattern: Routes -> Services -> Database

## Quick Start

```bash
npm install
npm run seed    # Populate with sample fintech data
npm run dev     # Start dev server on port 3000
```

## Testing

```bash
npm test        # Run all tests (vitest)
npm run test:watch  # Watch mode
```

Tests use in-memory SQLite databases (fresh per test). No cleanup needed.

## Key Files

- `src/database.ts` — Schema initialization, DB singleton
- `src/services/servingService.ts` — Online serving with cache integration
- `src/services/ingestionService.ts` — Batch ingestion with validation
- `src/cache/memoryCache.ts` — LRU cache with TTL and hit/miss tracking
- `tests/setup.ts` — Creates fresh in-memory DB before each test

## API Base

All endpoints under `/api/v1/`. Health check at `/health`.

## Database

SQLite file at project root (`featurevault.db`). Override with `DB_PATH` env var.
Tests use `:memory:` databases.
