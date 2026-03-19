import { describe, it, expect, vi } from 'vitest';
import { MemoryCache } from '../src/cache/memoryCache';

describe('MemoryCache', () => {
  it('should evict least recently used entries when at capacity', () => {
    const cache = new MemoryCache<string>(3, 3600);

    cache.set('a', 'value_a');
    cache.set('b', 'value_b');
    cache.set('c', 'value_c');

    // Access 'a' to make it recently used
    cache.get('a');

    // Add a 4th entry - should evict 'b' (least recently used)
    cache.set('d', 'value_d');

    expect(cache.get('a')).toBe('value_a');
    expect(cache.get('b')).toBeUndefined(); // evicted
    expect(cache.get('c')).toBeDefined();
    expect(cache.get('d')).toBe('value_d');
  });

  it('should expire entries based on TTL', () => {
    const cache = new MemoryCache<string>(100, 1); // 1 second default TTL

    cache.set('key1', 'value1');

    // Value should be accessible immediately
    expect(cache.get('key1')).toBe('value1');

    // Fast-forward time by manipulating the entry
    vi.useFakeTimers();
    vi.advanceTimersByTime(2000); // Advance 2 seconds

    // Value should be expired
    expect(cache.get('key1')).toBeUndefined();

    vi.useRealTimers();
  });

  it('should track hit rate correctly', () => {
    const cache = new MemoryCache<string>(100, 3600);

    cache.set('a', 'value_a');
    cache.set('b', 'value_b');

    // 2 hits
    cache.get('a');
    cache.get('b');

    // 1 miss
    cache.get('nonexistent');

    const stats = cache.stats();
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(1);
    expect(stats.hitRate).toBeCloseTo(2 / 3, 4);
    expect(stats.size).toBe(2);
    expect(stats.maxSize).toBe(100);
  });
});
