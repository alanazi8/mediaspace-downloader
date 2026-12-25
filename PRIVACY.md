# Privacy policy

*Last updated: December 25, 2026*

**The developer of Video Downloader for MediaSpace receives no data from you.**
The extension has no servers, analytics, ads or accounts. It does need to send
some data to the video's own server, as described here.

## What it reads, and when

Nothing until you accept the notice in the popup. After that, only when you click
the extension's icon, it reads from the video player on the current page:

| Data | Why |
| --- | --- |
| The video's title, ID, length and stream addresses | To list the qualities and name the file |
| The session key the page gave the player | The video's server needs it to allow the download |
| The addresses of large embedded frames | To offer a check when the player comes from another site |

It does not read your password, your browsing history or other tabs.

## What it sends, and to whom

The video's ID and session key are sent, over HTTPS, **only to the Kaltura server
the page already uses for that video**, including that server's delivery network.
As with any request, that server also sees your IP address. How it handles that is
up to your school and Kaltura.

Nothing is sent to the developer. Nothing is sold, used for ads, or shared with
anyone else.

## What it stores on your device

- Whether you accepted the notice, whether "Ask where to save each time" is ticked,
  and whether your browser asks for every download. Removing the extension deletes
  this.
- While it joins a segmented video, the progress and the file name. The browser
  clears this when it closes.

The session key is not stored by the extension. Your browser's own downloads list
can include download links that contain it. Those links expire, and you can clear
the list in the browser. Don't share them.

## Limited Use

The use of information received from the page and from browser APIs adheres to the
[Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq),
including the Limited Use requirements.

## Changes

If what the extension reads or sends changes, this page is updated and the popup
asks you to accept the new notice first.

## Contact

Open an issue in the project's GitHub repository.
