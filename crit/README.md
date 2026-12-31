# Crit

Review a design in Claude Code or Codex. Open your project, choose a page and tell Crit what someone should be able to do there. For example, “Review the share dialog. Is it clear how to send the invitation?”

## Install Crit

- In Claude Code, run `/plugin marketplace add sutro-sh/agent-plugins`, then `/plugin install crit` and `/reload-plugins`.
- In Codex, run `codex plugin marketplace add sutro-sh/agent-plugins`. Open `/plugins` and select **Crit**, or run `codex plugin add crit --marketplace crit`. Restart Codex.

Return to your original conversation. You can use the built-in rubric locally without signing in.

To review with your workspace’s published Crit, open `/mcp` in Claude Code and select **Crit**, or follow the Crit connection prompt in Codex. In the browser, sign in with Google and allow the plugin to connect. Signing in on the website alone doesn’t connect the plugin.

The first time you sign in at [withcrit.com](https://withcrit.com), Crit creates a private workspace for you. Hosted reviews send the screenshot and brief to Crit. A review alone leaves your source untouched.

## Review a design

When you ask ChatGPT or Claude to build or improve a design, the agent shows the first stable draft in chat, then Crit shows checks as they run. Passing checks and early flags appear together when scores stream in. Each revision is visible during its recheck. Your agent automatically fixes verified issues in scope and checks the revised design using the same rubric version. In the Desktop comparison, switch between **Before** and **After** and use **×** to draft a request to undo one change. With only a screenshot, the agent can show a corrected preview. For a review alone, you can choose **Request fix** on a finding. Generated requests are never saved as your feedback.

In Claude Desktop’s Code tab, a purple loader appears in the conversation as soon as Crit accepts a screenshot. Where Claude lets Crit customize a completed tool row, **Crit review details** opens the original row. Claude may show its connector row directly. Leave it folded to use the review. For a one-time review the plugin can display the same project PNG Claude showed in chat. It matches that rendered attachment to the successful upload in this turn, reads the unchanged file locally (up to 2 MiB) and keeps it in memory. It never uploads another copy or enables saving. Other formats or unmatched uploads keep the draft in chat. On clients without inline placement Claude reports progress in chat.

Choose a row above the image. For longer reports, choose a range beside the tabs to move between groups of five. Search matches both the original and revised wording. Use the picker in search to jump to a result by name. When Crit knows the location, the preview outlines the selected area. Browsing leaves the draft untouched. For a review alone, open **…** on the selected finding and choose **Fix this** to prepare a chat request. Use **×** to reject one applied change or **Restore** to restore it. Check the draft before sending. Routine checks and authorized fixes continue automatically.

With Crit on, the mod requests the submitted preview once from the same Crit chat. When Claude links authorized code to measured sections of that preview, a dashed purple outline tours them while a scan line sweeps the whole image. The tour isn’t a result. The rule above the image is the one being checked, and a solid outline marks the area for the row you select. Code and diffs stay out of the card. Without a reliable match, Crit scans the whole image.

Compare two linked renders with **Before** and **After**. Switch between issues and changes to inspect the highlighted area. A one-time review can compare two matching renders in this session without saving a pair. With only one render, **… → Preview fixes** prepares a request for a corrected copy. A comparison appears once Claude renders and rechecks the copy.

Click the inline preview to comment. Crit outlines the smallest measured area at your click or drops a pin on the image. Click again to move it. The editor below the preview lets you change the target or choose **Whole design**. **Send to chat** shares the note in this conversation. Saving it to a workspace is a separate choice.

Say “Crit on” for design guidance and automatic reviews in this chat. With feedback enabled, Crit saves your comments and screenshots to the connected workspace. Teammates can see feedback saved in a shared workspace. Feedback in your personal workspace stays private. Say “Crit off” to stop.

## Create a starter rubric

Ask “Help me create a starter rubric from my design feedback.” In Claude Code you can also run `/crit:crit-setup` with that request. Share a few comments you often make and say which projects they apply to. If you have a Claude or ChatGPT export, open it locally and paste only the excerpts you want the chat provider to see.

Review the proposed checks and choose which to keep, edit or drop. You can use the approved checks in this chat or copy them into a future one. Drafting leaves your workspace rules unchanged.

## Switch from the Sutro marketplace

If you installed `crit@sutro`, check that the old marketplace points to `sutro-sh/agent-plugins` and has no other plugins you need. For a user-level install, remove the old entry before following [Install Crit](#install-crit).

- In Claude Code, run `claude plugin uninstall --keep-data crit@sutro`, then `claude plugin marketplace remove sutro`.
- In Codex, run `codex plugin remove crit@sutro`, then `codex plugin marketplace remove sutro`.

The plugin connects to your personal workspace at [withcrit.com](https://withcrit.com). If you used the Sutro team workspace, use your separate staff connection for team reviews. Switching marketplaces doesn’t move team critics or feedback into your personal workspace.
