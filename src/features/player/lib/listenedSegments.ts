// The stretches of a sermon actually heard, for the API's listening stats (POST /sermons/:id/playback-sessions).
// A play counts once 30 seconds are heard, and a session is complete at 90% of the sermon. So only time that played
// counts: a seek starts a new stretch, and the part skipped over is never added.

export type Segment = [start: number, end: number];

// timeupdate fires about four times a second while playing (less often in a background tab). A bigger step than
// this between two updates is a jump (a seek, or the position being set), not listening.
const MAX_STEP_SECONDS = 5;

export class ListenedSegments {
  private open: { start: number; last: number } | null = null;
  private closed: Segment[] = [];

  // The position while the audio is playing.
  observe(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    const open = this.open;
    if (open && seconds >= open.last && seconds - open.last <= MAX_STEP_SECONDS) {
      open.last = seconds;
      return;
    }
    this.stop();
    this.open = { start: seconds, last: seconds };
  }

  // Playback paused, stalled, ended or jumped: the stretch so far is done.
  stop() {
    if (this.open && this.open.last > this.open.start) this.closed.push([this.open.start, this.open.last]);
    this.open = null;
  }

  // Everything heard since the last take, as the API wants it: whole seconds, within the sermon's length, each at
  // least a second long. Rounded outwards, so a stretch split between two batches still joins up on the API (it only
  // merges stretches that touch); that claims under a second at each end. A stretch still playing carries on.
  take(lengthSeconds: number): Segment[] {
    const pending = [...this.closed];
    if (this.open && this.open.last > this.open.start) {
      pending.push([this.open.start, this.open.last]);
      this.open = { start: this.open.last, last: this.open.last };
    }
    this.closed = [];
    const limit = Math.floor(lengthSeconds);
    return pending
      .map(([start, end]): Segment => [Math.floor(start), Math.min(Math.ceil(end), limit)])
      .filter(([start, end]) => end > start);
  }

  // Puts back segments that couldn't be sent, to go with the next batch.
  restore(segments: Segment[]) {
    this.closed.unshift(...segments);
  }

  // A different sermon: nothing carries over.
  reset() {
    this.open = null;
    this.closed = [];
  }
}
