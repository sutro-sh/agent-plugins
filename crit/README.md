# Crit

Review a design in Claude Code or Codex. Open your project, choose a page and tell Crit what someone should be able to do there. For example, “Review the share dialog. Is it clear how to send the invitation?”

## Install Crit

- In Claude Code, run `/plugin marketplace add sutro-sh/agent-plugins`, then `/plugin install crit` and `/reload-plugins`.
- In Codex, run `codex plugin marketplace add sutro-sh/agent-plugins`. Open `/plugins` and select **Crit**, or run `codex plugin add crit --marketplace crit`. Restart Codex.

Return to your original conversation. Use the built-in rubric locally or sign in through the browser to review with your workspace’s published Crit. Access to the hosted preview is by invitation. Hosted reviews send the screenshot and brief to Crit. A review alone leaves your source untouched.

## Review a design

When you ask ChatGPT or Claude to build or improve a design, the agent shows the first stable draft in chat, then Crit shows checks as they run. Passing checks and early flags appear together when scores stream in. Each revision is visible during its recheck. Your agent automatically fixes verified issues in scope and checks the revised design using the same rubric version. With Crit on, compare **Before** and **After** and use **Undo** or **Redo** for a linked edit. With only a screenshot, the agent can show a corrected preview. For a review alone, you can choose **Request fix** on a finding. Generated requests are never saved as your feedback.

Say “Crit on” for design guidance and automatic reviews in this chat. With feedback enabled, your comments and screenshots go to your workspace and may be visible to teammates. Say “Crit off” to stop.

## Switch from the Sutro marketplace

If you installed `crit@sutro`, check that the old marketplace points to `sutro-sh/agent-plugins` and has no other plugins you need. For a user-level install, remove the old entry before following [Install Crit](#install-crit).

- In Claude Code, run `claude plugin uninstall --keep-data crit@sutro`, then `claude plugin marketplace remove sutro`.
- In Codex, run `codex plugin remove crit@sutro`, then `codex plugin marketplace remove sutro`.

Your hosted workspace stays the same. Sign in again if prompted.
