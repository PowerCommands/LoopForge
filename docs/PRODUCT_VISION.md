# LoopForge 2.0 product vision

**From musical ideas to song sketches.**

## Purpose

LoopForge helps musicians find inspiration and develop promising musical ideas into editable musical material. The product should evolve from a randomized loop generator into a lightweight musical idea development environment, bridging early songwriting and professional music production.

The primary measure of success is **how quickly a musician can discover a musical idea they genuinely want to develop.** Musical depth, speed and creative control should reinforce each other. A musician should be able to hear an idea quickly, identify something worth keeping and experiment without unnecessary technical decisions.

## The creative workflow

**Generate → Discover → Keep → Vary → Develop → Export**

| Stage | Intended experience |
| --- | --- |
| Generate | Create a short, musically coherent starting idea with immediate feedback. |
| Discover | Hear, compare and identify a compelling melody, harmony, rhythm or instrumental interaction. |
| Keep | Preserve the accepted musical material and its identity. |
| Vary | Explore a meaningful change while retaining the aspects the musician values. |
| Develop | Extend motifs, phrases and instrumental relationships into coherent song sections. |
| Export | Transfer editable MIDI and suitable audio to professional or external creative tools. |

Studio supports the Keep, Vary and Develop stages. Musicians can keep the performed events of any combination of chords, melody, bass and drums, choose a subtle, moderate or strong interpretation of the current idea, and compare interpretations through undo and redo. The existing mood and sequence settings guide shared rhythmic relationships and expressive performance. A promising loop can become a multi-section song sketch with related motifs, controlled contrast and different musical roles. Musicians can preserve individual sections, develop alternatives and save the complete arrangement in the Library for further production.

The optional Experimental composition mode gives familiar ideas unexpected harmonic movement, space and responses between instruments. A shared generation seed makes it easy to compare interpretations. Practical use and owner feedback will guide any future development after this modernization initiative.

## Representative experiences

These workflows are available for evaluation. See the [roadmap](ROADMAP.md) for their implementation records.

- Generate a four-bar idea and keep its melody while exploring alternative harmonizations.
- Preserve a bassline while changing the surrounding arrangement.
- Develop a recognizable motif or hook through repetition and variation.
- Explore different rhythmic interpretations and change musical character while preserving identity.
- Create related verses and choruses with meaningful contrasts and transitions.
- Export editable MIDI and rendered audio to a DAW.

Developing imported fragments, chord progression input and service-specific AI workflows are deferred.

## Product boundaries and differentiation

LoopForge occupies the space between simple random chord and loop generators, professional DAWs and end-to-end generative AI music services. Its distinctive strength is developing existing ideas while preserving musical identity and creative control.

The product remains a focused inspiration and song-sketch tool. Full multitrack audio production, general-purpose synthesizer editing and replacement of applications such as Logic Pro, Cubase and FL Studio or external generative music services fall outside that purpose. Professional and external production environments are natural destinations for the material created in LoopForge.

Rule-based, probabilistic and constrained musical generation can support this vision. AI and machine learning are optional when they demonstrate creative value. Core creative workflows remain accessible without external AI accounts, inference credits or sending private musical ideas to remote services.

## Evaluating progress

Alongside time to discover an inspiring idea, evaluate:

- Musical quality, including coherence, expressiveness, memorable motifs and the interaction of parts.
- Creative discovery and diversity, including controlled surprise and meaningful variation.
- Recognizability of related variations and continuity between sections.
- Ease and speed of experimentation, immediate feedback and simplicity of the interface.
- Safe preservation of accepted ideas and the ability to explore alternatives.
- Reliable playback and export of useful, editable musical material.

Automated correctness and actual listening evaluation serve complementary roles. The [architecture](ARCHITECTURE.md) describes the technical foundation and the [listening guide](phases/phase-08-experimental-composition.md#listening-guide) provides repeatable examples.
