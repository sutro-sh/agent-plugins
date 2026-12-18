# Crit

Review a design in Claude Code or Codex. Open your project, choose a page and tell Crit what someone should be able to do there. For example, “Review the share dialog. Is it clear how to send the invitation?”

In Claude Code, run `/plugin install crit --marketplace sutro-sh/agent-plugins`. In Codex, run `codex plugin marketplace add sutro-sh/agent-plugins` followed by `codex plugin add crit@sutro`. Return to your original conversation after reloading the plugin.

Use the built-in rubric locally or sign in through the browser to review with your workspace’s published Crit. Hosted reviews send the screenshot and brief to Crit. A review alone leaves your source untouched.

Open a highlighted finding and choose **Request fix**, or ask for that change in chat. Crit shows the edit and checks the same element again using the same rubric version. Requesting a fix does not save the finding as your feedback.

Say “Crit on” for design guidance and automatic reviews in this chat. With feedback enabled, your comments and screenshots go to your workspace and may be visible to teammates. Say “Crit off” to stop.
