# Store listing

Text to paste into the Chrome Web Store (also used by Brave and Edge users) and
Firefox Add-ons. Build the packages first: `python tools/build.py`.

| Store | Upload | Sign up |
| --- | --- | --- |
| Chrome Web Store | `dist/…-chrome.zip` | https://chrome.google.com/webstore/devconsole (one-time fee) |
| Firefox Add-ons | `dist/…-firefox.zip` | https://addons.mozilla.org/developers/ (free) |

Brave installs from the Chrome Web Store and has no store of its own.

## Listing

**Name:** Video Downloader for MediaSpace

**Category:** Tools

**Summary:** Save Kaltura MediaSpace videos you can watch as one file, in the highest quality or a smaller one. Not affiliated with Kaltura.

**Description:**

Save lecture recordings and other MediaSpace videos for offline viewing.

Open a video, click the icon, pick a quality, and download one complete file.

- See every available quality with its file size
- Highest quality selected for you
- Works with players embedded in course sites such as Canvas and D2L
- No account, no ads, no tracking

This extension only works with videos you can already watch. It does not bypass logins, permissions or DRM. Only save videos you have the right to save, and follow your school's rules and the owner's copyright.

Not affiliated with or endorsed by Kaltura.

**Images:** `docs/images/screenshot-1.png`, `docs/images/screenshot-2.png` (1280x800), `docs/images/promo-440x280.png`

**Privacy policy URL:** the GitHub link to `PRIVACY.md`

## Chrome privacy tab

**Single purpose:** Download the Kaltura MediaSpace video on the current page as one file.

| Permission | Justification |
| --- | --- |
| `activeTab` | Finds the video player on the page the user clicks the icon on. |
| `scripting` | Runs one packaged function that reads the Kaltura player's video ID, title and stream addresses. |
| `downloads` | Saves the chosen video. |
| `storage` | Remembers the "ask where to save" checkbox and shows progress. |
| `offscreen` | Joins video segments into one Blob when no single-file link exists. A service worker cannot create blob URLs. |
| Host `*.kaltura.com` | Kaltura's API and video servers: reads the quality list and checks the download links. |
| Optional hosts | Requested at run time, only for the address of an embedded player on the current page, after the user clicks a button. |

**Remote code:** No.

**Data usage:** Tick *Authentication information* (the page's video session key) and *Website content* (the video's title and address). Both are used on the device, and sent only to the video's own Kaltura server. Certify all three statements.

## Note for reviewers

A public test page is needed, because many MediaSpace videos require a login.
Add a link to a public MediaSpace video you own or have permission to use.
