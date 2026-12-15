// The session monitor emits two opaque IDs. It never prints annotation content or credentials.
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

export async function listen(env, post = fetch, emit = console.log, pause = delay) {
  const { CRIT_WATCH_ORIGIN: origin, CRIT_WATCH_TOKEN: token,
          CRIT_WATCH_JUDGE: judge, CRIT_WATCH_PAGE: page } = env;
  const host = new URL(origin);
  const local = ["127.0.0.1", "localhost"].includes(host.hostname);
  const target = new URL(page);
  if (host.origin !== origin || !(host.protocol === "https:" || (local && host.protocol === "http:")) ||
      !token || !/^[a-f0-9]{32}$/.test(judge) || target.username || target.password ||
      !["http:", "https:"].includes(target.protocol) || target.search || target.hash) {
    throw new Error("Incomplete watch configuration.");
  }
  const endpoint = origin + "/v1/judges/" + judge + "/comments/watch";
  let cursor;
  let failures = 0;
  for (;;) {
    let result;
    try {
      const response = await post(endpoint, {
        method: "POST", redirect: "error", credentials: "omit", cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ page_url: target.href, cursor, wait_seconds: cursor === undefined ? 0 : 20 }),
        signal: AbortSignal.timeout(29000),
      });
      if (response.status >= 500) throw new Error("Service unavailable.");
      if (!response.ok) break;
      result = await response.json();
    } catch {
      if (++failures > 4) break;
      await pause(250 * 2 ** failures);
      continue;
    }
    failures = 0;
    if (!Number.isSafeInteger(result.cursor) || result.cursor < (cursor ?? 0)) break;
    if (result.annotation_id !== null) {
      if (!/^[a-f0-9]{32}$/.test(result.annotation_id) || result.cursor <= (cursor ?? 0)) break;
      emit(JSON.stringify({ judge_id: judge, annotation_id: result.annotation_id }));
    }
    cursor = result.cursor;
    // The server holds an empty poll open; never spin if it answers at once.
    if (result.annotation_id === null) await pause(1000);
  }
  throw new Error("Watch ended.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  listen(process.env).catch(() => {
    console.error("Crit watch stopped. Check the selected page, workspace and sign-in.");
    process.exitCode = 1;
  });
}
