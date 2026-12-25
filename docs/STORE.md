# Store listing

> **Status: not submitted, and not recommended as it is.** Chrome's policy bans
> extensions that enable unauthorized downloads of copyrighted media. This one does
> not check whether the owner allowed downloads, and a disclaimer does not change
> that. Expect a rejection or a takedown request to be possible. The repository must
> also be public, or the privacy policy link will not open for reviewers.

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

**Summary:** Save Kaltura MediaSpace videos you have permission to keep, as one file. Not affiliated with Kaltura.

**Description:**

Save your own MediaSpace videos, and others you have permission to keep, for offline viewing.

Open a video, click the icon, pick a quality, and download one complete file.

- See every available quality with its file size
- Highest quality selected for you
- Open the video from a course site such as Canvas or D2L, then click the icon
- No ads, no tracking

IMPORTANT: Owners choose whether their MediaSpace video can be downloaded. This extension does not check that choice and works even when downloads are off, so get the owner's permission first. Do not share recordings, and follow your school's rules.

It only works on videos your account can already open. It does not get past logins or DRM.

Privacy: it reads the video's title, addresses and session key when you click the icon, and sends the key and video ID only to that video's own server. The developer receives nothing.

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

**Data usage:** Tick *Authentication information* (the page's video session key) and *Website content* (the video's title and address). Both are used on the device, and sent only to the video's own Kaltura server. The popup shows this and asks for agreement before first use. Certify the statements only if they are still true of the code.

## Firefox data declaration

`tools/build.py` declares `authenticationInfo` (the session key) and `websiteContent` (the video's ID and address). Mozilla does not say which one covers a session key, so both are listed.

## Note for reviewers

A public test page is needed, because many MediaSpace videos require a login.
Add a link to a public MediaSpace video you own or have permission to use.
