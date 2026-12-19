/**
 * Runs `work(item)` for every item, a few at a time. Never throws: resolves to
 * { done, failed: [{ item, error }] } so the caller can report both.
 */
export async function runBatch(items, work, concurrency = 4) {
  const queue = [...items];
  const failed = [];
  let done = 0;

  const worker = async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      try {
        await work(item);
        done += 1;
      } catch (error) {
        failed.push({ item, error });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return { done, failed };
}
