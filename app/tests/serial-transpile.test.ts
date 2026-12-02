import { expect, test } from "bun:test";
import { serialAsync } from "../build/serial-transpile";

test("chunk transforms never overlap; preserve context, arguments and return values", async () => {
  let inFlight = 0,
    peak = 0;
  const order: number[] = [];
  const run = serialAsync(async function (
    this: { offset: number },
    value: number,
  ) {
    inFlight++;
    peak = Math.max(peak, inFlight);
    order.push(value);
    await Promise.resolve();
    inFlight--;
    return value + this.offset;
  });
  const context = { offset: 9, run };
  expect(
    await Promise.all([context.run(1), context.run(2), context.run(3)]),
  ).toEqual([10, 11, 12]);
  expect(peak).toBe(1);
  expect(order).toEqual([1, 2, 3]);
});
test("failure is propagated and does not poison the queue", async () => {
  const run = serialAsync(async (n: number) => {
    if (n === 1) throw new Error("bad chunk");
    return n;
  });
  const first = run(1);
  const second = run(2);
  await expect(first).rejects.toThrow("bad chunk");
  expect(await second).toBe(2);
});
