# Documentation map

| Document                                                   | What it is                                                        |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| [`../README.md`](../README.md)                             | What Postarella is, how to deploy it, and what each network needs |
| [`../CHANGELOG.md`](../CHANGELOG.md)                       | What each release includes and leaves out                         |
| [`SPEC.md`](SPEC.md)                                       | The stable contract: goals, architecture, data model              |
| [`roadmap/v1.md`](roadmap/v1.md)                           | Milestones for the first release, with checklists                 |
| [`roadmap/v2.md`](roadmap/v2.md)                           | Ideas for after the first release                                 |
| [`DECISIONS.md`](DECISIONS.md)                             | Log of non-obvious choices, with a table of contents              |
| [`TODO.md`](TODO.md)                                       | Open work, marked Operator or Agent                               |
| [`MAINTAINING.md`](MAINTAINING.md)                         | How the maintainer deploys and keeps secrets                      |
| [`release-0.1.0.md`](release-0.1.0.md)                     | Release readiness notes and checklist for 0.1.0                   |
| [`research/README.md`](research/README.md)                 | Index of the research reports                                     |
| [`guides/`](guides)                                        | Hand setup for Meta and YouTube (planned networks)                |
| [`TECH_STACK.md`](TECH_STACK.md)                           | The shared KIFF stack. Managed by a template; do not edit here    |
| [`STACK_NOTES.md`](STACK_NOTES.md)                         | Findings that apply to the whole stack                            |
| [`FALLOW.md`](FALLOW.md)                                   | The dead code and duplication check in CI                         |
| [`ISSUES.md`](ISSUES.md), [`REFERENCES.md`](REFERENCES.md) | Upstream bugs being tracked, and sources                          |

`TECH_STACK.md` stays in `docs/` because the template tool that manages it writes it there,
and `AGENTS.md`, `env.ts` and the secrets script point to that path.
