# FeatureVault - Project Plan & Architecture

## Overview

FeatureVault is an ML Feature Store and Serving Platform designed for fintech applications. It provides centralized storage, versioning, and low-latency serving of machine learning features used in real-time model inference for credit risk scoring, fraud detection, and underwriting decisions.

## Architecture Decisions

### Why SQLite with better-sqlite3?

- **Synchronous API**: better-sqlite3 provides synchronous database access, which simplifies the code and eliminates callback complexity. This is ideal for a portfolio project where operational simplicity matters.
- **Zero configuration**: No separate database server to install, configure, or manage.
- **WAL mode**: Write-Ahead Logging enables concurrent reads while writing, providing good performance for read-heavy feature serving workloads.
- **Portability**: The entire database is a single file, making it easy to develop, test, and demo.

### Why In-Memory LRU Cache Instead of Redis?

- **Zero external dependencies**: No need to install or run Redis, making the project immediately runnable with `npm install && npm run dev`.
- **Sufficient for single-instance**: For a demonstration project, an in-memory cache effectively shows the caching pattern (cache-aside with TTL) without operational overhead.
- **LRU eviction**: The cache implements proper Least Recently Used eviction, which is the same algorithm Redis uses for key eviction by default.
- **Upgrade path**: The cache interface (`get/set/delete/clear/stats`) is designed so that swapping in a Redis-backed implementation would require changing only the cache module.

### Feature Store Concepts

**Feature Groups**: Logical groupings of related features tied to an entity type. For example, `user_features` contains all features describing a user's financial profile. This mirrors how ML teams organize features by domain.

**Entity Types**: Features are associated with entity types (user, merchant, loan, transaction). When serving features, the system validates that requested features match the entity type, preventing data leakage across entity boundaries.

**Feature Versioning**: Features support version numbers. When a feature's definition changes (e.g., a new computation method for credit_score), a new version is created. The serving layer always returns the latest version by default, ensuring models get the most current feature computation.

**Online Serving**: Low-latency feature retrieval for real-time inference. The serving endpoint accepts a list of feature references (`group_name:feature_name`) and returns values with freshness metadata. This is the pattern used in production ML systems where a model needs features at prediction time.

**Batch Ingestion**: Bulk loading of feature values from upstream data pipelines. Ingestion jobs track progress (records processed, failed) and validate data types before storing values. This mirrors ETL pipelines that compute features from raw data.

**TTL and Freshness**: Each feature has a configurable time-to-live (TTL). The monitoring system compares ingestion timestamps against TTL to identify stale features. This is critical in production because stale features can degrade model performance.

## Data Flow

```
Data Pipeline --> Batch Ingestion API --> Validation --> SQLite Storage
                                                              |
Model Service --> Online Serving API --> LRU Cache -----> SQLite Lookup
                                              |
                                         Cache Hit (fast)
```

## Future Improvements

1. **Redis Cache**: Replace the in-memory LRU cache with Redis for multi-instance deployments and persistence across restarts.

2. **Apache Arrow / Columnar Storage**: For batch feature retrieval, columnar storage formats would significantly improve read performance for wide feature sets.

3. **Streaming Ingestion**: Add support for Kafka/event-driven ingestion for real-time feature updates, complementing the current batch ingestion.

4. **Feature Lineage**: Track the provenance of each feature value (which pipeline produced it, from what source data), enabling debugging and compliance.

5. **A/B Feature Serving**: Support serving different feature versions to different model variants for experimentation.

6. **Point-in-Time Queries**: Enable querying feature values as they existed at a specific timestamp, which is critical for training data generation to avoid data leakage.

7. **Authentication & RBAC**: Add API key authentication and role-based access control for multi-team environments.

8. **Metrics & Alerting**: Integration with Prometheus/Grafana for monitoring cache hit rates, serving latency, and feature freshness in production.
