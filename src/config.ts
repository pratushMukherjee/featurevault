export interface AppConfig {
  port: number;
  dbPath: string;
  cacheMaxSize: number;
  cacheDefaultTtlSeconds: number;
  logRequests: boolean;
}

const config: AppConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  dbPath: process.env.DB_PATH || 'featurevault.db',
  cacheMaxSize: parseInt(process.env.CACHE_MAX_SIZE || '10000', 10),
  cacheDefaultTtlSeconds: parseInt(process.env.CACHE_DEFAULT_TTL || '3600', 10),
  logRequests: process.env.LOG_REQUESTS !== 'false',
};

export default config;
