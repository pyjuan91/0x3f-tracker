import test from "node:test";
import assert from "node:assert/strict";
import { transformTopic, translateHeading } from "./build-dataset.mjs";

test("filters CN-only problems and enriches English title & difficulty from leetcode.com catalog", () => {
  const rawTopic = {
    title: "滑动窗口与双指针",
    last_update: "2026-11-15",
    children: [
      {
        id: "s1",
        title: "一、定长滑动窗口",
        problems: [
          {
            id: "1456",
            title: "中文名",
            slug: "maximum-number-of-vowels-in-a-substring-of-given-length",
            score: 1263,
            isPremium: false,
          },
          {
            id: "LCP 68",
            title: "美观的花束",
            slug: "1GxJYY",
            score: null,
            isPremium: false,
          },
        ],
        children: [],
      },
    ],
  };
  const catalog = new Map([
    [
      "maximum-number-of-vowels-in-a-substring-of-given-length",
      {
        frontendId: "1456",
        title: "Maximum Number of Vowels in a Substring of Given Length",
        difficulty: 2,
        paidOnly: false,
      },
    ],
  ]);
  const translations = {
    "滑动窗口与双指针": "Sliding Window & Two Pointers",
    "一、定长滑动窗口": "1. Fixed-Length Sliding Window",
  };
  const untranslated = new Set();

  const result = transformTopic(
    "sliding_window",
    rawTopic,
    catalog,
    translations,
    untranslated
  );
  assert.equal(result.id, "sliding_window");
  assert.equal(result.title, "Sliding Window & Two Pointers");
  assert.equal(result.children[0].id, "sliding_window/s1");
  assert.equal(result.children[0].title, "1. Fixed-Length Sliding Window");
  assert.equal(result.children[0].problems.length, 1);
  assert.equal(
    result.children[0].problems[0].title,
    "Maximum Number of Vowels in a Substring of Given Length"
  );
  assert.equal(result.children[0].problems[0].difficulty, 2);
  assert.equal(result.children[0].problems[0].is_premium, false);
  assert.equal(untranslated.size, 0);
});

test("records untranslated Chinese headings in untranslated set", () => {
  const untranslated = new Set();
  const out = translateHeading("未知新章节", {}, untranslated);
  assert.equal(out, "未知新章节");
  assert.equal(untranslated.has("未知新章节"), true);
});

test("deduplicates identical problem slugs within the same section", () => {
  const rawTopic = {
    title: "Sliding Window",
    last_update: "2026-11-15",
    children: [
      {
        id: "s6",
        title: "Grouped Loops",
        problems: [
          { id: "2760", title: "A", slug: "longest-alternating-subarray", score: null, isPremium: false },
          { id: "2760", title: "A", slug: "longest-alternating-subarray", score: 1420, isPremium: false },
        ],
        children: [],
      },
    ],
  };
  const catalog = new Map([
    [
      "longest-alternating-subarray",
      { frontendId: "2760", title: "Longest Even Odd Subarray With Threshold", difficulty: 1, paidOnly: false },
    ],
  ]);
  const untranslated = new Set();
  const result = transformTopic("sliding_window", rawTopic, catalog, {}, untranslated);
  assert.equal(result.children[0].problems.length, 1);
  assert.equal(result.children[0].problems[0].score, 1420);
});
