<img src="build/icon.png" width="96" alt="Liquid Browser icon">

# Liquid Browser

A web browser for Windows with a liquid glass look. It starts plain and simple. Turn on **Glass mode** and your desktop shows through the whole browser, websites included.

![Liquid Browser in glass mode](media/glass-mode.jpg)

**[Watch the trailer](media/trailer.mp4)** (36 seconds)

## Install

1. Open the [Liquid Browser website](https://pixlect-studio.github.io/Liquid-Browser/) and click **Download for Windows**.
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

## License

**Free to fork and edit, but I always need 75% credit for making the base code.**

Put this where people can easily see it in your version:

> Based on Liquid Browser by Pixlect Studio (75% credit for the base code). Changes by YOUR NAME.

The full rules are in [LICENSE.md](LICENSE.md).

## Your data

- Your data isn't sent to us at all.
- Showing your desktop apps is optional. Turn it off in **Customize** with **Desktop apps**.

## Terms, privacy and credits

[Terms of use](TERMS.md) · [Privacy policy](PRIVACY.md) · [Credits](CREDITS.md)
