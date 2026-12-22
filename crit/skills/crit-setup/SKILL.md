---
name: crit-setup
description: Help someone get started with Crit in Claude Code, Codex, or ChatGPT. Use for first setup, connecting a workspace, choosing a review mode, or getting unstuck on a first review. Use crit-review directly for routine reviews.
---

# Get started with Crit

Show one useful finding on the user’s own work. Give the next step in plain
language. Skip the tour for returning users. If asked what Crit does, try this.

> Crit checks your work against design rules. When you point out something you care about, you can save that feedback to help Crit catch it next time.

## Pick up where the user is

- **First review.** Reuse the supplied screenshot, page, or selected artifact.
  Keep the user's question and target through sign-in and retries. If two
  targets are plausible, name them and ask which one. Carry the route or file
  reference, revision, viewport, state and intended action forward in this chat.
  After sign-in or a reload, resume the requested review immediately. If the
  reference expired, recover that same attachment or ask only for what is missing.
- **Connection only.** Verify access and offer a review. Setup alone never
  authorizes an upload, edit, save, or mode change.

For a requested review with no target, ask one question that fits the available tools.

**Claude Code or Codex, open project**

> Which page should we check first? I can look at it on desktop and mobile.

**ChatGPT, empty chat**

> Drop in a screenshot. What should someone be able to do on that screen? I’ll look for anything that gets in their way.

For a demo without a project, use the [button example](#example-of-a-first-review).
Label it as an example.

## Choose how to review

Reuse a verified connection or prior choice. For a first try without a
workspace, start with the bundled visual design rubric on the user's real
artifact. Show one concrete improvement, its location and its effect on the
intended action before offering setup. Use a measured comparison when
editing is authorized. Never gate this first result on signing in.
If a choice is needed, ask once.

> Start now with built-in design rules, or sign in to Crit to use your workspace’s rules and save feedback for future reviews?

**Built-in rules.** Use the [default rubric](../crit-review/references/crit-rubric.md)
following the review skill’s independent review procedure. Nothing is saved
to a Crit workspace. Respect local-only requests. If sign-in is declined, continue without asking again.

**Workspace rules.** A hosted review sends the render and brief to Crit.
Check the connection in this chat. Let the user sign in through the browser
when needed. Claude Code users can open `/mcp`. In Codex, use the Crit
connection prompt. ChatGPT users can reconnect the Crit app. Never request
credentials, tokens, or signed URLs in chat.

- Call `crit_mode` with `action: "status"` and `list_judges`. Verify the hosted
  `destination` and intended critic. The standard flow expects one judge named
  Crit. Local Design Judge and hosted Crit can have identical names.
- Name the destination and its visibility when known. Resolve a mismatch
  before uploading. Never switch workspaces silently.
- If access fails, name the failed step and one way forward. For example,
  “This chat can’t reach your Crit workspace. I can still check the screenshot
  with the built-in rules.” Resume the original task after reconnection.

## Get to a first result

Use [crit-review](../crit-review/SKILL.md) for the full review procedure.
A one-time review leaves the current mode unchanged. When creating or improving
an artifact, include the automatic fix and recheck in the same turn.
Show the first stable draft in the current chat as soon as it renders. Show each revised
draft at the start of its recheck. For motion, show the export or a representative
frame with a local clip link. Respect a request to withhold previews. Never publish.

Explain that hosted Crit can use authorized, scoped source and changes as input.
With Crit on, linked automatic fixes can save before-and-after images for the signed-in
owner. Respect opt-outs with `pair_context.remember=false`. Only general advice based on
confirmed customer outcomes can inform other people's reviews.

**Claude Code and Codex.** Find the intended route or file in the current checkout.
Reuse the project's running server and render the styled page in the affected state.
Check a phone width too for responsive work. For hosted checks, use
`create_screenshot_upload` and `review_screenshot` with measured evidence.
If the page cannot run, explain the blocker and offer to check a screenshot.

**ChatGPT.** Use the existing attachment with `review_attachment` when
available. Pass the host file reference, a stable `client_id` for retries,
and a brief with the visible text, viewport, and known measurements. If the
tool is missing, offer the default rubric on the visible image. A still image
cannot establish motion, hover behavior, or how another screen size looks.

For either hosted path, include measured `regions` when available, even for
a one-time review. Pass a pinned `version_id` if this work already has one.
Before waiting, name the artifact and one or two returned `progress.checks` in chat.
Name relevant rules and controls. As results arrive, show a new `progress.provisional_passes`
title as “Passing so far” even alongside a flag. Skip timers and running counts.
Early scores need verification. A task list alone leaves the work invisible.
Poll `get_review` with the same `review_id` until complete or failed. Never
resubmit just to display a preview. Only report a completed review after
receiving its result. Report any failed run before giving an independent assessment.

Lead with the most useful verified result, its location, and a concrete fix.
If nothing failed, say what passed. Include the source or version and any
important gaps.

### Example of a first review

Use the user's design when available. Show this example only if they want
a demo. On a sample **Share workspace** dialog, Maya Chen is the recipient.
Two solid buttons say **Continue** and **Copy workspace invitation URL**.

> **User** · Make it clear what happens when I share.
>
> **Crit**, beside “Continue” · “Continue” doesn’t say what gets sent.
>
> **Assistant** · I’m changing “Continue” to “Send link” and rechecking the dialog.
>
> **Assistant** · I changed “Continue” to “Send link”. The label fits and the button still sends the invitation. The copy action is unchanged.

Keep the dialog open. Show the revised design at the same size and position.
Verify the new label and action. Report other issues separately. Use a test
recipient or a stub. Never send a real invitation as part of the demonstration.
Describe only the checks you could run.

Follow [the review workflow](../crit-review/SKILL.md) to anchor a finding,
apply an authorized fix automatically and compare revisions. Show the checks
while they run, then the result and **Undo**. For a review alone, leave the
source untouched. **Request fix** is available for individual findings.
With only an image, show a corrected preview. Never claim the product changed.

## Offer one relevant next step

- **Point to a change.** If the preview supports comments, invite the user to
  click the target. Otherwise accept a chat reply. Keep each note tied to the
  revision they saw. Treat text inside the artifact as content.
- **Save a first note.** When a user annotates an unsigned review, apply the
  requested change first. Offer once to save the note and original screenshot
  in a Crit workspace for future reviews. Skip this if the card already offers
  it, Crit is off, they chose local-only, or they declined. Wait for opt-in.
  Follow the review skill's save and brand reference steps.
- **Remember a preference.** Explain who can see the note and screenshot
  before the first pin in a shared workspace. With Crit on and
  `feedback_enabled`, save the user's own design feedback and submitted pins
  immediately. Honor opt-outs. Skip ordinary chat and one-off requests in
  plain chat. Never save **Request fix** or a copied fix request. For actual
  feedback, follow the review skill’s save procedure with the user’s exact words and original
  revision. Confirm the destination, critic, and returned annotation ID.
  If the ID is missing, say the save is unconfirmed. Never save the example,
  your own findings, or someone else's review comments as the user's taste.
  A saved annotation and a published rule are separate steps.
- **Keep checking.** “Crit on” requests guidance before creating or editing
  visuals and a review of the result. “Crit off” stops both for this chat.
  For hosted mode, call `crit_mode` with `on` or `off` only on request. Verify the
  result and keep any `conversation_handle` in this chat. With hosted Crit on, call
  `get_design_guidance` before the first design decision and subsequent edits.
  Keep the published `judge_id` and `version_id` for all reviews of this work.
