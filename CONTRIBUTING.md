# Contributing

## Commit messages

This project follows [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/). Use the following format:

```text
<type>(<optional-scope>): <description>
```

Examples:

```text
feat(portfolio): add allocation summary
docs(adr): define valuation data authority
chore(tooling): configure the TypeScript formatter
```

Use an imperative, lowercase description without a trailing period. Keep each commit focused on one coherent change. A scope is optional; use one only when it adds useful context, such as `frontend`, `portfolio`, `broker`, `api`, `database`, `tooling`, or `adr`.

### Choosing a type

Choose the type from the effect of the commit, not from the files it happens to touch.

| Type | Use when | Do not use when |
| --- | --- | --- |
| `feat` | Adding or materially extending user-, API-, or domain-visible capability. | The change only reorganizes existing behavior or updates supporting material. |
| `docs` | Changing only documentation, including README content, ADRs, architecture notes, examples, or code comments. | Documentation accompanies a functional change; use the functional change's type instead. |
| `chore` | Performing repository maintenance that changes neither product behavior nor documentation content, such as routine tooling, dependency, or housekeeping work. | `docs`, `build`, `ci`, `test`, or another more precise type describes the change. |
| `fix` | Correcting incorrect product behavior. | Adding a new capability. |
| `refactor` | Restructuring code without changing observable behavior. | The change fixes behavior or adds capability. |
| `test` | Adding or correcting tests without changing product behavior. | Tests accompany a feature or fix in the same commit. |
| `build` | Changing the build system, packaging, or build dependencies. | The change affects only CI automation. |
| `ci` | Changing continuous-integration configuration or scripts. | The change affects local build behavior instead. |
| `perf` | Improving performance without otherwise changing behavior. | The primary purpose is a feature, fix, or refactor. |
| `style` | Changing formatting or other non-functional code style only. | The change updates prose documentation or restructures code. |
| `revert` | Reverting an earlier commit. | A normal corrective change is clearer as `fix`. |

Prefer the most specific type. In particular, documentation work is `docs`, not `chore`; dependency-only maintenance is normally `chore(deps)` unless it specifically changes build behavior.

### Bodies, issues, and breaking changes

Add a body when the reason, constraints, or trade-offs are not evident from the subject. Explain why the change is needed rather than narrating the diff. Reference issues in a footer when applicable, for example `Refs: #123` or `Closes: #123`.

Mark a breaking change with `!` before the colon and describe its impact in a `BREAKING CHANGE:` footer:

```text
feat(api)!: replace position value fields

BREAKING CHANGE: API clients must read the new money object instead of amount and currency fields.
```

### Repository baseline

At the time this convention was adopted, the repository history contained documentation-only work and consistently used `docs:` subjects. Those commits already conform to this policy and should not be rewritten. Use the types above as implementation and project automation are added.

### Before committing

- Split unrelated changes into separate commits.
- Check that the selected type describes the commit's primary effect.
- Include related tests and documentation with the feature or fix when they form one atomic change.
- Do not include credentials, tokens, account data, or other secrets in commits or commit messages.
