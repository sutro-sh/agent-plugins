// Local Claude Desktop Code sessions. Place the review in the transcript.
// Leave the original MCP result available for annotations.
const TOOL = "mcp__plugin_crit_crit__"
const SERVER = "plugin:crit:crit"
const MAX_FRAMES = 12
// Desktop limits a mounted tree's Images to 2 MiB of decoded bytes.
const IMAGE_BUDGET = 2 * 1024 * 1024
const PLUGIN = SERVER.split(":")[1]
const UNREADABLE = "Judge output is not serialized JSON."
const reviewRow = frame => "crit-review-" + frame.id

// A placement is independent of tool expansion and the model's next reply.
// Older clients can share the same engine without drawing placed rows.
async function placeReview($, frame, desktop) {
  try {
    if (!await inDesktopSession($, desktop)) return
    const placed = await $.ui.place({ id: reviewRow(frame) })
    // The host reserves a transcript row with a requestId even when the
    // window is temporarily detached. Suppress the duplicate fallback.
    if (placed.isPlaced || (placed.requestId && !(await $.session.surfaces()).length)) {
      frame.placed = true
      frame.awaitingReply = false
    }
  } catch {
    // Keep the ordinary reply and status fallbacks available.
  }
}
// Switching conversations temporarily empties the roster while Claude keeps
// working. Remember a Desktop attachment in this session only. Do not opt
// a terminal or another attached surface into local PNG reads.
async function inDesktopSession($, desktop) {
  const surfaces = await $.session.surfaces()
  if (surfaces.includes("desktop")) {
    desktop.attached = true
    return true
  }
  return !surfaces.length && !!desktop.attached
}
const SHOW_REVIEW = "Before polling, send an ordinary visible chat reply starting “Crit is checking” " +
  "or “Crit is rechecking”. Name the draft and real pending rules if available. The review belongs " +
  "in the conversation even when every tool is folded. Respect withheld previews. Continue the review " +
  "without asking for approval."
const PLACED_REVIEW = "Crit’s live review is already visible in this conversation with the draft, the current " +
  "rule and early results. This replaces the usual progress messages. Poll quietly. Do not send “Crit is checking”, " +
  "repeat rule names, or summarize partial results. Speak again when the report is verified or something blocks it."
const ASK_FOR_CHOICE = "Verify the report against the current draft. For a review alone, present the findings " +
  "and stop without asking whether to fix them. Automatically apply and recheck authorized fixes. " +
  "Only if a verified change needs the user’s " +
  "decision, put the recommendation and a direct question in a separate chat reply. Use AskUserQuestion " +
  "if available with concrete options, including keeping the current design. Wait for the answer before " +
  "that edit. Do not interrupt authorized fixes, ask about provisional scores, or treat silence as consent."
const REPORT_FAILED = "Tell the user that Crit could not finish the report. Do not treat provisional " +
  "scores as findings, re-upload the same artifact automatically, or change it on that basis. " +
  "If you review it independently, clearly identify that review as separate."
const SHOW_CHANGES = "The two rendered PNGs are linked in this conversation. Now call show_crit_changes " +
  "with the linked review IDs and the exact measured labels of edits already made, before polling. " +
  "For each edit include a short summary of what actually changed, e.g. Increased the close button’s hit area. " +
  "This is a local comparison, independent of scoring. For something you added, use a measured section that " +
  "contains it on both renders. Do not invent edits or build another widget."
const SHOW_DRAFT = "For this Desktop review, unless previews are withheld, use SendUserFile with " +
  "display render on the exact project PNG in this conversation before the upload PUT. Reading " +
  "a file does not display it. Skip this if already rendered. Never upload again for a preview."

// A plugin reminder guides the next reply without rewriting the result or
// sending a user prompt. Never interpolate review text in instructions.
async function remind($, text, desktop) {
  try {
    if (await inDesktopSession($, desktop))
      await $.session.append({ message: { type: "user", content: [{ type: "text", text }] } })
  } catch {
    // Other hosts can still follow the review skill.
  }
}

