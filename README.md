# Video Downloader for MediaSpace

Save a Kaltura MediaSpace video as **one file**, in the highest quality or a
smaller one. Tested in Chrome, Brave, Edge and Firefox.

![The popup listing the qualities for a lecture](docs/images/screenshot-1.png)

## Read this first

- **Get the owner's permission.** MediaSpace lets each owner choose whether a video
  can be downloaded, and that is normally off. This extension does not check that
  choice, and it works even when downloads are off. Being able to watch a video
  does not mean you may keep a copy.
- **Don't share recordings.** They belong to the instructor, the school or another
  owner, and may show classmates. Follow your syllabus and your school's rules.
- **You are responsible for how you use it.** It comes with no warranty.
- This project is not affiliated with or endorsed by Kaltura.

## Install

It is not in the browser stores. Download the zip for your browser from the
[latest release](https://github.com/alanazi8/mediaspace-downloader/releases/latest).

**Chrome, Brave or Edge**

1. Download the zip ending in `-chrome.zip` and unzip it into a folder you will keep.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**, click **Load unpacked**, and pick the unzipped folder.

**Firefox 140 or later**

1. Download the zip ending in `-firefox.zip`. Do not unzip it.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**,
   and pick that zip. Firefox removes it when you close the browser.

### Update to a new version

Extensions installed this way do not update themselves. The popup shows the version
you have.

1. Download the zip for your browser from the
   [latest release](https://github.com/alanazi8/mediaspace-downloader/releases/latest).
2. In Chrome, Brave or Edge, unzip it over the files in your existing folder, then
   press the reload arrow on the extension's card. In Firefox, load the new zip the
   same way as the first time.

## Use

1. Open a MediaSpace video and wait for the player to load.
2. Click the extension's icon. The first time, read the notice and press **I agree**.
3. Pick a quality and press **Download**.

**Original upload** is the file exactly as its owner uploaded it. It is listed
when the server allows it.

### It asks where to save even with the box unticked

Your browser's own setting wins over the extension, and in Brave it is on by
default. Open `brave://settings/downloads` (or `chrome://settings/downloads`)
and turn off **Ask where to save each file before downloading**. Files then go
straight to your Downloads folder.

When the browser does ask, the dialog opens in the last folder you used.

In Edge, if **Ask me what to do with each download** is on, the file waits in Edge's
Downloads panel until you choose to save it. That setting is off by default.

### Using it with D2L, Canvas and other course sites

Course sites such as D2L Brightspace or Canvas often link to MediaSpace. Open the
video there, then click the icon. Players embedded in the course page should work
too, but this is not fully tested.

## Limits

- It only works on videos your account can already open. It does not get past logins
  or "Access Denied" pages.
- DRM-protected videos, encrypted streams and live streams are refused.
- Download links expire. If one fails, reload the video page and try again.
- A few videos exist only as a segmented stream. The extension joins the segments
  into one `.ts` file, which VLC plays. The file is built in memory, so very long
  videos need enough free RAM.

## Permissions

| Permission | Why |
| --- | --- |
| Access to `*.kaltura.com` | Read the video's quality list and check the download links |
| `activeTab`, `scripting` | Find the player on the page, only when you click the icon |
| `downloads` | Save the file |
| `storage` | Remember the "ask where to save" checkbox and show progress |
| `offscreen` (Chrome, Brave, Edge) | Join segments into one file |
| Other sites (optional) | Asked for only if a player is embedded from another address |

The developer receives no data. The video's session key and ID go only to the
video's own server. See the [privacy policy](PRIVACY.md).

## How it works

The Kaltura player streams video in small segments, which is all the browser's
network tab shows. Kaltura's `playManifest` API can also return each quality as
one complete file.

```mermaid
flowchart LR
  A[You click the icon] --> B[Read the player on the page]
  B --> C[List the qualities]
  C --> D{Single-file link works?}
  D -- Yes --> E[Browser downloads the file]
  D -- No --> F[Join the segments] --> E
```

| File | Purpose |
| --- | --- |
| `kaltura.js` | Finds the player, reads the playlists, checks the links |
| `popup.*` | The popup |
| `background.js` | Starts downloads and tracks segment jobs |
| `segments.js`, `offscreen.*` | Joins segments when there is no single-file link |
| `tools/build.py` | Builds the store packages into `dist/` |

There are no dependencies and no build step for development.

## Credits

Made by [alanazi8](https://github.com/alanazi8). Built with the help of
[Claude](https://claude.com/claude-code), Anthropic's AI assistant, which helped write
and test the code.

## License

Copyright (C) 2026 alanazi8. Free software under the [GPL-3.0](LICENSE), with no
warranty.
