import { registerHooks } from "node:module";

// Keep Vite-style extensionless imports in application source. Node strips
// TypeScript types natively in the supported Node 22 release.
registerHooks({
  resolve(specifier, context, nextResolve) {
    // Match Vite's MIDI module entry; the package's webpack CommonJS entry
    // does not expose a statically detectable named Midi export in Node.
    if (specifier === "@tonejs/midi") return nextResolve("@tonejs/midi/dist/Midi.js", context);
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".")) throw error;
      return nextResolve(`${specifier}.ts`, context);
    }
  },
});
