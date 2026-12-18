# Living Lore 0.2.1

A SillyTavern UI extension for tracking changes to selected World Info fields in one chat. The master book stays unchanged. The panel shows the local profile, while the native World Info editor continues to show the original.

## Install

1. Extract the ZIP. Put the entire LivingLore folder in your SillyTavern installation under public/scripts/extensions/third-party/.
2. Check that the resulting path is public/scripts/extensions/third-party/LivingLore/manifest.json. Avoid nesting two LivingLore folders.
3. Restart SillyTavern and refresh the browser. Open Extensions → Living Lore. This manual install may make the extension available to other users on a shared server. Only install on a server you manage.
4. Open a saved chat with a linked World Info book. Choose Refresh entries. The list includes loaded character, chat, persona and global lore. Look for the character or lore entry you want to track.

There is no build step, dependency installation or extra API key. This ZIP is for folder installation. SillyTavern's URL installer requires a Git repository.

## Track a character

Check **Enable Living Lore for this chat**. Each character needs a World Info entry in a linked lorebook. Living Lore leaves the character card and master book unchanged.

1. **Choose who to track.** Search for a character and press **Track** beside their name. Selecting a name just opens its fields. New entries start with every field locked.
2. **Choose what can change.** Tap **Locked** beside a field to unlock it. For example, unlock Hana’s Occupation and leave Name and Home locked. When you see **Ready to scan**, only Occupation can change. Tap **Unlocked** to lock it again. **Edit value** lets you type a change yourself without an AI request.
3. **Scan for updates.** Choose **Scan last 40 messages** to include events from before you enabled Living Lore. Choose **Scan new messages** for later events. Scans cover all eligible entries, including those hidden by a search. Review the proposed changes and their evidence, then accept or reject them.

**Pause** stops future updates for that entry. Accepted changes and your field choices stay in place. Press **Track** again to resume. **Lock all fields** keeps an entry tracked but excludes it from scans until you unlock a field.

### More controls

- **Add a custom field** lets you select the exact words that may change on a plain prose line. Choose **Unlock selected text**. Headings, labeled lines, code and formatted text are protected.
- **Bulk tracking** applies to all search results, including rows outside the visible area. It preserves existing field locks.
- **Compare master and local profile** highlights changed values. **History and reset** contains undo, restore and reset. Under **Entry settings**, suspend the local profile to use the master temporarily.
- **Scan settings** defaults to the active connection, review mode and a scan every 20 assistant replies. Set the interval to 0 for manual scans only. Apply automatically skips review, including on manual scans.
- **Accept all** validates the batch together. If a change is stale, none of that batch is saved. Discard all clears outstanding suggestions. Changing an entry’s permissions or editing it manually clears its pending proposals after confirmation.

## How it works

Living Lore reads current World Info entries and replaces their content in the temporary lists passed through WORLDINFO_ENTRIES_LOADED. It does not write World Info files, alter activation settings, or add a second prompt. The extension stores chat-specific values, field permissions, the original text of tracked entries, proposals and up to 20 undo records per entry in chat metadata. Exported chat files may contain this information. Chat saves may grow with many large profiles.

The model can suggest changes only to approved values. The extension verifies source text, field permissions, old values, message references, and formatting constraints. It assembles the local version from the original text and accepted replacements. The model may misinterpret evidence. Inspect proposals before using automatic mode.

- Supported automatic detection covers plain single-line Label: Value fields and common Markdown variations under headings or XML-style wrapper lines. The parser intentionally skips many markup-heavy values. Newlines, macros, tags and several markup characters are blocked in replacements. It does not understand arbitrary schemas, JSON files or nested rich text. Custom selections cannot overlap detected values. Version 0.2 rechecks stored edits against these protections. If an older selection fails, the master is used and the local history is retained for recovery.
- Pausing entry updates retains the accepted content. Suspend local version temporarily uses the master. Undo last steps back through edits. **Restore before this revision** restores the entire local profile and its chat fingerprint, leaving permissions alone. Restores appear in the same 20-record history. To reverse an undo, restore the state before that undo. Reset entry removes that entry's local history, permissions and changes. Disabling Living Lore returns the entire chat to native lore without deleting its local values.
- Earlier message edits, swipes or deletions can invalidate a scan or profile. Affected profiles fall back to the master. Undo until the conflict clears, or reset and reselect the entry. Discard stale proposals and use **Scan last 40 messages**. Earlier events beyond that window require manual edits. A changed master also suspends substitution until reset. Missing and disabled sources are skipped.
- A renamed, copied or branched chat with a different ID starts fresh. Re-enabling in a renamed chat replaces its previous metadata. Save a backup before renaming. Avoid simultaneous edits from multiple tabs.
- Other extensions that alter or bypass World Info can interfere. Changes to a value can also change keyword recursion or token use. Use the prompt inspector to verify behavior in your configuration.

## Requests and limits

Scans send current tracked profiles (including locked portions for context), rules and conversation excerpts to the selected provider. They can incur API charges. No telemetry or separate cloud service is included. The extension uses generateRaw for the active connection or Connection Manager for a chosen profile. Choose a model that follows strict JSON instructions.

Every eligible tracked entry is considered, in batches of up to six. Each scan processes up to 60 new visible non-system messages or 32,000 characters, including the character cost of optional preceding context (default 2 messages, adjustable from 0 to 10). Context is trimmed first. Every proposal must cite at least one message in the new range. The panel shows the last successful scan time, message IDs, entries, requests and changes. **Scan last 40 messages** restarts from the most recent 40 messages and can skip an older backlog. Use **Scan new messages** repeatedly to work through a backlog. Each request has a 65,000-character input guard and requests up to 1,800 output tokens. Reduce the number or size of tracked entries if a batch exceeds those limits. One invalid response stops the scan and leaves previous values intact. Automatic scans pause while proposals await review. The interval counts assistant replies across the chat, including group participants.

## Verification and troubleshooting

Tested against a local SillyTavern 1.19.1 server in Chromium with mocked chat completion responses. Two books shared UID 0. The test checked per-chat edits, a fresh chat, reopening chats, batch approval, undo and restore, suspension, history divergence, reset, and a chat switch during a request. A dry-run chat completion prompt contained the updated occupation once and omitted the original. Both master files retained their SHA-256 hashes. Real provider responses, other ST releases and group chat behavior remain unverified.

For a manual regression check, follow Track a character with a disposable chat and a book containing a unique labeled value. Apply two edits, undo one, and restore the pre-undo state. Inspect a triggered prompt, switch to another chat sharing the book, then reopen the first chat. Verify the edited value appears only in the first chat and the World Info file is unchanged. ST handles chat persistence and may log a save failure without returning it to extensions. Check the reopened chat before relying on important changes.

If the drawer is missing, check the folder layout and reload. If entries are missing, check that the correct book is linked, refresh entries, and inspect the browser console for errors. The extension imports getSortedEntries from the ST World Info module, which can change between releases. If an updater returns invalid JSON, try a different connection profile or a smaller batch. A failed scan does not advance the cursor.

To run the included unit tests with Node.js 20 or later, open a terminal in LivingLore and run node --test tests/core.test.js. No npm install is needed.

To uninstall, disable the extension and remove its folder. Per-chat metadata remains in saved chats. Reset individual entries before removal if you want to clear their stored profiles.
