# FeatureVault

**ML Feature Store & Serving Platform for Fintech Applications**

FeatureVault is a centralized system for storing, versioning, and serving machine learning features used in real-time model inference. Built to mirror the feature store infrastructure at companies like Affirm, it supports the full lifecycle of ML features -- from batch ingestion to low-latency online serving for credit risk scoring, fraud detection, and underwriting models.

## Architecture

```
                                    FeatureVault
                         +-----------------------------+
                         |                             |
  Data Pipelines ------->|  Batch Ingestion API        |
  (ETL/Spark jobs)       |    - Type validation        |
                         |    - Job tracking            |
                         |    - TTL computation         |
                         |            |                 |
                         |            v                 |
                         |  +-------------------+       |
  Model Services ------->|  |    SQLite (WAL)   |       |
  (Real-time inference)  |  |  Feature Values   |       |
                         |  |  Feature Groups   |       |
                         |  +-------------------+       |
                         |            ^                 |
                         |            |                 |
                         |  Online Serving API          |
                         |    - LRU Cache lookup        |
                         |    - Freshness metadata      |
                         |    - Batch entity support    |
                         |                             |
  ML Platform ---------->|  Monitoring API              |
  (Dashboards)           |    - Freshness reports       |
                         |    - System stats            |
                         |    - Cache hit rates         |
                         +-----------------------------+
```

## Feature Store Concepts

### Feature Groups
Logical collections of related features, each tied to an entity type. For example, `user_features` holds credit scores, income data, and account history for user entities. Groups ensure features are organized by domain and entity type.

### Entity Types
Features are scoped to entity types: **user**, **merchant**, **loan**, or **transaction**. The serving layer enforces entity type matching, preventing accidental cross-entity data access.

### Online Serving
Low-latency feature retrieval for real-time model inference. When a credit risk model needs to score a user at checkout, it requests features like `user_features:credit_score` and `user_features:debt_to_income_ratio`. The serving layer checks the in-memory cache first, falling back to the database, and returns values with freshness metadata.

### Batch Ingestion
Bulk loading of feature values from upstream pipelines. Each ingestion creates a tracked job with progress monitoring. Values are validated against feature type definitions and tagged with expiration timestamps based on feature TTL.

### Feature Versioning
When a feature's computation logic changes, a new version is created rather than overwriting the old definition. The serving layer always returns the latest version by default.

## Setup

### Prerequisites
- Node.js 20+
- npm

### Install & Run

```bash
# Install dependencies
npm install

# Seed the database with sample fintech data
npm run seed

# Start the development server
npm run dev
```

The server starts on `http://localhost:3000`.

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `DB_PATH` | `featurevault.db` | SQLite database file path |
| `CACHE_MAX_SIZE` | `10000` | Maximum cache entries |
| `CACHE_DEFAULT_TTL` | `3600` | Default cache TTL in seconds |

## API Documentation

### Health Check

```bash
curl http://localhost:3000/health
```

### Feature Groups

**Create a feature group:**
```bash
curl -X POST http://localhost:3000/api/v1/feature-groups \
  -H "Content-Type: application/json" \
  -d '{
    "name": "user_features",
    "description": "User financial profile features",
    "entity_type": "user"
  }'
```

**List feature groups:**
```bash
curl http://localhost:3000/api/v1/feature-groups
```

**Get a feature group with its features:**
```bash
curl http://localhost:3000/api/v1/feature-groups/{id}
```

### Features

**Register a new feature:**
```bash
curl -X POST http://localhost:3000/api/v1/features \
  -H "Content-Type: application/json" \
  -d '{
    "group_id": "<group-id>",
    "name": "credit_score",
    "description": "FICO credit score",
    "data_type": "int",
    "ttl_seconds": 604800
  }'
```

**List features (optionally filter by group):**
```bash
curl http://localhost:3000/api/v1/features?group_id={group_id}
```

**Get feature detail with statistics:**
```bash
curl http://localhost:3000/api/v1/features/{id}
```

