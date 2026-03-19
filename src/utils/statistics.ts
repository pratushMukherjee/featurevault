import { FeatureStats } from '../models/feature';

/**
 * Compute statistics for a set of feature values.
 * For numeric features (int, float), computes min, max, mean, stddev.
 * For all features, computes count and null_rate.
 */
export function computeFeatureStats(
  values: string[],
  dataType: string,
  totalEntities: number
): FeatureStats {
  const count = values.length;
  const nullRate = totalEntities === 0 ? 0 : 1 - count / totalEntities;

  const stats: FeatureStats = {
    count,
    null_rate: Math.round(nullRate * 10000) / 10000,
  };

  if ((dataType === 'int' || dataType === 'float') && count > 0) {
    const numericValues = values
      .map((v) => parseFloat(v))
      .filter((v) => !isNaN(v));

    if (numericValues.length > 0) {
      stats.min = Math.min(...numericValues);
      stats.max = Math.max(...numericValues);
      stats.mean = Math.round((numericValues.reduce((a, b) => a + b, 0) / numericValues.length) * 10000) / 10000;

      if (numericValues.length > 1) {
        const mean = numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
        const squaredDiffs = numericValues.map((v) => Math.pow(v - mean, 2));
        const variance = squaredDiffs.reduce((a, b) => a + b, 0) / numericValues.length;
        stats.stddev = Math.round(Math.sqrt(variance) * 10000) / 10000;
      } else {
        stats.stddev = 0;
      }
    }
  }

  return stats;
}
