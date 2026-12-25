# Video Downloader for MediaSpace

Save a Kaltura MediaSpace video as **one file**, in the highest quality or a
smaller one. Works in Chrome, Brave, Edge and Firefox.

![The popup listing the qualities for a lecture](docs/images/screenshot-1.png)

> For videos you are allowed to save, such as your own lectures for offline
> study. Follow your school's rules and the owner's copyright.
> This project is not affiliated with Kaltura.

## Install

It is not in the browser stores yet. To install it from this repository:

**Chrome, Brave or Edge**

1. Download this repository (**Code > Download ZIP**) and unzip it.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**, click **Load unpacked**, and pick the unzipped folder.

**Firefox 140 or later**

1. Run `python tools/build.py` to create the Firefox zip in `dist/`.
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**,
   and pick that zip. Firefox removes it when you close the browser.

## Use

1. Open a MediaSpace video and wait for the player to load.
2. Click the extension's icon.
3. Pick a quality and press **Download**.

**Original upload** is the file exactly as its owner uploaded it. It is listed
when the server allows it.

### It asks where to save even with the box unticked

Your browser's own setting wins over the extension, and in Brave it is on by
default. Open `brave://settings/downloads` (or `chrome://settings/downloads`)
and turn off **Ask where to save each file before downloading**. Files then go
straight to your Downloads folder.

When the browser does ask, the dialog opens in the last folder you used.

## Limits

- It only gets videos you can already watch. It does not unlock anything.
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

No data is collected. See the [privacy policy](PRIVACY.md).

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

## License

[GPL-3.0](LICENSE)