**Update feature metadata:**
```bash
curl -X PUT http://localhost:3000/api/v1/features/{id} \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Updated FICO score from latest bureau pull",
    "ttl_seconds": 86400
  }'
```

**Delete a feature:**
```bash
curl -X DELETE http://localhost:3000/api/v1/features/{id}
```

### Online Serving

**Serve features for a single entity:**
```bash
curl -X POST http://localhost:3000/api/v1/serve \
  -H "Content-Type: application/json" \
  -d '{
    "entity_type": "user",
    "entity_id": "user_001",
    "features": [
      "user_features:credit_score",
      "user_features:annual_income",
      "user_features:debt_to_income_ratio"
    ]
  }'
```

**Serve features for multiple entities (batch):**
```bash
curl -X POST http://localhost:3000/api/v1/serve/batch \
  -H "Content-Type: application/json" \
  -d '{
    "entity_type": "user",
    "entity_ids": ["user_001", "user_002", "user_003"],
    "features": ["user_features:credit_score", "user_features:annual_income"]
  }'
```

### Batch Ingestion

**Ingest feature values:**
```bash
curl -X POST http://localhost:3000/api/v1/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "feature_group": "user_features",
    "data": [
      {
        "entity_id": "user_001",
        "features": {
          "credit_score": 750,
          "annual_income": 85000.00,
          "debt_to_income_ratio": 0.28
        }
      },
      {
        "entity_id": "user_002",
        "features": {
          "credit_score": 680,
          "annual_income": 52000.00,
          "debt_to_income_ratio": 0.35
        }
      }
    ]
  }'
```

**List ingestion jobs:**
```bash
curl http://localhost:3000/api/v1/ingest/jobs
```

**Get ingestion job status:**
```bash
curl http://localhost:3000/api/v1/ingest/jobs/{id}
```

### Monitoring

**Feature freshness report:**
```bash
curl http://localhost:3000/api/v1/monitoring/freshness
```

**System statistics:**
```bash
curl http://localhost:3000/api/v1/monitoring/stats
```

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch
```

Tests use in-memory SQLite databases that are created fresh for each test, ensuring complete isolation.

## Docker

```bash
# Build and run with Docker Compose
docker compose up --build

# Or build manually
docker build -t featurevault .
docker run -p 3000:3000 featurevault
```

## Design Decisions

1. **better-sqlite3 over sqlite3**: Synchronous API eliminates callback complexity and provides 5-10x better performance for single-connection workloads. WAL mode enables concurrent reads during writes.

2. **In-memory LRU cache over Redis**: Zero external dependencies make the project immediately runnable. The cache interface is designed for easy Redis migration -- swap the implementation without changing service code.

3. **Feature versioning**: Immutable feature definitions enable safe iteration on feature computation logic without breaking existing model deployments.

4. **Entity type enforcement**: The serving layer validates that requested features match the entity type, preventing data leakage across entity boundaries (a common source of ML bugs).

5. **Ingestion job tracking**: Every batch ingestion creates a job record with progress tracking, enabling pipeline observability and debugging.

## Relevance to Affirm

This project directly mirrors infrastructure used at Affirm for:

- **Credit Risk Scoring**: Serving user financial features (credit score, DTI ratio, income) at checkout time for real-time underwriting decisions
- **Fraud Detection**: Low-latency access to transaction and user behavior features for fraud model inference
- **Portfolio Analytics**: Batch ingestion of loan-level features for portfolio risk assessment
- **Feature Freshness**: Monitoring stale features that could degrade model performance in production

## Future Improvements

- **Redis cache** for multi-instance deployments
- **Apache Arrow** for columnar feature storage and faster batch reads
- **Streaming ingestion** via Kafka for real-time feature updates
- **Point-in-time queries** for training data generation without data leakage
- **Feature lineage** tracking for compliance and debugging
- **A/B feature serving** for model experimentation
- **Prometheus metrics** for production monitoring
