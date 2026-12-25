# Tuck 1.4.1

Notes and lists on the same page. An installable web app for one person: plain HTML, CSS and JavaScript, no build step, works offline.

## What's new

**1.4.1** (25 December 2026)
- Choose where the banner sits separately for your laptop and your phone
- The Google script has not changed

**1.4.0** (25 December 2026)
- The banner is now the header itself, behind the page title and sync button, so it takes far less room
- Prefer the old strip? Look, then Banner, then "Above the page"
- The Google script has not changed

**1.3.0** (25 December 2026)
- Fingerprint, face or Windows Hello for locked notes. Turn it on in Settings, on each device
- Links between notes: type `[[` and pick one. "Linked from" shows where a note is mentioned
- Collapsible headings: tap the arrow on the right. A folded list shows how much is ticked
- Version history for every note, in its menu. Kept on each device for 30 days
- Update both devices, because an older version would turn note links into plain text when it edits them
- The Google script has not changed

**1.2.1** (25 December 2026)
- Fixed: text stayed pale after switching from a dark theme to a light one (and dark the other way round)
- Simpler themes: pick one from a single set. Turn on "Change with my device" if you want a light and a dark one
- The Google script has not changed

**1.2.0** (25 December 2026)
- Your own picture as a note's background, with crop, zoom, brightness and fade. The text colour adjusts to the picture
- Separate banners for laptop and phone, with a switch to use the same one on both. Backgrounds have the same switch
- Resize pictures in a note freely: tap one, then drag a corner. "Options" has an exact size slider
- Update both devices before using these, so an older copy doesn't undo them. From this version on, settings added by newer versions are kept
- The Google script has not changed

**1.1.0** (25 December 2026)
- Paper for each note: lined, grid, dotted, legal pad, blackboard, blueprint and six scenes. Text switches between dark and light to suit, and sits on the lines
- Open it with the palette button in a note, from a note's menu, or for several selected notes at once
- Templates remember their paper
- Update both devices before using it, so an older copy doesn't drop the paper you chose
- The Google script has not changed

**1.0.1** (25 December 2026)
- The app is now called Tuck (it was Dogear). Nothing else has changed.

**1.0.0** (25 December 2026), first version
- Notes that mix text, headings, tick boxes, bullets, numbers, quotes and pictures in any order
- Copy a whole list with its boxes, or only what's left to tick
- Folders, tags, colours, emoji, pinning, Archive, Trash, templates and search with highlighting
- Sync through your own Google Drive, 14 daily backups, optional passphrase
- PIN lock per note, with a reset code emailed to your own Gmail
- Import from Google Keep, Samsung Notes, Notepad, Word and Markdown
- Themes, your own colours, banner, and separate laptop and phone backgrounds

## Put it on GitHub Pages (first time, about 5 minutes)

1. Unzip the download. Open the `tuck` folder inside, so you can see `index.html`.
2. On github.com, click **+** (top right), then **New repository**. Name it `tuck`, choose **Public**, and click **Create repository**. Free GitHub Pages needs a public repository. Your notes are never in it.
3. On the next page, click **uploading an existing file**.
4. Select everything **inside** the `tuck` folder (Ctrl+A) and drag it onto the page. Wait until all the files are listed, including the ones in `js`, `fonts` and `icons`.
5. Click **Commit changes**.
6. Go to **Settings**, then **Pages**. Under Branch choose **main** and **/ (root)**, then **Save**.
7. Wait a minute or two, then open https://jcxa003.github.io/tuck/

## Install it

- **Laptop (Chrome or Edge):** open the address and click the install icon at the right of the address bar.
- **Phone (Chrome):** set up sync on the laptop first and scan the code it shows. Then use Chrome's menu, **Add to Home screen**, **Install**.

## Set up sync

Tap the yellow **Sync off** button and follow the five steps. Use a personal Google account. Work accounts often block this kind of script.

## Update to a new version

1. Unzip the new download and open the `tuck` folder inside.
2. In your GitHub repository, click **Add file**, then **Upload files**.
3. Drag in everything inside the folder and click **Commit changes**. Files with the same name are replaced.
4. After a minute or two, open the app and close it again. It then shows **A new version is ready**. Tap **Update now**.

Your notes are not touched. You only need to redo the Google script if "What's new" says so.

## Good to know

- Tuck and Tally share the address `jcxa003.github.io`. Clearing site data for that address in Chrome removes both apps' data from that device. Turn on sync, or save a backup file now and then.
- The setup link and the Google script both contain your private key. Don't post them anywhere, and don't upload your copy of the script to GitHub. The `apps-script.txt` here is a blank template and safe to publish.
- For whoever edits the code: raise the version in both `js/version.js` and `sw.js`, and list any new file in `sw.js`.

Fonts: Bitter and DM Sans, under the SIL Open Font License (see `fonts`).
