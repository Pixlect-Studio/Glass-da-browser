# Glass-da-browser

A web browser for Windows with a liquid glass look. It starts plain and simple. Turn on **Glass mode** and your desktop shows through the whole browser, websites included.

## Install

1. Open [Releases](../../releases/latest) and download `Glass-da-browser-Setup.exe`.
2. Run it. No admin password is needed.

Works on 64-bit Windows 10 and 11. The installer isn't signed yet, so Windows may warn that the publisher is unknown.

## What it does

- **Glass mode:** uses your desktop wallpaper or your own picture as the background.
- **Live apps:** your desktop apps show through the glass where they really are.
- **Customize:** fonts, clock, colors, glass and icons.
- **Your sites:** add shortcuts with your own names and pictures.
- **Tabs, downloads, find in page, zoom and printing.**

It doesn't save passwords or run Chrome extensions, and Google sign-in may not work in it.

## Build it yourself

You need Node.js and [NSIS](https://nsis.sourceforge.io).

```
npm install
npm start        # try it
npm run dist     # make the installer in dist/
```

`native/desktop-icons.exe` is built from `native/desktop-icons.cpp` with MinGW-w64.

## Credits

Built with [Electron](https://www.electronjs.org). Logos come from [Simple Icons](https://simpleicons.org) and belong to their owners. Font licenses are in `app/fonts/LICENSES.txt`.
