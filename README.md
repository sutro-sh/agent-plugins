# Sutro agent plugins

Plugins from Sutro for Claude Code and Codex.

## Crit

Crit reviews visual work, such as web pages and interfaces, against a design rubric before you hand it over.

### Claude Code

```
/plugin marketplace add sutro-sh/agent-plugins
/plugin install crit@sutro
```

### Codex

```
codex plugin marketplace add sutro-sh/agent-plugins
```

Then install Crit from `/plugins`, or run:

```
codex plugin add crit@sutro
```

### Access

Crit works without signing in: your agent has a subagent review its work against Crit's default rubric. To get your own Crit, which learns from the feedback you save, sign in with Google when your agent offers it. Hosted Crit is in private preview, and sign-in is by invitation only.

## Source

The source lives in Sutro's private monorepo. It is published here.
