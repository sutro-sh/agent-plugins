# Sutro agent plugins

Plugins from Sutro for Claude Code and Codex.

## Crit

Crit is a hosted service that reviews visual work, such as web pages and interfaces, against a design rubric before you hand it over.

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

You sign in with Google the first time a Crit tool runs. Crit is in private preview, and access is by invitation only.

## Source

The source lives in Sutro's private monorepo. It is published here.
