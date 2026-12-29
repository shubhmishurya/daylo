import { expect, test } from "vitest";
import { percent, shade } from "./day";

test.each([
  [0, 0, null],
  [0, 3, 0],
  [2, 3, 66], // test 4
  [199, 200, 99], // test 5
  [1, 200, 1],
  [3, 5, 60],
  [5, 5, 100],
  [53, 75, 70], // design F
  [2, 10, 20], // test 43
])("%i of %i is %s%%", (done, planned, expected) => {
  expect(percent(done, planned)).toBe(expected);
});

test.each([
  [0, 0, 0],
  [0, 3, 0],
  [1, 4, 1], // test 37
  [1, 3, 2],
  [2, 4, 2],
  [3, 5, 3],
  [5, 5, 4],
  [1, 1, 4],
  [26, 100, 2],
  [51, 100, 3],
  [99, 100, 3],
])("%i of %i has shade %i", (done, planned, expected) => {
  expect(shade(done, planned)).toBe(expected);
});
