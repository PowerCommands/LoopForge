// Capture the final live bus at its audio-clock frame positions. Leave the
// output silent so running the suite never plays through the user's speakers.
class Capture extends AudioWorkletProcessor {
  process([channels, sync], outputs) {
    // Some Chrome callbacks report the previous quantum's currentFrame.
    // Anchor once to a scheduled pulse on a separate input, then count PCM.
    if (this.next === undefined) {
      const start = sync[0]?.findIndex((value) => value > 0);
      if (start === undefined || start < 0) return true;
      this.next = -start;
    }
    this.port.postMessage({ frame: this.next, channels });
    this.next += outputs[0][0].length;
    return true;
  }
}
registerProcessor("capture", Capture);