function progressReply(text) {
  return typeof text === "string" &&
    /^\s*Crit(?: is|['’]s) (?:re)?(?:checking|reviewing)\b/i.test(text.slice(0, 80).replace(/[*_]/g, ""))
}

// Depending on the host, tool.run returns JSON, JSON text or MCP text blocks.
function toolResult(raw) {
  if (raw == null || raw.isError || raw.deny) return
  let value = raw.structuredContent ?? raw.result ?? raw.content ?? raw
  if (Array.isArray(value)) value = value.findLast(b => b?.type === "text")?.text
  if (typeof value === "string") {
    try { value = JSON.parse(value) } catch { return }
  }
  if (value && typeof value === "object") return value
}

function payload(raw) {
  const value = toolResult(raw)
  if (typeof value?.review_id === "string") return value
}

function labels(values) {
  return Array.isArray(values) ? values.filter(x => typeof x === "string" && x.trim()).slice(0, 2).map(t => t.slice(0, 140)) : []
}

function clean(value, limit = 280) {
  if (typeof value !== "string") return ""
  const text = value.replace(/\s+/g, " ").trim()
  return text.length > limit ? text.slice(0, limit - 1).trimEnd() + "…" : text
}

// Single edits arrive on the submission or app metadata, batches on the
// finished report. Preserve the index in the original (unfiltered) list.
function changeRows(edits) {
  if (!Array.isArray(edits)) return []
  return edits.flatMap((change,i) => {
    const before = clean(change?.before), after = clean(change?.after)
    if (!before || !after || typeof change.rejected !== "boolean") return []
    const title = clean(change.criterion)
    const undo = change.kind === "undo" || change.rejected
    // Keep short copy changes literal. A measured section can be a paragraph,
    // or have the same text before and after a layout change.
    const summary = clean(change.summary, 72)
    const literal = before + " → " + after
    const label = change.rejected ? "Kept “" + before + "”" :
      before === after ? summary || title || before :
      literal.length > 58 && summary ? summary : literal
    return [{title, label, edit:true, kind:change.kind, location:change.rejected ? change.before : change.after,
      prior:change.before, detail:label === summary && before !== after ? literal : title, action:undo ? "Restore" : change.kind === "preview" ? "Skip" : "Reject",
      target:"change " + (i + 1)}]
  })
}

function singleEdit(change) {
  if (!["auto","preview","undo","redo"].includes(change?.kind)) return
  const {kind, criterion, before, after} = change
  return [{kind, criterion, before, after, rejected:false}]
}

// Results can land while someone is reading the list. Keep their row, tab and
// search. An untouched list starts at the first row.
function setRows(frame, rows) {
  const old = frame.touched ? frame.decisions?.[frame.index] : undefined
  frame.decisions = rows
  frame.index = Math.max(0, old ? rows.findIndex(row => row === old ||
    row.edit === old.edit && row.target === old.target && row.title === old.title) : 0)
}

function setEdits(frame, changes) {
  if (!/^[a-f0-9]{32}$/.test(frame.previous) || frame.id === frame.previous || !Array.isArray(changes)) return
  const edits = changeRows(changes)
  // A one-time report can carry an empty server list after Claude has
  // already supplied the local edits. Keep those explicit comparisons.
  if (!edits.length) return
  frame.edits = edits
  setRows(frame, [...frame.edits, ...(frame.decisions ?? []).filter(row => !row.edit)])
  if (frame.touched) return
  frame.tab = "All changes"
  frame.query = undefined
  frame.hideFocus = frame.more = false
}

// Drafting a request changes nothing. An edit counts as undone only once a
// later linked render records that exact inverse. Each new review links to the
// latest one, so follow the chain back to the card that listed the edit.
function settleUndo(frames, frame) {
  for (const change of frame.edits ?? []) {
    if (frame.settled?.includes(change) || (change.kind !== "undo" && change.kind !== "redo")) continue
    const undo = change.kind === "undo"
    const seen = new Set([frame])
    let older = frames.find(f => f.id === frame.previous)
    while (older && !seen.has(older)) {
      seen.add(older)
      const matches = (older.edits ?? []).filter(edit => edit.kind !== "undo" && edit.action === "Reject" &&
        !!edit.undone !== undo && edit.title === change.title &&
        edit.location === (undo ? change.prior : change.location) && edit.prior === (undo ? change.location : change.prior))
      if (matches.length > 1) break
      if (matches.length) {
        matches[0].undone = undo
        // A linked render confirms this request. Keep drafts for other rows.
        if (older.decisions?.[older.index] === matches[0]) older.note = ""
        ;(frame.settled ??= []).push(change)
        break
      }
      const parent = older.previous
      older = frames.find(f => f.id === parent)
    }
  }
}

// Only the two latest reviews keep their images in memory. Say so on the rest.
function dropImages(frame) {
  if (frame.image) frame.previewReason = "This preview was cleared to save memory. The latest review has the current design."
  frame.image = frame.before = frame.comment = undefined
}

// One-time reviews have no server-side pair. Claude can describe only edits
// between two already displayed, explicitly linked captures in this session.
const localChanges = {
  name:"show_crit_changes", title:"Show changes in Crit", isDeferred:false,
  description:"As soon as a one-time recheck starts, show edits already made between the two linked PNGs in this chat. " +
    "Use the measured before and after region labels. This updates only the local review card.",
  inputSchema:{type:"object",additionalProperties:false,required:["review_id","previous_review_id","changes"],
    properties:{
      review_id:{type:"string"}, previous_review_id:{type:"string"},
      changes:{type:"array",minItems:1,maxItems:128,items:{type:"object",additionalProperties:false,
        required:["criterion","before","after"],properties:{
          criterion:{type:"string"},before:{type:"string"},after:{type:"string"},
          summary:{type:"string",description:"Short, specific description of the edit, e.g. Aligned the avatar with the email field. Keep before and after as exact region labels."},
          kind:{type:"string",enum:["auto","preview","undo","redo"]},
        }}},
    }},
}

// Desktop may join after session.start. Register when it actually attaches,
// as well as on reload with an already attached Desktop.
async function registerChanges($, registration) {
  if (registration.tool) return
  try {
    registration.tool = await $.tool.register(localChanges)
  } catch {
    // Existing server-linked changes also work in clients without local tools.
  }
}

function decisions(data, scores, edits) {
  const rows = [...edits]
  const findings = data.output?.findings
  for (const [i, f] of Array.isArray(findings) ? findings.entries() : []) {
    if (scores.has(f?.criterion) && scores.get(f.criterion) !== "fail") continue
    if (Array.isArray(data.changes) && data.changes.some(c => c?.rejected && c.before === f?.location)) continue
    const detail = clean(typeof f === "string" ? f : f?.observation || f?.observed_evidence, 1200)
    if (!detail) continue
    rows.push({ title: clean(f?.criterion || f?.location), detail, location: f?.location, blocker:f?.blocking === true,
      fix: clean(f?.fix || f?.smallest_fix || f?.smallest_useful_correction, 1200),
      action: "Fix", target: "finding " + (i + 1) })
  }
  // Some checks only have a score. Keep them reachable without inventing
  // a finding index or offering to fix a check that lacks evidence.
  const covered = new Set(rows.filter(r => !r.edit).map(r => r.title || r.detail))
  for (const status of ["fail", "unverified"]) {
    for (const [title, score] of scores) {
      if (score !== status || covered.has(clean(title))) continue
      rows.push({title: clean(title), detail: status === "fail" ? "Needs attention" : "Unverified"})
    }
  }
  return rows
}

const isRecord = value => !!value && typeof value === "object" && !Array.isArray(value)

function update(frame, data, polled) {
  if (!data || data.review_id !== frame.id || frame.status !== "running") return
  if (data.status === "complete" && !isRecord(data.output) && !isRecord(data.criterion_results)) {
    // A completed submission receipt can arrive before the detailed report.
    // The report itself has nothing left to wait for, so never keep scanning.
    if (!polled) return
    data = {review_id:frame.id, status:"failed", error:UNREADABLE}
  }
  if (data.status === "complete") {
    const scores = new Map(Object.entries(isRecord(data.criterion_results) ? data.criterion_results : {}))
    // A binary failure also covers missing evidence. Match the inline card.
    const details = data.output?.checks ?? data.output?.check_results
    for (const check of Array.isArray(details) ? details : []) {
      if (typeof check?.criterion !== "string" || !["Pass", "Fail", "Unverified", "N/A"].includes(check.status)) continue
      if (check.status === "Pass" && scores.get(check.criterion) === "fail") continue
      scores.set(check.criterion, check.status.toLowerCase())
    }
    frame.passes = [...scores].filter(([, v]) => v === "pass").map(([k]) => clean(k))
    frame.results = [...scores].map(([name, status]) => ({ name:clean(name), status }))
    frame.flags = []
    frame.checks = []
    if (!frame.previous || frame.previous === data.previous_review_id) {
      frame.previous ??= data.previous_review_id
      setEdits(frame, data.changes ?? singleEdit(data.change))
    }
    setRows(frame, decisions(data, scores, frame.edits ?? []))
    frame.status = "complete"
  } else if (data.status === "failed") {
    frame.status = "failed"
    frame.checks = frame.passes = frame.flags = []
    // A malformed report invalidates scores, not a pair of PNGs already
    // displayed in this chat. Never keep a remote capture on failure.
    if (!frame.localPair) {
      frame.image = frame.before = frame.comment = frame.edits = undefined
    }
    setRows(frame, frame.edits ?? [])
    frame.invalidReport = data.error === UNREADABLE
  } else {
    const progress = data.progress
    if (!isRecord(progress) || progress.scored < frame.scored) return
    frame.scored = Number.isInteger(progress.scored) ? progress.scored : 0
    frame.total = progress.total
    frame.finishing = progress.total > 0 && frame.scored === progress.total
    if (Array.isArray(progress.checks)) frame.checks = labels(progress.checks)
    frame.passes = labels(progress.provisional_passes)
    frame.flags = labels(progress.provisional_flags)
    // Older servers return the initial scope even after those rules scored.
    const done = [...frame.passes, ...frame.flags, ...labels(progress.recent)]
    frame.checks = frame.checks.filter(t => !done.includes(t))
  }
}

// Only exact labels on the current capture can anchor a highlight. A
// duplicate, including an invalid duplicate, makes that location ambiguous.
function measuredRegions(regions) {
  const targets = new Map()
  for (const [index,region] of (Array.isArray(regions) ? regions.slice(0, 128) : []).entries()) {
    const { label, x, y, width, height } = region ?? {}
    if (!clean(label) || label.length > 160) continue
    const duplicate = targets.has(label)
    targets.set(label, null)
    if (duplicate) continue
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
        width <= 0 || height <= 0 || x + width > 1.000001 || y + height > 1.000001) continue
    targets.set(label, { label: clean(label), index, x, y, width, height })
  }
  return targets
}

function imageBytes(body) {
  return body.length / 4 * 3 - (body.endsWith("==") ? 2 : body.endsWith("=") ? 1 : 0)
}

function png(body) {
  if (typeof body === "string" && body.startsWith("iVBORw0KGgo") &&
      body.length % 4 === 0 && imageBytes(body) <= IMAGE_BUDGET) return body
}

function setImage(frame, image, width, height, regions, codeLabels) {
  if (!image) return
  frame.image = image
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return
  frame.aspect = height / width
  frame.regions = measuredRegions(regions)
  frame.codeLinked = Array.isArray(codeLabels)
  const targets = frame.codeLinked ? [...new Set(codeLabels.slice(0, 6))].map(name => frame.regions.get(name))
    : [...frame.regions.values()]
  frame.targets = targets.filter(Boolean).slice(0, 6)
}

// One-time receipts contain no snapshot. Join the current turn's rendered
// attachments to Crit's upload slots by the actual successful PUT. The shell
// command is only a match key, never a source of paths to read or execute.
function uploadMatch(command, slots, drafts) {
  if (!slots.size || !drafts.size || typeof command !== "string" || !/^\s*curl\s/.test(command)) return
  // Claude sometimes appends a literal success message to a silent PUT.
  // Accept only a final, non-expanding echo. Other chains stay ambiguous.
  const line = command.replace(/\\\r?\n/g, " ")
    .replace(/[ \t]+&&[ \t]+echo[ \t]+(["']?)[a-zA-Z0-9_.:! -]{1,80}\1[ \t]*$/, "")
  if (/[\r\n;|`]|&&|\$\(/.test(line) || line.split("https://").length !== 2 ||
      line.split("--data-binary").length !== 2 || !/\s-X\s*PUT\s/.test(line)) return
  const id = line.match(/https:\/\/[^\s'"?]+\/uploads\/([a-f0-9]{32})(?=[?'"\s]|$)/)?.[1]
  if (!slots.has(id)) return
  const arg = line.match(/\s--data-binary\s+("@[^"]+"|'@[^']+'|@"[^"]+"|@'[^']+'|@(?:\\ |[^\s'"\\])+)(?=\s|$)/)?.[1]
  if (!arg) return
  for (const [path, draft] of drafts) {
    if (['"@' + path + '"', "'@" + path + "'", '@"' + path + '"', "@'" + path + "'", "@" + path,
         "@" + path.replaceAll(" ", "\\ ")].includes(arg))
      return { id, draft }
  }
}

// Only trust the host's validated PNG attachment that the user already saw.
// Bound the read, reject aliases and abandon it if the file changed meanwhile.
async function displayedPng($, attachment, files) {
  const { path, size, image_width: width, image_height: height } = attachment
  const cwd = await $.session.cwd()
  // SendUserFile can take session-relative names. Desktop returns the absolute
  // attachment path. Only use the latter for file operations and PUT matching.
  if (!files.includes(path)) {
    if (!cwd || cwd === "/" || !path.startsWith(cwd + "/") || /\/\.{1,2}\//.test(path)) return
    const relative = path.slice(cwd.length + 1)
    if (!files.includes(relative) && !files.includes("./" + relative)) return
  }
  if (size > IMAGE_BUDGET) return {path, reason:"The PNG exceeds the 2 MiB inline preview limit."}
  if (width > 4096 || height > 4096) return {path, reason:"The PNG exceeds the 4096 px inline preview limit."}
  if (!cwd || cwd === "/" || !path.startsWith(cwd + "/") || /\/\.{1,2}\//.test(path))
    return {path, reason:"The PNG is outside this session’s folder."}
  const file = await $.fs.stat(path, {resolve:true})
  if (file.kind !== "file" || file.isLink || file.realPath !== path)
    return {path, reason:"The inline preview needs a regular file in this folder."}
  if (file.size !== size || !file.version) return {path, reason:"Crit couldn’t verify the displayed PNG."}
  return {path, size, width, height, version:file.version}
}

async function localCapture($, frame, draft, input) {
  try {
    const {path, version, size, width, height} = draft
    const unchanged = async () => {
      const file = await $.fs.stat(path, {resolve:true})
      return file.realPath === path && !file.isLink && file.kind === "file" &&
        file.size === size && file.version === version
    }
    if (!await unchanged()) return
    const image = png((await $.fs.read(path, {as:"bytes", length:size})).base64)
    if (!image || imageBytes(image) !== size || !await unchanged()) return
    const excerpts = input.source_excerpts
    const linked = Array.isArray(excerpts) && excerpts.length ? excerpts.map(x => x?.region) : undefined
    setImage(frame, image, width, height, input.regions, linked)
  } catch {
    // The draft remains in the conversation if local file access is unavailable.
  }
}

// Only an opted-in Desktop review gets an app-only read of its existing,
// chat-scoped capture. Never request a remote image for a one-off.
function capture($, frames, frame, handle) {
  frame.timer = $.clock.after(1, async () => {
    const live = () => frames.includes(frame) && frame.status !== "failed"
    try {
      const surfaces = await $.session.surfaces()
      if (!surfaces.includes("desktop") || !live()) return
      const response = await $.mcp.call(SERVER, "read_crit_preview", {
        review_id: frame.id, include_image: true, ...(handle ? { conversation_handle: handle } : {}),
      }, { asApp: true })
      const meta = response._meta
      const snapshot = payload(response)
      if (!live() || snapshot?.review_id !== frame.id || meta?.preview_review_id !== frame.id) return
      const fromUrl = url => {
        const prefix = "data:image/png;base64,"
        if (typeof url === "string" && url.startsWith(prefix)) return png(url.slice(prefix.length))
      }
      const [width, height] = Array.isArray(snapshot.viewport) ? snapshot.viewport : []
      setImage(frame, fromUrl(meta.screenshot), width, height, meta.regions,
        meta.has_source ? (Array.isArray(meta.source_regions) ? meta.source_regions : []) : undefined)
      if (frame.image && meta.before?.review_id === frame.previous && frame.previous) {
        const before = fromUrl(meta.before.screenshot)
        if (before) {
          frame.before = before
          frame.beforeRegions = measuredRegions(meta.before.regions)
        }
      }
      if (!frame.edits?.length && frame.previous && (meta.before_id ?? meta.before?.review_id) === frame.previous)
        setEdits(frame, meta.changes ?? singleEdit(meta.change))
      if (!frames.slice(-2).includes(frame)) dropImages(frame)
      $.ui.invalidate("ui.render")
    } catch {
      // The host can omit app-only tools or metadata. Keep the checks live.
    }
  })
}

// The embedded widget uses an HTML header. Desktop draws the same mark and
// pulse with its own SVG element, without loading external assets or scripts.
const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
  '<linearGradient id="tile" x2="0" y2="1"><stop stop-color="#b2a0ff"/><stop offset=".64" stop-color="#805df7"/><stop offset="1" stop-color="#6744e1"/></linearGradient>' +
  '<linearGradient id="ink" x2="0" y2="1"><stop stop-color="white"/><stop offset=".68" stop-color="#eae4ff"/><stop offset="1" stop-color="#cbbcff"/></linearGradient>' +
  '<rect x=".5" y=".5" width="31" height="31" rx="8" fill="url(#tile)" stroke="#a58aff" stroke-width=".6"/>' +
  '<path transform="translate(5 4.7) scale(.7) rotate(-18 14.5 16)" fill-rule="evenodd" fill="url(#ink)" stroke="#fff" stroke-width=".4" ' +
  'd="M14 2.5h1a13 13 0 0 1 13 13V27a2.5 2.5 0 0 1-2.5 2.5H14a13 13 0 0 1-13-13v-1a13 13 0 0 1 13-13ZM14.5 11.75a4.25 4.25 0 1 0 0 8.5a4.25 4.25 0 1 0 0-8.5"/></svg>'

const activity = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">' +
  '<style>circle{fill:#9373f3;transform-box:fill-box;transform-origin:center}@media(prefers-reduced-motion:no-preference){circle{animation:pulse 1.4s ease-in-out infinite}}' +
  '@keyframes pulse{0%,70%,100%{transform:scale(.74);opacity:.75}32%{transform:scale(1.18);opacity:1}}</style>' +
  [3,9,15].map((x,i) => [3,9,15].map((y,j) =>
    '<circle cx="'+x+'" cy="'+y+'" r="2" style="animation-delay:'+((i+j)*200-1400)+'ms"/>').join("")).join("") + '</svg>'

// The server names pending rules without saying where they apply. While scanning,
// the frame around the whole image is the scope of the rule above it, and dashed
// outlines only tour the measured sections, if there are any. A solid outline with a fill is
// evidence for the selected row. Never draw one before a result names a region.
// Motion is only an activity cue. Only received scores move the meter.
function focusOverlay(targets, aspect, width, height, scanning, caption, regions, editLabel, comment) {
  // Match the PNG's centered contain fit, including letterboxed portraits.
  const w = Math.min(width, height / aspect)
  const h = w * aspect
  const count = targets.length
  const duration = 3 * count
  const cycle = count > 1 ?
    '@keyframes focus{0%,' + (94 / count) + '%{opacity:1}' + (100 / count) + '%,100%{opacity:0}}' +
    '@media(prefers-reduced-motion:no-preference){g[style]{animation:focus ' + duration + 's linear infinite}}' : ''
  const scan = '@keyframes scan{0%{transform:translateY(0);opacity:0}12%,78%{opacity:1}' +
    '92%,100%{transform:translateY(' + (h + 60) + 'px);opacity:0}}' +
    '@media(prefers-reduced-motion:no-preference){path{animation:scan 3s ease-in-out infinite}}'
  const sections = targets.map((r, i) => {
    // Text measurements can end at the last glyph. Give the stroke and
    // rounded corners room outside it without changing the stored region.
    const small = h * r.height < 32
    const padX = small ? 6 : 0, padY = small ? 2 : 0
    const left = Math.max(0, w * r.x - padX), top = Math.max(0, h * r.y - padY)
    const x = (width - w) / 2 + left, y = (height - h) / 2 + top
    const rw = Math.min(w, w * (r.x + r.width) + padX) - left
    const rh = Math.min(h, h * (r.y + r.height) + padY) - top
    const outline = '<rect x="' + x + '" y="' + y + '" width="' + rw + '" height="' + rh + '" rx="7"'
    if (scanning) return '<g opacity="' + (i ? 0 : 1) + '" style="animation-delay:' + (3 * i - duration) + 's">' +
      outline + ' fill="none" stroke="white" stroke-opacity=".7" stroke-width="3.5"/>' +
      outline + ' fill="none" stroke="#8a68f0" stroke-width="1.5" stroke-dasharray="5 4"/></g>'
    return '<g>' + outline + ' fill="#a78aff" fill-opacity=".14" stroke="white" stroke-width="4"/>' +
      outline + ' fill="none" stroke="#8a68f0" stroke-width="2.5"/></g>'
  })
  if (scanning) {
    const left = (width - w) / 2, top = (height - h) / 2
    sections.push('<linearGradient id="sweep" x2="0" y2="1"><stop stop-color="#a78aff" stop-opacity="0"/>' +
      '<stop offset="1" stop-color="#a78aff" stop-opacity=".18"/></linearGradient>' +
      '<clipPath id="frame"><rect x="' + left + '" y="' + top + '" width="' + w + '" height="' + h + '" rx="12"/></clipPath>' +
      '<g clip-path="url(#frame)"><path opacity="0" d="M' + left + ' ' + (top - 60) + 'h' + w + 'v60h-' + w + 'z" fill="url(#sweep)"/></g>' +
      '<rect x="' + (left + 1) + '" y="' + (top + 1) + '" width="' + (w - 2) + '" height="' + (h - 2) +
      '" rx="12" fill="none" stroke="#a78aff" stroke-width="2"/>')
  }
  // On narrow images the row already carries the label. A second label
  // would cover most of a portrait or mobile design.
  if (caption && !scanning && w >= 420) {
    const anchor = targets[0]
    const top = (height - h) / 2
    const y = top + h * anchor.y
    const bottom = y + h * anchor.height
    const available = Math.min(360, w - 16)
    const fits = (available - 24) / 7
    const measure = c => /[MW@%]|[^\u0020-\u00ff]/.test(c) ? 1.9 : 1
    if (editLabel && editLabel !== caption) {
      // If the combined caption is too wide, keep the edit intact.
      const fitsPill = label => Array.from(label).reduce((n,c) => n + measure(c), 0) <= fits - 2
      const combined = caption + " · " + editLabel
      if (fitsPill(combined)) caption = combined
      else if (fitsPill(editLabel)) caption = editLabel
    }
    let units = 0, title = ""
    for (const c of caption) {
      const advance = measure(c)
      if (units + advance > fits - 2) {title += "…"; units += 2; break}
      units += advance
      title += c
    }
    const size = Math.min(available, Math.ceil(units * 7) + 24)
    const left = (width - w) / 2 + 8
    const center = (width - w) / 2 + w * (anchor.x + anchor.width / 2)
    const x = Math.max(left, Math.min(center - size / 2, width - left - size))
    // Avoid masking neighbouring copy, including other selected regions.
    // On a dense screen the outline and selected row are enough.
    const measured = [...regions.values()].filter(Boolean)
    const edges = [top + 8, top + h - 40]
    if (anchor.y + anchor.height / 2 > 0.5) edges.reverse()
    const offset = [bottom + 8, ...edges, y - 40].find(dy =>
      dy >= top + 4 && dy + 36 <= top + h && measured.every(r => {
        const rx = (width - w) / 2 + w * r.x, ry = top + h * r.y
        return rx >= x + size + 4 || rx + w * r.width <= x - 4 ||
          ry >= dy + 36 || ry + h * r.height <= dy - 4
      }))
    if (offset !== undefined) sections.push(
      '<g transform="translate(' + x + ' ' + offset + ')">' +
      '<rect width="' + size + '" height="32" rx="16" fill="#c8b8ff"/>' +
      svgText(title, size/2, 21, "#22134f", 13, 550) + '</g>')
  }
  if (comment) sections.push(pinMark(comment, regions, w, h, width, height))
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '">' +
    '<style>' + (scanning ? cycle + scan : '') + '</style>' + sections.join("") + '</svg>'
}

// Keep the hit targets and their accessible names native. Only the visible
// chrome uses SVG, since Desktop has no radius or segmented control primitive.
function svgText(value, x, y, color, size, weight) {
  const escaped = value.replace(/[\u0000-\u001f]/g,"").replaceAll("&","&amp;")
    .replaceAll("<","&lt;").replaceAll(">","&gt;")
  return '<text text-anchor="middle" x="'+x+'" y="'+y+'" fill="'+color+'" ' +
    'font-family="system-ui, sans-serif" font-size="'+size+'" font-weight="'+weight+'">'+escaped+'</text>'
}

// Desktop paints hover and press over the entire native Button, including
// transparent SVG padding. The surrounding 3 px belong only to the track.
const segmentWidth = 68, segmentHeight = 30, segmentRadius = 12, trackInset = 3
const trackWidth = 2 * (segmentWidth + trackInset), trackHeight = segmentHeight + 2 * trackInset
const track = '<rect width="'+trackWidth+'" height="'+trackHeight+'" rx="'+(segmentRadius + trackInset)+'" fill="#303035"/>'
function segment(label, active) {
  return (active ? '<rect width="'+segmentWidth+'" height="'+segmentHeight+'" rx="'+segmentRadius+'" fill="#504e59"/>' : '') +
    svgText(label,segmentWidth / 2,20,active ? "#fff" : "#c7c5cd",13,active ? 600 : 500)
}

function progressBar(frame) {
  // A traveling light conveys activity until a real score arrives.
  const scored = Number.isInteger(frame.scored) && Number.isInteger(frame.total) &&
    frame.scored > 0 && frame.total >= frame.scored
  const fill = scored ? '<rect width="' + (100 * frame.scored / frame.total) + '%" height="4" rx="2" fill="#a78aff"/>' :
    '<style>@keyframes glide{from{transform:translateX(-34%)}to{transform:translateX(100%)}}' +
    '@media(prefers-reduced-motion:no-preference){path{opacity:1;animation:glide 1.8s ease-in-out infinite}}</style>' +
    '<path opacity="0" d="M2 2H326" stroke="#ab93ff" stroke-width="4" stroke-linecap="round"/>'
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 4" preserveAspectRatio="none" width="100%" height="4">' +
    '<rect width="100%" height="4" rx="2" fill="#a78aff" opacity=".24"/>' + fill + '</svg>'
}

function reviewTitle(frame) {
  if (frame.status === "failed") return frame.before ? "Recheck failed" : "Review failed"
  if (frame.status === "complete" && frame.edits?.length) {
    if (frame.edits.some(edit => edit.action === "Skip")) return "Proposed revision"
    if (frame.edits.every(edit => edit.kind === "undo"))
      return frame.edits.length === 1 ? "Change undone" : frame.edits.length + " changes undone"
    const kept = frame.edits.filter(edit => edit.action === "Reject" && !edit.undone).length
    if (kept === frame.edits.length) return kept === 1 ? "1 change applied" : kept + " changes applied"
    return kept + " of " + frame.edits.length + " applied"
  }
  if (frame.status === "complete") return "Review complete"
  if (frame.idle) return "Review not finished"
  if (frame.finishing) return "Finishing the report"
  return frame.previous ? "Rechecking changes" : "Crit is scanning"
}

// Findings can identify several siblings. Show the whole set only when
// every name resolves to an unambiguous measurement on this very image.
function selectedRegions(regions, location) {
  if (!regions || typeof location !== "string") return []
  if (regions.has(location)) return regions.get(location) ? [regions.get(location)] : []
  const group = location.match(/^Canvas-wide \((.+)\)$/)?.[1] ?? location
  // Labels are visible text, so they can hold commas and “and” themselves. Read
  // the longest known label at each step and stop at anything unrecognized.
  const labels = [...regions.keys()].sort((a, b) => b.length - a.length)
  const targets = []
  for (let rest = group; rest;) {
    const name = labels.find(label => rest === label ||
      [", ", " and "].some(join => rest.startsWith(label + join)))
    const region = name && regions.get(name)
    if (!region || targets.length === 6) return []
    if (!targets.includes(region)) targets.push(region)
    const tail = rest.slice(name.length)
    rest = tail.replace(/^(?:, and |, | and )/, "")
    if (tail && !rest) return []
  }
  return targets
}

const pinKey = frame => frame.id + (frame.original ? "-pin-before" : "-pin-after")
const percent = n => Number((100 * n).toFixed(2)) + "%"

function commentAt(frame, area, point) {
  if (frame.comment?.sending) return
  frame.comment = {area, point, text:frame.comment?.text ?? "", original:!!frame.original}
  frame.note = ""
}

// Prefer the innermost named element. Equally specific overlapping elements
// are ambiguous, so leave a point rather than guessing which one was meant.
function hitRegion(regions, x, y) {
  let area, size = Infinity
  for (const r of regions?.values() ?? []) {
    if (!r || x < r.x || y < r.y || x > r.x+r.width || y > r.y+r.height) continue
    const next = r.width * r.height
    if (next === size) area = undefined
    if (next < size) { size = next; area = r }
  }
  return area
}

function pinMark({area, point}, regions, w, h, width, height) {
  const left = (width-w)/2, top = (height-h)/2
  const bubble = (x,y) => '<g transform="translate('+x+' '+y+')">' +
    '<circle r="12" fill="#7042db" stroke="white" stroke-width="2"/>' +
    '<path d="M-5 5l1-3a5.5 5.5 0 1 1 3 3z" fill="none" stroke="white" stroke-width="1.5" stroke-linejoin="round"/></g>'
  if (area) {
    // Park the marker just outside the outline. Never cover the clicked
    // word, its neighbours or the next control in a tight group.
    const x = left + area.x*w, y = top + area.y*h
    const right = x + w*area.width, bottom = y + h*area.height
    const others = [...regions.values()].filter(r => r && r !== area)
    const candidates = [[right+16,(y+bottom)/2],[x-16,(y+bottom)/2],
      [(x+right)/2,y-16],[(x+right)/2,bottom+16]]
    for (const [cx,cy] of candidates) {
      if (cx < 14 || cy < 14 || cx > width-14 || cy > height-14) continue
      if (others.every(r => cx+14 <= left+w*r.x || cx-14 >= left+w*(r.x+r.width) ||
          cy+14 <= top+h*r.y || cy-14 >= top+h*(r.y+r.height))) return bubble(cx,cy)
    }
    return ""
  }
  const x = left + point.x*w, y = top + point.y*h
  // A free pin keeps its exact tip even at the image edges.
  return '<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="#7248e9" stroke="white" stroke-width="2"/>' +
    bubble(Math.max(14, Math.min(width-14,x)), y < 34 ? y+18 : y-18)
}

function draw($, e, frame, budget) {
  const { Box, Text, Image, Button, Select, Svg, Input, Client } = $.ui.resolve(e)
  const lines = []
  const below = []
  const redraw = () => $.ui.invalidate("ui.render")
  const text = (value, props = {}) => Text({ ...props, children: [value] })
  const row = children => Box({ flexDirection: "row", flexWrap: "wrap", gap: 1, children })
  const button = (key, label, onPress) => Button({ key: frame.id + "-" + key, label, onPress })
  const running = frame.status === "running"
  const edits = frame.edits ?? []
  const issues = frame.decisions?.filter(entry => !entry.edit) ?? []
  const blockers = issues.filter(entry => entry.blocker)
  const tabs = [["Blockers",blockers],["All issues",issues],["All changes",edits]].filter(([,items])=>items.length)
  const [tab,group] = tabs.find(([name])=>name === frame.tab) ??
    (edits.length ? ["All changes",edits] : ["All issues",issues])
  const matching = query => {
    const needle = query?.trim().toLowerCase()
    return needle ? group.filter(entry => [entry.title, entry.label, entry.detail, entry.fix, entry.prior, entry.location]
      .some(field => typeof field === "string" && field.toLowerCase().includes(needle))) : group
  }
  const entries = matching(frame.query)
  const item = entries.length ? frame.decisions?.[frame.index] : undefined
  const total = entries.length
  const indexInTab = Math.max(0, entries.indexOf(item))
  const image = frame.original && frame.before || frame.image
  const aspect = frame.original && frame.before && frame.beforeAspect || frame.aspect
  const regions = frame.original ? frame.beforeRegions : frame.regions
  const location = frame.original ? item?.prior : item?.location
  const focus = selectedRegions(regions, location)
  const comment = frame.comment
  const choose = index => {
    if (item !== frame.decisions[frame.index] || !entries[index] || frame.decisions.indexOf(entries[index]) < 0) return
    frame.index = frame.decisions.indexOf(entries[index])
    frame.touched = true
    frame.hideFocus = false
    frame.more = false
    if (!comment && !entries[index].edit) frame.original = false
    frame.note = ""
    redraw()
  }
  const control = (key, label, glyph, onPress) => Button({
    key:frame.id + "-" + key, label, onPress, plain:true, children:[glyph],
  })
  const art = (alt, width, height, content) => Svg({alt,width,height,source:
    '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'">'+content+'</svg>'})
  const icon = (alt, path, stroke="#c2c4ce") => art(alt,32,36,
    '<path transform="translate(8 10)" d="'+path+'" stroke="'+stroke+
    '" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>')
  const space = () => Box({flexGrow:1,children:[]})
  const identity = [Svg({source:mark, width:28, height:28, alt:"Crit"}), text(reviewTitle(frame), {weight:"semibold"})]
  if (running && !frame.idle) identity.push(Svg({source:activity, width:18, height:18, alt:"Review running"}))
  const header = [Box({flexDirection:"row",alignItems:"center",gap:"sm",children:identity})]
  if (frame.before) {
    const sides = ["Before","After"].map((label,i) => {
      const active = i === (frame.original ? 0 : 1)
      const side = art(label + (active ? " selected" : ""),segmentWidth,segmentHeight,segment(label,active))
      if (active) return side
      return control(label,label,side,()=>{
        if (frame.comment !== comment || comment?.sending) return
        frame.original = i === 0
        if (comment) {
          comment.original = frame.original
          const next = frame.original ? frame.beforeRegions : frame.regions
          const sameEdit = item?.edit && comment.area && focus.includes(comment.area)
          const name = sameEdit ? (frame.original ? item.prior : item.location) : comment.area?.label
          const area = next?.get(name) || undefined
          comment.retarget = !!(comment.point || comment.area || comment.retarget) && !area
          comment.point = undefined
          comment.error = undefined
          comment.area = area
        }
        redraw()
      })
    })
    header.push(space(), Box({position:"relative",flexShrink:0,children:[
      art("Compare versions",trackWidth,trackHeight,track),
      Box({position:"absolute",top:0,left:0,right:0,bottom:0,flexDirection:"row",
        alignItems:"center",justifyContent:"center",gap:0,children:sides}),
    ]}))
  }
  lines.push(Box({flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:"sm",minHeight:2,children:header}))
  const editor = []
  if (comment && image) {
    const targets = [...(regions?.values() ?? [])].filter(Boolean).slice(0,62)
    if (comment.area && !targets.includes(comment.area)) targets[61] = comment.area
    const options = [{label:"Whole design",value:"0"},...targets.map((area,i)=>({label:area.label,value:String(i+1)}))]
    if (comment.point || comment.retarget) options.unshift({label:comment.retarget ? "Select a new target" : "Pinned point",value:"pin"})
    const target = options.length === 1 ? text("Comment on the whole design",{dimColor:true}) :
      Select({key:frame.id+"-area",label:"Comment on",
      value:comment.point || comment.retarget ? "pin" : String(targets.indexOf(comment.area)+1), options,
      onSelect:value=>{
        if (frame.comment !== comment || value === "pin") return
        commentAt(frame,targets[Number(value)-1])
        redraw()
      }})
    const cancel = control("comment","Cancel comment",Box({children:[text("Cancel",{dimColor:true})]}),()=>{
      if (frame.comment === comment && !comment.sending) { frame.comment = undefined; redraw() }
    })
    editor.push(Box({flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:1,children:[target,space(),cancel]}))
    const send = async value => {
      if (frame.comment !== comment || comment.sending || !value.trim()) return
      if (comment.retarget) {
        comment.text = value
        comment.error = "Click the preview to place the note on this version."
        redraw()
        return
      }
      const review = comment.original ? frame.previous : frame.id
      const area = comment.area ? " at measured region " + (comment.area.index+1) :
        comment.point ? " at " + percent(comment.point.x) + " from the left, " + percent(comment.point.y) + " from the top" : ""
      const message = "My comment on Crit review " + review + area + " (chat only). " +
        "Do not save it to a workspace without asking me.\n" + value.trim()
      comment.text = value
      comment.sending = true
      try {
        const response = await $.prompt.submit({text:message,wait:false})
        if (typeof response?.text !== "string") throw Error("Comment not sent")
        frame.comment = undefined
      } catch {
        comment.error = "Couldn't send the comment. Your draft is still here."
      } finally {
        comment.sending = false
        redraw()
      }
    }
    editor.push(Input({key:frame.id+"-comment-text", placeholder:"Add a comment", rows:2,
      value:comment.text, submitLabel:"Send to chat", onInput:value=>{comment.text=value}, onSubmit:send}))
    if (comment.error) editor.push(text(comment.error))
  }
  if (frame.status === "failed") {
    if (frame.before) lines.push(text(frame.invalidReport ?
      "Crit couldn’t read the report. You can still compare both versions." :
      "You can still compare both versions. The changes are unverified."))
    else if (frame.invalidReport) lines.push(text("Crit couldn’t read the final report. No results were confirmed."))
  }
  if (running) {
    // One line in every state, and early results under the image, so the
    // draft stays where it is while results arrive.
    lines.push(text(frame.idle ? "Crit may still be working. Ask Claude to get the results." :
      frame.finishing ? "Every rule is scored" : frame.checks[0] || "Checking the whole design", {wrap:"truncate-end",maxLines:1}))
    if (!frame.idle) lines.push(Svg({height:4, alt:"Review progress", source:progressBar(frame)}))
    for (const [label, names] of [["Passing so far", frame.passes], ["Needs verification", frame.flags]]) {
      if (names.length) below.push(Box({ flexDirection:"row", alignItems:"flex-start", gap:1, children:[
        Box({width:14, flexShrink:0, children:[text(label, {size:"footnote",dimColor:true})]}),
        Box({flexGrow:1, flexShrink:1, minWidth:0, children:[text(names.join(" · "), {size:"footnote"})]}),
      ]}))
    }
  }
  if (!running || edits.length) {
    // A transcript scrolls as a whole in Desktop. Put the page range in
    // the tab strip so the selected row is never printed again above the image.
    const visible = 5
    const start = Math.floor(indexInTab / visible) * visible
    // In search, allow a direct keyboard jump by name. Otherwise, use
    // five-row pages. Never exceed the host limit of 64 choices per picker.
    const searching = frame.query !== undefined
    const pickers = []
    if (total > visible) {
      const unit = searching ? 1 : visible
      let span = unit, first = 0, end = total
      while (Math.ceil(total / span) > 64) span *= 50
      for (; span >= unit; span /= 50) {
        const selected = Math.floor(indexInTab / span) * span
        const options = []
        for (let i = first; i < end; i += span) {
          const last = Math.min(end, i + span)
          const range = last === i+1 ? String(last) : (i+1) + "–" + last
          const entry = entries[i]
          const label = span === 1 ? (entry.label || entry.title || entry.detail).slice(0,100)
            : range + (span === visible ? " of " + total : "")
          options.push({label,value:String(i)})
        }
        if (options.length > 1) pickers.push(Select({
          key:frame.id + (searching ? span === 1 ? "-all" : "-range-"+span : "-page-"+span),
          ...(searching ? {label:span === 1 && total > 64 ? "Item" : "All items ("+total+")"} : {}),
          value:String(selected),options,onSelect:value=>choose(Number(value)),
        }))
        first = selected
        end = Math.min(total, first + span)
      }
    }
    if (tabs.length) {
      const links = tabs.map(([label,items])=>{
        const title = label + " (" + items.length + ")"
        const active = label === tab
        const link = Box({flexDirection:"column",alignItems:"stretch",height:1.8,justifyContent:"space-between",children:[
          Box({height:1.7,alignItems:"center",children:[
            text(title,{weight:"medium",dimColor:!active})]}),
          Box({height:0.1,...(active ? {backgroundColor:"#ecebf1"} : {}),children:[]}),
        ]})
        return active ? link : control(title,title,link,()=>{
          frame.tab = label
          frame.touched = true
          frame.query = undefined
          frame.index = frame.decisions.indexOf(items[0])
          if (!comment) frame.original = false
          frame.more = frame.hideFocus = false
          frame.note = ""
          redraw()
        })
      })
      const label = searching ? "Close search" : "Search " + tab.toLowerCase()
      links.push(space())
      if (!searching) links.push(...pickers)
      links.push(control("search",label,icon(label,searching ? "M3 3l10 10M3 13L13 3" :
        "M11.5 11.5l3 3M12.5 7A5.5 5.5 0 1 1 1.5 7a5.5 5.5 0 0 1 11 0"),()=>{
          frame.query = searching ? undefined : ""
          redraw()
        }))
      lines.push(Box({flexDirection:"row",flexWrap:"wrap",gap:2,alignItems:"center",children:links}))
      if (searching) {
        const filter = query => {
          frame.query = query
          frame.touched = true
          // Narrowing a search keeps the selected row while it still matches.
          const found = matching(query)
          if (found.length && !found.includes(frame.decisions[frame.index]))
            frame.index = frame.decisions.indexOf(found[0])
          frame.more = frame.hideFocus = false
          frame.note = ""
          redraw()
        }
        lines.push(Input({key:frame.id+"-query",placeholder:"Search "+tab.toLowerCase(),value:frame.query,
          rows:1,onInput:filter,onSubmit:filter,submitLabel:"Find"}))
        if (!total) lines.push(text("No matches",{dimColor:true}))
      }
    }
    const list = entries.slice(start, start + visible).map((entry, offset) => {
      const index = start + offset
      const selected = entry === item
      const title = entry.label || entry.title || entry.detail
      const name = text(title, {weight:selected ? "medium" : "regular", ...(selected ? {color:"#f6f7fb"} : {}),
        wrap:"truncate-end", maxLines:1})
      const applied = entry.edit && entry.action === "Reject" && !entry.undone
      const symbol = applied ? '<path d="M2 8l4 4 8-9" fill="none" stroke="#94e2ca" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' :
        '<circle cx="8" cy="8" r="4.5" fill="'+(selected ? "#ab92ff" : "none")+'" stroke="'+(selected ? "#ab92ff" : "#adaeb8")+'"/>'
      const summary = Box({flexDirection:"row",height:40/21,alignItems:"center",gap:1,children:[
        art(applied ? "Applied" : selected ? "Selected" : "Item",16,16,symbol),
        Box({flexShrink:1,minWidth:0,children:[name]}),
        ...(entry.undone ? [text("Undone", {size:"footnote",dimColor:true})] : []),
      ]})
      const select = control("row-"+index,title,summary,()=>choose(index))
      const tools = []
      if (!comment && selected && image && focus.length) {
        const label = frame.hideFocus ? "Show annotation" : "Hide annotation"
        tools.push(control("focus-"+index,label+" for "+title,
          icon(label,"M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4M7 8h2"),()=>{
            frame.hideFocus = !frame.hideFocus
            redraw()
          }))
      }
      if (!comment && selected && entry.action === "Fix") tools.push(control("more","Finding actions",
        icon("Finding actions","M2 8h.5m5.3 0h.5m5.2 0h.5"),()=>{frame.more=!frame.more;redraw()}))
      if (!comment && entry.action && entry.action !== "Fix" && !entry.undone) tools.push(control(entry.target,entry.action+" "+title,
        icon(entry.action,entry.action !== "Restore" ? "M3 3l10 10M3 13L13 3" :
          "M2 3v5h5M2 8a6 6 0 1 1 2 4"),()=>draft(entry)))
      // Keep the middle flexible and the buttons in flow. An absolute SVG
      // over a Desktop row captures the title and obscures the click targets.
      const fill = "#2e2847"
      const edge = x => art("Selection",9,40,'<rect x="'+x+'" width="18" height="40" rx="9" fill="'+fill+'"/>')
      const content = Box({flexDirection:"row",alignItems:"center",flexGrow:1,flexShrink:1,minWidth:0,
        ...(selected ? {backgroundColor:fill} : {}),gap:"sm",children:[
          Box({flexDirection:"column",flexGrow:1,flexShrink:1,minWidth:0,children:[select]}),
          ...tools.map(action=>Box({flexShrink:0,children:[action]})),
        ]})
      return Box({flexDirection:"row",alignItems:"center",gap:0,...(selected ? {} : {paddingX:1}),
        children:selected ? [edge(0),content,edge(-9)] : [content]})
    })
    if (item) {
      lines.push(Box({flexDirection:"column",alignItems:"stretch",gap:0,children:list}))
      if (frame.query !== undefined) lines.push(...pickers)
      const detail = []
      if (item.title !== item.detail && (!item.fix || item.detail.length <= 140 || frame.more))
        detail.push(text(item.detail))
      if (item.fix) detail.push(text(item.fix, {dimColor:detail.length > 0}))
      if (!comment && frame.more && item.action === "Fix") lines.push(button(item.target, "Fix this", () => draft(item)))
      if (!comment && frame.more && item.action === "Fix" && !frame.automatic && !frame.previous)
        lines.push(button("preview-fixes","Preview fixes",()=>draft({action:"Preview",target:"verified fixes"})))
      if (frame.note) lines.push(text(frame.note))
      if (detail.length) below.push(Box({flexDirection:"column", gap:"xs", children:detail}))
    }
    if (frame.results?.length) {
      const count = frame.results.length
      const caption = value => text(value, {size:"footnote",dimColor:true})
      const counts = [["pass","passed"],["fail","failed"],["unverified","unverified"],["n/a","N/A"]]
        .map(([status,label])=>[frame.results.filter(r=>r.status===status).length,label])
        .filter(([n])=>n).map(([n,label])=>n+" "+label).join(" · ")
      const summary = !edits.length && frame.passes.length && count <= 3 ? [caption("Passed"),caption(frame.passes.join(" · "))] :
        [caption(counts+" ·")]
      const label = frame.showChecks ? "Hide checks" : "View checks"
      below.push(row([...summary,control("checks",label,Box({children:[text(label,{size:"footnote",color:"#c8b8ff"})]}),
        ()=>{frame.showChecks = !frame.showChecks; redraw()})]))
      if (frame.showChecks) {
        const size = Math.max(8, Math.ceil(count / 64))
        const start = frame.checkStart ?? 0
        if (count > size) below.push(Select({key:frame.id+"-check-page",label:"Checks",value:String(start),
          options:Array.from({length:Math.ceil(count / size)},(_,i)=>({
            label:(i*size+1)+"–"+Math.min((i+1)*size,count),value:String(i*size),
          })),onSelect:value=>{frame.checkStart=Number(value);redraw()}}))
        const statuses = new Map([["pass","Passed"],["fail","Failed"],["unverified","Unverified"],["n/a","N/A"]])
        for (const check of frame.results.slice(start,start+size))
          below.push(row([text(check.name,{size:"footnote"}),caption(statuses.get(check.status) ?? "Unverified")]))
      }
    }
  }
  async function draft(entry) {
    if (!entry.target || !entry.action) return
    // The × works on any row. Select it so the outline and the note match.
    if (entry.edit) {
      const index = frame.decisions?.indexOf(entry) ?? -1
      if (index < 0 || entry.undone) return
      frame.index = index
      frame.hideFocus = false
    }
    const selected = frame.decisions[frame.index]
    frame.touched = true
    const request = entry.action === "Preview" ?
      "Create a separate corrected copy for Crit review " + frame.id + ". Preserve my original. " +
      "Fix the verified issues, render the result, and show a linked Before and After with the changes in chat." :
      entry.action === "Skip" ?
      "Skip only proposed " + entry.target + " from Crit review " + frame.id +
      ". Verify the proposal first. Keep the other changes in the preview and show the updated copy. " +
      "Leave my original untouched. Do not save this as feedback." :
      entry.action + " only " + entry.target +
      " from Crit review " + frame.id + ". Verify the target and current revision first. " +
      "Keep other edits, show the result and recheck it. Do not save this as feedback."
    let filled = false
    try { filled = (await $.prompt.fill({ text: request, mode: "insert" })).isFilled } catch {}
    if (frame.decisions[frame.index] !== selected || selected?.undone) return
    frame.more = false
    frame.note = filled ? "Request drafted in chat. Nothing changes until you send it." : request
    redraw()
  }
  if (!image && frame.previewReason && frame.status !== "failed")
    lines.push(text(frame.previewReason, {size:"footnote",dimColor:true}))
  if (image && imageBytes(image) <= budget.left) {
    budget.left -= imageBytes(image)
    // Desktop fits the PNG inside its character grid. Cap the height as well
    // as the width so the review and its actions fit above the composer.
    const width = Math.max(1, Math.min(76, (e.viewport?.columns || 80) - 4))
    const maxRows = total > 5 ? 19 : 22
    const tallest = Math.max(frame.aspect, frame.before && frame.beforeAspect || 0)
    const rows = Math.max(1, Math.min(maxRows, Math.round(width * tallest * 0.46)))
    const stage = [Image({ source: { png: image }, columns: width, rows,
      alt: frame.original ? "Previous design" : "Design under review" })]
    const selection = comment ? (comment.area ? [comment.area] : []) : frame.hideFocus ? [] : focus
    const scanning = running && !frame.finishing && !frame.idle && !frame.original && !comment && !frame.touched
    const px = Math.round(width * 9.44), py = Math.round(rows * 21)
    if (scanning || selection.length || comment?.point) {
      const targets = scanning ? frame.targets : selection
      const source = focusOverlay(targets ?? [], aspect, px, py, scanning,
        comment ? undefined : item?.title, regions, item?.edit ? item.label : undefined, comment)
      const prefix = !scanning ? "Selected area: " : frame.codeLinked ? "Scanning the whole design, touring code for " :
        "Scanning the whole design, touring "
      const alt = comment?.point ? "Pinned point" : targets?.length ? prefix + targets.map(t => t.label).join(", ") : "Scanning the whole design"
      stage.push(Box({position:"absolute", top:0, left:0, right:0, bottom:0, overflow:"hidden",
        children:[Svg({source, width:px, height:py, alt})]}))
    }
    // The top layer is transparent. The PNG and SVG below stay native.
    if (Client && !comment?.sending) stage.push(Box({position:"absolute",left:0,top:0,right:0,bottom:0,
      children:[Client({key:pinKey(frame),module:"./annotate.js",width, height:rows, props:{width:px,height:py,aspect}})]}))
    lines.push(Box({position:"relative",alignSelf:"center",children:stage}))
    if (comment) lines.push(...editor)
    else {
      const hint = Box({flexDirection:"row",alignItems:"center",gap:"sm",children:[
        text(Client ? "Click the preview to comment" : "Comment on the preview",{dimColor:true,size:"footnote"}),
      ]})
      lines.push(control("comment","Comment",hint,()=>{
        if (frame.comment || !frame.image) return
        commentAt(frame,frame.hideFocus ? undefined : focus[0])
        redraw()
      }))
    }
  }
  return Box({ flexDirection: "column", paddingX: 1, paddingY: "sm", gap: "xs", children: comment ? lines : [...lines,...below] })
}

// Desktop gives review_screenshot its own app row: the server's name, a control to
// show or hide that connector's widgets, and a second copy of the review. With
// the review already placed, fold that row behind one labeled button. Opening it
// draws Claude's own row unchanged, with its source, controls, input and result.
function reviewDetails($, e, frame, native) {
  const { Box, Text, Button, Svg } = $.ui.resolve(e)
  const open = !!frame.details
  const chevron = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path d="' +
    (open ? "M4 6l4 4 4-4" : "M6 4l4 4-4 4") + '" fill="none" stroke="#8f8f96" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  const toggle = Button({key:frame.id + "-details", label:(open ? "Hide" : "Show") + " Crit review details", plain:true,
    onPress:() => {
      frame.details = !open
      $.ui.invalidate("ui.render")
    },
    children:[Box({flexDirection:"row",alignItems:"center",gap:1,children:[
      Text({dimColor:true,children:["Crit review details"]}),
      Box({flexGrow:1,children:[]}),
      Svg({source:chevron,width:16,height:16,alt:open ? "Expanded" : "Collapsed"}),
    ]})]})
  return Box({flexDirection:"column",alignItems:"stretch",children:open ? [toggle,native] : [toggle]})
}

export function register(on) {
  const frames = []
  const desktop = {}
  const pending = new Map()
  const drafts = new Map()
  const slots = new Map()
  let turn = 0
  function forgetDrafts() {
    turn++
    drafts.clear()
    slots.clear()
  }
  function remember(map, key, value) {
    map.delete(key)
    if (map.size === MAX_FRAMES) map.delete(map.keys().next().value)
    map.set(key, value)
  }
  let generation = 0
  on("tool.run", {tool:["SendUserFile", "mcp__plugin_crit_crit__create_screenshot_upload", "Bash"]}, async ($, e, next) => {
    if (e.agentId || (e.tool === "Bash" && (!slots.size || !drafts.size))) return next(e)
    const current = turn
    const result = await next(e)
    try {
      if (turn !== current || result?.isError || result?.deny || !result?.result) return result
      if (e.tool === "Bash") {
        if (result.result.interrupted !== false || result.result.backgroundTaskId) return result
        const match = uploadMatch(e.command, slots, drafts)
        if (match) slots.set(match.id, match.draft)
      } else if (e.tool === "SendUserFile") {
        const sent = result.result
        if (sent.display !== "render" || !Array.isArray(sent.attachments) || !Array.isArray(e.files) ||
            !await inDesktopSession($, desktop)) return result
        for (const a of sent.attachments.slice(0, MAX_FRAMES)) {
          if (a?.pathValidated !== true || a.isImage !== true || a.media_type !== "image/png" ||
              !Number.isSafeInteger(a.size) || a.size < 24 || typeof a.path !== "string") continue
          const draft = await displayedPng($, a, e.files)
          if (draft && turn === current) remember(drafts, draft.path, draft)
        }
      } else {
        const id = toolResult(result)?.upload_id
        if (typeof id === "string" && /^[a-f0-9]{32}$/.test(id)) {
          const first = !slots.size
          remember(slots, id, null)
          if (first && e.mime_type === "png" && !drafts.size) await remind($, SHOW_DRAFT, desktop)
        }
      }
    } catch {
      // Optional preview metadata must never interrupt or retry a tool.
    }
    return result
  })
  on("ui.message", {surface:"desktop"}, ($, e, next) => {
    const frame = frames.find(f => pinKey(f) === e.element)
    if (!frame || !frame.image || frame.comment?.sending) return next(e)
    const {x,y} = e.data ?? {}
    if (![x,y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) return {}
    const regions = frame.original ? frame.beforeRegions : frame.regions
    const area = hitRegion(regions,x,y)
    commentAt(frame, area, area ? undefined : {x,y})
    $.ui.invalidate("ui.render")
    return {}
  })
  on("ui.render", { component: "Placed", surface: "desktop" }, ($, e, next) => {
    if (e.props.plugin !== PLUGIN) return next(e)
    const frame = frames.find(f => reviewRow(f) === e.props.id)
    if (!frame) return next(e)
    return draw($, e, frame, { left: IMAGE_BUDGET })
  })

  on("session.start", async ($, e, next) => {
    if (await inDesktopSession($, desktop)) await registerChanges($, desktop)
    return next(e)
  })
  on("session.attach", {surface:"desktop"}, async ($, e, next) => {
    desktop.attached = true
    await registerChanges($, desktop)
    for (const frame of frames.slice(-2)) {
      if (!frame.placed && !frame.reply) await placeReview($, frame, desktop)
    }
    return next(e)
  })

  // Fallback for clients without placement. Bind only new
  // main-thread review replies, by message ID, then redraw. Never scan history
  // or attach to an earlier reply just because the wording is identical.
  on("session.append", { door: "response" }, async ($, e, next) => {
    if (!frames.length || e.agentId || e.origin.kind !== "model" || e.message.type !== "assistant") return next(e)
    const recipients = frames.filter(f => f.awaitingReply)
    if (!recipients.length) return next(e)
    const saved = await next(e)
    if (saved.message?.content.some(b => b.type === "text" && progressReply(b.text))) {
      for (const frame of recipients) {
        frame.reply = e.uuid
        frame.awaitingReply = false
      }
      $.ui.invalidate("ui.render")
    }
    return saved
  })
  on("turn.complete", ($, e, next) => {
    if (!e.agentId) {
      forgetDrafts()
      for (const frame of frames) {
        frame.awaitingReply = false
        // Nobody is polling once the turn ends. Stop the scan rather than
        // suggest that results are still arriving.
        if (frame.status === "running") frame.idle = true
      }
      $.ui.invalidate("ui.render")
    }
    return next(e)
  })

  // A long get_review can scroll the original tool off screen. Keep the
  // native animated status visible beside the composer only during that call.
  on("ui.render", { component: "Spinner", surface: "desktop" }, ($, e, next) => {
    if (e.props.mode !== "tool-use" || pending.size !== 1) return next(e)
    const frame = pending.values().next().value
    if (frame.status !== "running") return next(e)
    const scope = frame.checks[0]
    const message = reviewTitle(frame) + (scope && !frame.finishing ? " · " + scope : "")
    return next({ ...e, props: { ...e.props, message } })
  })

  on("tool.run", { tool: [
    "mcp__plugin_crit_crit__review_screenshot",
    "mcp__plugin_crit_crit__get_review",
    "mcp__plugin_crit_crit__crit_mode",
  ] }, async ($, e, next) => {
    if (e.agentId) return next(e)
    const session = generation
    const waiting = e.tool === TOOL + "get_review" && frames.find(f => f.id === e.review_id && f.status === "running")
    if (waiting) {
      waiting.idle = false
      pending.set(e.tool_use_id, waiting)
      $.ui.invalidate("ui.render")
    }
    let result
    try { result = await next(e) }
    finally {
      if (pending.delete(e.tool_use_id)) $.ui.invalidate("ui.render")
    }
    if (session !== generation) return result
    if (e.tool === TOOL + "crit_mode") {
      if (e.action === "off") {
        generation++
        forgetDrafts()
        for (const frame of frames) frame.timer?.cancel()
        pending.clear()
        frames.length = 0
        $.ui.invalidate("ui.render")
      }
      return result
    }
    const data = payload(result)
    if (!data || !["running", "complete", "failed"].includes(data.status)) return result
    if (!/^[0-9a-f]{32}$/.test(data.review_id)) return result
    if (e.tool === TOOL + "get_review" && data.review_id !== e.review_id) return result
    let frame = frames.find(f => f.id === data.review_id)
    const submitted = !frame && e.tool === TOOL + "review_screenshot"
    if (!frame) {
      if (frames.length === MAX_FRAMES) frames.shift().timer?.cancel()
      const [width, height] = Array.isArray(data.viewport) ? data.viewport : []
      frame = { id: data.review_id, anchor: e.tool_use_id, status: "running",
        previous: e.previous_review_id, index: 0, awaitingReply: submitted && data.status === "running",
        automatic:submitted && !!e.fix_mode,
        aspect: width > 0 && height > 0 ? Math.min(1, height / width) : 0.6,
        scored: 0, checks: [], flags: [], passes: [] }
      frames.push(frame)
      // Keep images for the two most recent submissions only.
      const old = frames.at(-3)
      if (old) dropImages(old)
      const draft = submitted && slots.get(e.upload_id)
      if (draft === null && data.snapshot !== true)
        frame.previewReason = drafts.size ? "Crit couldn’t match this upload to the PNG shown in chat." :
          "No inline preview. Crit needs the PNG displayed in this chat before upload."
      if (submitted) slots.delete(e.upload_id)
      if (draft && (data.status !== "failed" || frame.previous)) {
        if (!draft.reason) await localCapture($, frame, draft, e)
        if (!frame.image) frame.previewReason = draft.reason || "Crit couldn’t verify the displayed PNG."
        if (session !== generation || !frames.includes(frame)) return result
        if (!frames.slice(-2).includes(frame) || frame.status === "failed") frame.image = undefined
      }
      if (submitted && frame.previous && frame.previous !== frame.id) {
        const previous = frames.find(f => f.id === frame.previous && f.status === "complete")
        if (previous?.image && frame.image && previous.image !== frame.image) {
          // An edit can change the height of a cropped artifact. Each side keeps
          // its own shape and measurements.
          frame.before = previous.image
          frame.beforeAspect = previous.aspect
          frame.beforeRegions = previous.regions
          frame.localPair = data.snapshot !== true || data.preview_only === true
        }
        setEdits(frame, singleEdit(e.change))
      }
      if (submitted && data.snapshot === true && !data.preview_only && (!frame.image || frame.previous))
        capture($, frames, frame, e.conversation_handle)
    }
    const wasRunning = frame.status === "running"
    update(frame, data, e.tool === TOOL + "get_review")
    settleUndo(frames, frame)
    if (submitted) await placeReview($, frame, desktop)
    if (session !== generation) return result
    $.ui.invalidate("ui.render")
    if (submitted && frame.status === "running")
      await remind($, frame.placed ? PLACED_REVIEW : SHOW_REVIEW, desktop)
    if (submitted && frame.localPair && !frame.edits?.length && await inDesktopSession($, desktop)) {
      await registerChanges($, desktop)
      if (desktop.tool) await remind($, SHOW_CHANGES, desktop)
    }
    if (wasRunning && frame.status === "failed") await remind($, REPORT_FAILED, desktop)
    if (wasRunning && frame.status === "complete" &&
        frame.decisions.some(item => item.action === "Fix"))
      await remind($, ASK_FOR_CHOICE, desktop)
    return result
  }).catch(($, e, next) => next(e))

  on("tool.run", {tool:"mcp__crit__show_crit_changes"}, ($, e) => {
    const frame = frames.find(f => f.id === e.review_id)
    if (e.agentId || !frame || frame.previous !== e.previous_review_id)
      return {deny:"Use two linked reviews from this conversation."}
    if (!frame.localPair || !frame.image || !frame.before)
      return {deny:"Both local PNG previews must be available. Summarize the edits in chat without uploading again."}
    if (frame.edits?.length) return {deny:"The comparison already has a change list."}
    if (!Array.isArray(e.changes) || !e.changes.length || e.changes.length > 128)
      return {deny:"Provide between 1 and 128 rendered edits."}
    const changes = []
    const seen = new Set()
    for (const [i, c] of e.changes.entries()) {
      const key = JSON.stringify([c?.criterion,c?.before,c?.after])
      const row = "Each edit must match distinct measured evidence on both images. Edit " + (i + 1)
      if (!clean(c?.criterion) || !["auto","preview","undo","redo"].includes(c.kind ?? "auto"))
        return {deny:row + " needs a criterion and a valid kind."}
      if (seen.has(key)) return {deny:row + " repeats an earlier one."}
      // Name the side, never the label. For an addition or removal, a section
      // measured on both renders is still honest evidence.
      for (const [side, map] of [["before",frame.beforeRegions],["after",frame.regions]])
        if (!map?.get(c[side])) return {deny:row + " has no unique region with that exact label on the " + side +
          " render. Use a label you passed in regions, or a section measured on both renders that contains the change."}
      seen.add(key)
      changes.push({criterion:clean(c.criterion),before:c.before,after:c.after,summary:clean(c.summary,72),
        kind:c.kind ?? "auto",rejected:false})
    }
    setEdits(frame, changes)
    settleUndo(frames, frame)
    $.ui.invalidate("ui.render")
    return {result:"Updated the local comparison. Nothing was uploaded or saved."}
  })

  on("ui.render", { component: "AssistantMessage", surface: "desktop" }, async ($, e, next) => {
    if (!frames.length || e.props.isSummary || !progressReply(e.props.text)) return next(e)
    // Desktop can suffix the transcript UUID with a segment and text index.
    const reviews = frames.filter(f => !f.placed && f.reply &&
      (e.requestId === f.reply || e.requestId.startsWith(f.reply + "-")))
    if (!reviews.length) return next(e)
    const native = await next(e)
    const { Box } = $.ui.resolve(e)
    const budget = { left: IMAGE_BUDGET }
    return Box({ flexDirection: "column", gap: "sm", children: [
      native, ...reviews.map(frame => draw($, e, frame, budget)),
    ] })
  })

  // Fallback until Claude writes the reply. Never duplicate the card.
  on("ui.render", { component: ["ToolUse", "ToolGroup"], surface: "desktop" }, async ($, e, next) => {
    if (!frames.length || (e.component === "ToolGroup" && e.props.isExpanded)) return next(e)
    const calls = e.component === "ToolGroup" ? e.props.calls : [e.props]
    const here = []
    const budget = { left: IMAGE_BUDGET }
    for (const call of calls) {
      if (call.tool !== TOOL + "review_screenshot" && call.tool !== TOOL + "get_review") continue
      if (!call.tool_use_id || call.isErrored || call.isInterrupted) continue
      const frame = frames.find(f => f.anchor === call.tool_use_id)
      if (frame && !frame.placed && !frame.reply) here.push(draw($, e, frame, budget))
    }
    const native = await next(e)
    if (!here.length) {
      // Some hosts fold even one call into a group. Only replace an idle,
      // calls-only group if it holds precisely this placed submission.
      if (e.props.isExpanded || native.type !== "engine") return native
      if (e.component === "ToolGroup" &&
          (e.props.isActive || !e.props.isCallsOnly || calls.length !== 1)) return native
      const call = calls[0]
      if (call.tool !== TOOL + "review_screenshot" || !call.tool_use_id || call.isRunning ||
          call.isErrored || call.isInterrupted) return native
      const frame = frames.find(f => f.anchor === call.tool_use_id && f.placed && f.status !== "failed")
      return frame ? reviewDetails($, e, frame, native) : native
    }
    const { Box } = $.ui.resolve(e)
    return Box({ flexDirection: "column", children: [native, ...here] })
  })
}
