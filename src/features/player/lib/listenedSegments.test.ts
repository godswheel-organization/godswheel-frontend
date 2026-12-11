import { describe, expect, it } from "vitest";
import { ListenedSegments } from "./listenedSegments";

const play = (tracker: ListenedSegments, from: number, to: number, step = 0.25) => {
  for (let t = from; t <= to + 1e-9; t += step) tracker.observe(t);
};

describe("ListenedSegments", () => {
  it("records a stretch of playback in whole seconds", () => {
    const tracker = new ListenedSegments();
    play(tracker, 0, 45.6);
    tracker.stop();
    expect(tracker.take(1800)).toEqual([[0, 46]]);
    expect(tracker.take(1800)).toEqual([]);
  });

  it("doesn't count what a seek skipped over", () => {
    const tracker = new ListenedSegments();
    play(tracker, 0, 20);
    play(tracker, 600, 630);
    expect(tracker.take(1800)).toEqual([
      [0, 20],
      [600, 630],
    ]);
  });

  it("starts again after a pause, and counts a seek backwards as a new stretch", () => {
    const tracker = new ListenedSegments();
    play(tracker, 10, 40);
    tracker.stop();
    play(tracker, 40, 50);
    play(tracker, 30, 35);
    expect(tracker.take(1800)).toEqual([
      [10, 40],
      [40, 50],
      [30, 35],
    ]);
  });

  it("splits a stretch still playing so the two halves touch", () => {
    const tracker = new ListenedSegments();
    play(tracker, 0, 12.7);
    expect(tracker.take(1800)).toEqual([[0, 13]]);
    play(tracker, 12.75, 25.3);
    expect(tracker.take(1800)).toEqual([[12, 26]]);
  });

  it("keeps within the sermon's length, and drops what's past it", () => {
    const tracker = new ListenedSegments();
    play(tracker, 1795, 1800.4);
    tracker.stop();
    tracker.observe(5);
    tracker.observe(5.2);
    expect(tracker.take(1800)).toEqual([
      [1795, 1800],
      [5, 6],
    ]);
    play(tracker, 1800.1, 1800.4);
    tracker.stop();
    expect(tracker.take(1800)).toEqual([]);
  });

  it("puts back a batch that couldn't be sent, ahead of the next", () => {
    const tracker = new ListenedSegments();
    play(tracker, 0, 30);
    const batch = tracker.take(1800);
    tracker.restore(batch);
    play(tracker, 30.25, 40);
    expect(tracker.take(1800)).toEqual([
      [0, 30],
      [30, 40],
    ]);
  });
});
