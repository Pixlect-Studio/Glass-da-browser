<img src="build/icon.png" width="96" alt="Liquid Browser icon">

# Liquid Browser

A web browser for Windows and Linux with a liquid glass look. It starts plain and simple. Turn on **Glass mode** and your desktop shows through the whole browser, websites included.

![Liquid Browser in glass mode](media/glass-mode.jpg)

**[Watch the trailer](media/trailer.mp4)** (36 seconds)

## Install

Get it from the [Liquid Browser website](https://pixlect-studio.github.io/Liquid-Browser/).

- **Windows 10 and 11 (64-bit):** open the file. No admin password is needed.
- **Ubuntu, Linux Mint, Debian and Pop!_OS (64-bit):** open the .deb file, or run `sudo apt install ./Liquid-Browser-Linux-amd64.deb`.

 The installer isn't signed yet, so Windows may warn that the publisher is unknown.

## What it does

- **Glass mode:** uses your desktop wallpaper or your own picture as the background.
- **Live apps:** your desktop apps show through the glass where they really are.
- **Customize:** fonts, clock, colors, glass and icons.
- **Your sites:** add shortcuts with your own names and pictures.
- **Ad blocker:** free, and checked only on your computer. Some ads, like many on YouTube, can still get through.
- **Bookmarks, history and downloads:** kept only on your computer. You can import bookmarks from another browser.
- **Private tabs:** nothing from them is kept after you close them.
- **Your own background:** add any picture, and it moves with the window like a real wallpaper.
- **Light or dark:** pick one, or follow your computer.
- **Pop out videos** and **save a page as a picture**, both in the menu.
- **Tabs, find in page, zoom and printing.**

It doesn't save passwords or run Chrome extensions, and Google sign-in may not work in it.

## Build it yourself

You need Node.js and [NSIS](https://nsis.sourceforge.io).

```
npm install
npm start        # try it
npm run dist     # make the Windows installer in dist/
npm run dist:linux   # make the Linux installer in dist/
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
