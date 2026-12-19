export type RandomSource = () => number;

export const GENERATION_ENGINE_VERSION = "3.0.0";

export function createGenerationSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

// Hash the seed, stream and revision into a non-zero 32-bit xorshift32 state.
// Streams never consume each other's random values. This is a musical PRNG,
// not a cryptographic random-number generator.
export function createRandomStream(seed: number, stream: string, revision = 0): RandomSource {
  let state = 2166136261;

  for (const character of `${seed >>> 0}:${stream}:${revision}`) {
    state = Math.imul(state ^ character.charCodeAt(0), 16777619) >>> 0;
  }

  if (state === 0) {
    state = 1;
  }

  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
