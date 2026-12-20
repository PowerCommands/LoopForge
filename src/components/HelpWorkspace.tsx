import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

const HELP_SECTIONS = [
  {
    title: "Studio",
    body:
      "Choose key, scale, tempo, loop length, mood, generation layers and sequence settings for the next new idea. Current tempo changes the existing loop, and audible layers control monitoring independently. Reroll a layer to regenerate it in the current loop's musical context. Undo and redo also work after generation and rerolls.",
  },
  {
    title: "Experimental composition",
    body:
      "Switch Composition to Experimental for the next action. Try Generate a few times, or keep the part you love and use Moderate or Strong Vary. Listen for a familiar gesture answered by another instrument, an unexpected chord or a pause before the rhythm returns. Subtle stays close. Experimental sketches carry kept layers through every section. Clear Keep to reroll a protected layer. To compare the two modes with the same starting settings, open Replay a seed and use Generate from seed in each mode. Both Generate actions start fresh and clear Keep.",
  },
  {
    title: "Keep & Vary",
    body:
      "After listening to an idea, check Keep beside the layers you want to preserve. Choose Subtle for a close interpretation, Moderate to develop the phrase, or Strong for broader changes in the accompaniment and response. Vary works on the current loop, with every kept event preserved. Undo and redo let you compare versions. Hear controls monitoring; individual rerolls replace the selected part. Generate starts a fresh idea and clears the Keep selection. Add a promising variation to your arrangement to retain it for Library use.",
  },
  {
    title: "Piano Roll",
    body:
      "The Piano Roll shows the current loop as editable notes for chords, melody, and bass. You can move notes, resize them, delete them, transpose the whole loop, and switch the active edit layer without changing the basic timing grid.",
  },
  {
    title: "Save And Add",
    body:
      "Save stores the current edited loop state so the Current Loop summary follows your latest approved version. Add creates a new named loop in the arrangement from the current Piano Roll so you can build a song structure with several loop ideas.",
  },
  {
    title: "Song Sketch",
    body:
      "Find a promising current loop, choose Standard, Minimal, or Progressive in the Arrangement panel, then select Create Song Sketch. The related sections include a kept copy of your source idea. The current loop stays available in Studio. Creating a new sketch over an existing draft requires confirmation, and Arrangement Undo restores the previous draft. A saved Library arrangement remains available as its own idea. Preview the full sketch with Arrangement Play or hear an individual section. Keep section protects an entire saved section. To develop an unlocked section, set the Studio layer Keep choices and variation strength, then press Develop in that section. Arrangement Undo and Redo compare accepted versions, independently of the piano roll history. Open a section in the piano roll to edit it. Kept sections open as editable copies. Unkeep and reopen to update a kept arrangement entry, or select Add to keep an edited copy separately.",
  },
  {
    title: "Arrangement",
    body:
      "The Arrangement panel on the right is where you collect loops into a draft song structure or develop related sections automatically. You can rename loops, drag to reorder them, preview them, reopen a loop for editing, remove loops, save the arrangement to the Library, or export the whole draft directly as MIDI or WAV.",
  },
  {
    title: "Library",
    body:
      "Library shows saved arrangements. From there you can reopen an arrangement in Studio, preview its loops, export it, or remove it from local storage.",
  },
  {
    title: "Playback and Export",
    body:
      "Use Space to play or stop the Studio loop. Mute layers to focus on one part. Saved previews, arrangement playback and Studio exports include every layer. Volume only changes what you hear. At 100% the listening level matches the WAV level. Export a loop or complete arrangement from Studio, or a saved arrangement from Library. In Library, choose which layers to include throughout the arrangement in either format. WAV uses the playback samples at 48 kHz in 24-bit stereo. Loop files fit the bars exactly and include the previous pass’s ringing notes. Arrangements let the last notes ring out. MIDI keeps editable notes and tempo changes for your own instruments.",
  },
  {
    title: "Lyrics",
    body:
      "Lyrics lets you attach text to saved arrangements. Choose an arrangement, work on the left and right lyric panes, and keep your words connected to the musical structure you already saved.",
  },
  {
    title: "Settings",
    body:
      "Settings focuses on storage and maintenance. It is where you inspect app data, backup behavior, Dropbox sync, and the saved arrangement library model.",
  },
  {
    title: "Typical Workflow",
    body:
      "Generate and listen in Studio. Keep promising layers, vary the idea and compare versions. Refine in the Piano Roll, Save an approved edit, then create a song sketch or add the loop to an arrangement manually. Develop sections, save the arrangement to Library for lyrics, or export for further production.",
  },
] as const;

export function HelpWorkspace() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Help</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
          <p className="m-0">
            Loop Forge is built to help you sketch loops quickly, shape them into usable ideas, and assemble those ideas into
            a simple arrangement without leaving the app.
          </p>
          <p className="m-0">
            The sections below describe what each part of the program does and how they fit together in a practical workflow.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {HELP_SECTIONS.map((section) => (
          <Card key={section.title} className="bg-white/55 dark:bg-[#17152d]">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">{section.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="m-0 text-sm leading-6 text-muted-foreground">{section.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
