# Changelog

## 0.5.6

- Without Internet, the journal stays on screen with the offline notice, however old the last copy is. Before, a failed
  reading could replace the saved copy with an empty one and leave the screen blank.
- The price texts now say that the button can read prices again after 30 seconds.

## 0.5.5

- The links to the project, the legal texts and the update check use the project's new address: github.com/MrAurevo.

## 0.5.4

- The title bar shows the app name and version.
- The author's name is now shown as Mr-Aurevo.
- Updates: release pages are also accepted from the project's new GitHub home, MrAurevo. Install this version to keep getting update notices after the move.

## 0.5.3

- New app icon.
- Pages open at the top.
- Close button translated.

## 0.5.2

- **English interface: error messages are now in English.** Messages about the market, the coin sheets, an unreachable source, the request limit and the update check were shown in French.
- **Settings**: when the update check choice cannot be saved, the message now says so.

## 0.5.1

- **Linux**: the task bar (KDE Plasma and others) now attaches the window to the app's icon. The window class (Wayland app ID, X11 WM_CLASS) is now `org.mraurevox.CryptoView`, the Flatpak app ID, and the `.desktop` file declares the same `StartupWMClass`. Windows and Android are unchanged.

## 0.5.0

- **Linux**: first Linux edition, in its own repository `Mr-Aurevo-X/CryptoView-Linux`. Flatpak on the GNOME 51 runtime, settings and caches in the XDG folders, opt-in version check (off by default) against this repository, opaque window with a square frame, icon in the suite style. Windows and Android are unchanged.

## 0.4.0

- Earlier history: see the Windows repository `Mr-Aurevo-X/CryptoView`.
