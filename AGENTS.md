# LoopForge development instructions

**LoopForge 2.0 – From musical ideas to song sketches.**

Use this file as the entry point for every development task. The repository is the durable source of project knowledge. The latest explicit user instructions define the authorized scope.

## Product and musical direction

LoopForge is a musical idea generator, inspiration tool and lightweight songwriting environment. It helps musicians discover, preserve and develop editable musical material for use in professional production environments.

- Follow the creative workflow **Generate → Discover → Keep → Vary → Develop → Export**.
- Prioritize creative usefulness, speed, musical quality, inspiration, meaningful variation, preservation of ideas, simplicity, immediate feedback and low operational complexity. A musician should be able to discover a promising idea within seconds and develop it with few technical decisions.
- Keep the product focused on idea development. Full DAW functionality, complete audio production, general-purpose synthesizer editing, and replacing professional DAWs or external generative music services are outside the product's intended scope.
- Evaluate a feature by its benefit to the creative process. Additional controls need a musical or practical purpose.
- Aim for coherent harmony, expressive timing, dynamics, articulation, motifs and memorable hooks, meaningful repetition, tension and resolution, rhythmic interaction between instruments, breathing room, coherent section development and controlled surprise. Musical correctness is a minimum standard. Music should also be interesting, expressive and creatively useful.

See [Product vision](docs/PRODUCT_VISION.md) for the intended experience and success criteria.

## Musical and technical architecture

The following musical data principles are approved long-term objectives. Consult [Architecture](docs/ARCHITECTURE.md) for the current implementation and its limitations.

- Maintain one authoritative musical representation and preserve musical events losslessly, including timing, pitch, duration, dynamics and harmonic identity.
- Distinguish musical structure from expressive performance. Make quantization intentional, editing non-destructive and generation reproducible where appropriate.
- Keep generation, editing, playback and export consistent. Preserve saved musical ideas safely, including data created by older versions.
- Retain the React, TypeScript, Vite, Tone.js, Tonal, MIDI, browser execution and Docker foundation unless a compelling reason for change is demonstrated. Prefer incremental improvements and reuse existing logic.
- Avoid competing core implementations, duplicate authoritative models, unnecessary frameworks or infrastructure, speculative abstractions, premature optimization, mandatory external services and dependencies without demonstrated value. Use third-party libraries for clear benefits while keeping LoopForge-specific creative decisions in the application.
- AI is optional. Prefer effective rule-based, probabilistic and constraint-based musical generation where appropriate. Adopt machine learning only when it measurably improves musical quality, creative usefulness or discovery speed. Core workflows must remain usable without external AI accounts, inference credits, mandatory network access for generation or editing, large model downloads or uploads of private musical ideas.

The strategic direction is recorded in [ADR 0001](docs/decisions/0001-loopforge-2-strategic-direction.md).

## Engineering standards

- Use English for source comments, errors, technical status messages and project documentation. Use descriptive names, readable implementations, appropriate TypeScript type safety, clear responsibilities and useful existing repository conventions.
- Avoid unnecessary duplication. Document significant architectural choices and any temporary workaround with its purpose and limitations.
- Verify every phase appropriately. Prioritize automated regression tests, deterministic musical fixtures, event correctness, timing and harmony, persistence and export integrity, and practical application testing. Listen to generated and edited music whenever supported. Passing automated tests alone cannot establish musical quality. Preserve meaningful test assertions.
- Before adding or upgrading dependencies, verify stable release availability, maintenance, licensing, known vulnerabilities, transitive dependencies, actual integration benefits, browser compatibility and runtime costs. Maintain application dependencies and container infrastructure. Treat datasets, samples, SoundFonts and model weights as separately licensed assets.
- Protect credentials and secrets, including cloud access tokens and private musical data. Production deployment requires explicit user approval. Follow the [build and deployment guidance](README.md#docker) and the [security reviews](NGINX_SECURITY_UPDATE.md).
- Starting with Phase 05, use `1.0.NNN` for the application version displayed in the [footer](src/components/AppShell.tsx), where `NNN` is the phase number padded with leading zeros to three digits. Phase 05 uses `1.0.005`, Phase 06 uses `1.0.006`, and subsequent phases follow the same pattern. Update the footer during each authorized implementation phase and verify the displayed version in the evaluation build before handing it over.

## Scope and autonomy

Exercise professional judgment within the authorized task. Choose a better technical approach when justified, document significant decisions, distinguish verified results from assumptions and report limitations and unresolved issues. Request clarification for irreversible or strategically significant decisions that cannot reasonably be made independently.

Respect the current phase and avoid unrelated scope expansion. Each new implementation phase requires a separate authorized development task. See the [roadmap](docs/ROADMAP.md).

Implementation phases should normally deliver working application changes, appropriate automated tests, updated documentation, a verified build suitable for evaluation, and a concise implementation and verification report. The user primarily wants to evaluate the working application. Create user-facing videos, screenshots and comparison artifacts only when explicitly requested. Internal diagnostics are acceptable when useful. Match verification and deliverables to the task, including documentation-only phases.

## Mandatory development continuity workflow

### At the beginning of every development task

1. Read this file.
2. Read [Project status](docs/PROJECT_STATUS.md).
3. Review the relevant parts of the [product vision](docs/PRODUCT_VISION.md).
4. Review the relevant [architecture documentation](docs/ARCHITECTURE.md).
5. Review the [roadmap](docs/ROADMAP.md).
6. Review relevant [phase records](docs/phases/) and [architectural decisions](docs/decisions/). Consult historical [assessments](docs/assessments/) where available.
7. Inspect actual repository state, including relevant source, configuration, Git changes and history. Preserve unrelated user changes. Investigate and correct discrepancies between documentation and source.
8. Identify the authorized scope of the current task from the latest explicit user instructions.

### During development

- Respect the product and architectural principles, implement the authorized functionality, maintain appropriate tests, record significant decisions and track unresolved issues.
- Keep changes within scope and preserve existing musical material. Use relative repository links and concise English documentation.

### At the end of every development task

1. Verify the implementation with checks appropriate to the authorized work.
2. Update [Project status](docs/PROJECT_STATUS.md) with the actual state and verification results.
3. Update [Architecture](docs/ARCHITECTURE.md) if architecture changed.
4. Update the [roadmap](docs/ROADMAP.md) if the approved direction changed.
5. Create or update the relevant [phase record](docs/phases/).
6. Record significant architectural decisions in [decisions](docs/decisions/).
7. Update relevant [changelog](CHANGELOG.md) information.
8. Report known limitations and unresolved issues.
9. Identify the recommended next step.
10. Stop and wait for further authorization.

Do not depend on previous conversations being available. Keep project status concise and retain historical records as evidence of what was decided, done and verified at the time.
