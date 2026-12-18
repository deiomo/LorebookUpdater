# Living Lore 0.2.0

A SillyTavern UI extension for tracking changes to selected World Info fields in one chat. The master book stays unchanged. The panel shows the local profile, while the native World Info editor continues to show the original.

## Install

1. Extract the ZIP. Put the entire LivingLore folder in your SillyTavern installation under public/scripts/extensions/third-party/.
2. Check that the resulting path is public/scripts/extensions/third-party/LivingLore/manifest.json. Avoid nesting two LivingLore folders.
3. Restart SillyTavern and refresh the browser. Open Extensions → Living Lore. This manual install may make the extension available to other users on a shared server. Only install on a server you manage.
4. Open a saved chat with a linked World Info book. Choose Refresh entries. The list includes loaded character, chat, persona and global lore. Check for the World Info connected message.

There is no build step, dependency installation or extra API key. This ZIP is for folder installation. SillyTavern's URL installer requires a Git repository.

## First use

1. Enable for this chat. The initial scan position starts at the end of the conversation.
2. Search by book, entry name, or UID. Filter by Tracked, Modified, Locked, Pending review, or Conflict. **Track listed** and **Pause listed** affect the entire filtered list after confirmation, including rows outside the visible area. Existing field permissions stay unchanged. New entries always start locked. To configure one entry, select it and check Allow updates to this entry and then allow the individual fields you want, or choose Allow all fields. All other fields start locked. Repeat for each character or lore entry.
3. For a sentence without a label, expand Master text and custom fields. Highlight the exact words that can change, then choose Allow selection. Use plain text within one line. Avoid selecting any part of a label, formatting marker, heading, link, macro, or code. Select only the value. Custom fields require an unformatted prose line. The extension rejects selections on labeled lines, in code fences, and in other protected structures.
4. Try Edit on an allowed field to test local substitution without an AI request. Open **Compare master and local profile**. Changed values are highlighted. The panes stack in a narrow drawer. Trigger the entry in a normal RP reply and inspect the outgoing prompt. The changed value should appear once where the original value would have appeared. World Info activation and token budget still apply. Check a separate chat to verify the original value.
5. Use Rescan recent to analyze up to 40 existing messages, or continue roleplaying and use Scan new. Review each suggested change and its cited messages. Accept or reject individually, or use **Accept all** to validate and apply the batch together. If one change is stale, none of that batch is saved. Discard all clears outstanding suggestions. Changes to an entry's permissions or manual edits clear its outstanding proposals after confirmation.
6. Open Scan settings to choose an updater connection and interval. The defaults are the active connection, review mode and an interval of 20 assistant replies. Set the interval to 0 for manual scans only. Apply automatically commits validated changes without a review step, including on manual scans. Start in review mode.

## How it works

Living Lore reads current World Info entries and replaces their content in the temporary lists passed through WORLDINFO_ENTRIES_LOADED. It does not write World Info files, alter activation settings, or add a second prompt. The extension stores chat-specific values, field permissions, the original text of tracked entries, proposals and up to 20 undo records per entry in chat metadata. Exported chat files may contain this information. Chat saves may grow with many large profiles.

The model can suggest changes only to approved values. The extension verifies source text, field permissions, old values, message references, and formatting constraints. It assembles the local version from the original text and accepted replacements. The model may misinterpret evidence. Inspect proposals before using automatic mode.

- Supported automatic detection covers plain single-line Label: Value fields and common Markdown variations under headings or XML-style wrapper lines. The parser intentionally skips many markup-heavy values. Newlines, macros, tags and several markup characters are blocked in replacements. It does not understand arbitrary schemas, JSON files or nested rich text. Custom selections cannot overlap detected values. Version 0.2 rechecks stored edits against these protections. If an older selection fails, the master is used and the local history is retained for recovery.
- Pausing entry updates retains the accepted content. Suspend local version temporarily uses the master. Undo last steps back through edits. **Restore before this revision** restores the entire local profile and its chat fingerprint, leaving permissions alone. Restores appear in the same 20-record history. To reverse an undo, restore the state before that undo. Reset entry removes that entry's local history, permissions and changes. Disabling Living Lore returns the entire chat to native lore without deleting its local values.
- Earlier message edits, swipes or deletions can invalidate a scan or profile. Affected profiles fall back to the master. Undo until the conflict clears, or reset and reselect the entry. Discard stale proposals and use Rescan recent. Earlier events beyond that window require manual edits. A changed master also suspends substitution until reset. Missing and disabled sources are skipped.
- A renamed, copied or branched chat with a different ID starts fresh. Re-enabling in a renamed chat replaces its previous metadata. Save a backup before renaming. Avoid simultaneous edits from multiple tabs.
- Other extensions that alter or bypass World Info can interfere. Changes to a value can also change keyword recursion or token use. Use the prompt inspector to verify behavior in your configuration.

## Requests and limits

Scans send current tracked profiles (including locked portions for context), rules and conversation excerpts to the selected provider. They can incur API charges. No telemetry or separate cloud service is included. The extension uses generateRaw for the active connection or Connection Manager for a chosen profile. Choose a model that follows strict JSON instructions.

Every eligible tracked entry is considered, in batches of up to six. Each scan processes up to 60 new visible non-system messages or 32,000 characters, including the character cost of optional preceding context (default 2 messages, adjustable from 0 to 10). Context is trimmed first. Every proposal must cite at least one message in the new range. The panel shows the last successful scan time, message IDs, entries, requests and changes. Rescan recent restarts from the most recent 40 messages and can skip an older backlog. Use Scan new repeatedly to work through a backlog. Each request has a 65,000-character input guard and requests up to 1,800 output tokens. Reduce the number or size of tracked entries if a batch exceeds those limits. One invalid response stops the scan and leaves previous values intact. Automatic scans pause while proposals await review. The interval counts assistant replies across the chat, including group participants.

## Verification and troubleshooting

Tested against a local SillyTavern 1.19.1 server in Chromium with mocked chat completion responses. Two books shared UID 0. The test checked per-chat edits, a fresh chat, reopening chats, batch approval, undo and restore, suspension, history divergence, reset, and a chat switch during a request. A dry-run chat completion prompt contained the updated occupation once and omitted the original. Both master files retained their SHA-256 hashes. Real provider responses, other ST releases and group chat behavior remain unverified.

For a manual regression check, follow First use with a disposable chat and a book containing a unique labeled value. Apply two edits, undo one, and restore the pre-undo state. Inspect a triggered prompt, switch to another chat sharing the book, then reopen the first chat. Verify the edited value appears only in the first chat and the World Info file is unchanged. ST handles chat persistence and may log a save failure without returning it to extensions. Check the reopened chat before relying on important changes.

If the drawer is missing, check the folder layout and reload. If entries are missing, check that the correct book is linked, refresh entries, and inspect the browser console for errors. The extension imports getSortedEntries from the ST World Info module, which can change between releases. If an updater returns invalid JSON, try a different connection profile or a smaller batch. A failed scan does not advance the cursor.

To run the included unit tests with Node.js 20 or later, open a terminal in LivingLore and run node --test tests/core.test.js. No npm install is needed.

To uninstall, disable the extension and remove its folder. Per-chat metadata remains in saved chats. Reset individual entries before removal if you want to clear their stored profiles.
