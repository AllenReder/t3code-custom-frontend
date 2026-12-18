# Liquid Glass

An unofficial liquid glass frontend for the T3 Code desktop app, loaded through **View → Use Custom Frontend…**

**Unofficial.** This project is not affiliated with, endorsed by, or maintained by T3 Tools, Inc. It is built from the [T3 Code source](https://github.com/pingdotgg/t3code) (MIT). "T3 Code" is a trademark of T3 Tools, Inc.; see [TRADEMARK.md](TRADEMARK.md).

> [!WARNING]
> A custom frontend runs with your desktop permissions: it can read your conversations, access connected environments and run commands. Read the changes before you use them. Each release links to its full diff against upstream.

## What changes

Only the web UI changes. The desktop app and server stay the official ones.

- A raised thumb glides to the active thread, provider and model.
- Reasoning effort is a segmented slider with colored signal bars under the model list. The model picker opens on it, and the composer's effort mark takes the level's color.
- The sidebar header drops the wordmark, moves the history buttons to the right edge and shows usage limits in a hover card.
- The chat lane slides with the thread details card.
- Popups, menus and panels are liquid glass: they grow out of their trigger, lens the page behind them and mirror the color next to them.
- A graphite dark palette with lifted shadows and a glass composer, built in rather than shipped as a theme. Use the stock **T3 Code** theme with it.

## Liquid glass

![A frosted chat card, composer and thread details over a snowy campsite at dusk](docs/images/liquid-glass/overview-wallpaper.webp)

![The chat lane, composer and thread details in the default dark theme](docs/images/liquid-glass/overview.webp)

### Model picker

![The model picker opening on effort, then switching models](docs/images/liquid-glass/model-picker.gif)

### Command palette

![The command palette opening and filtering actions](docs/images/liquid-glass/command-palette.gif)

### Thread details

![The thread details card sliding the chat lane](docs/images/liquid-glass/thread-details.gif)

### Usage limits

![The usage limits hover card](docs/images/liquid-glass/usage-limits.gif)

### Context menu

![A thread context menu and the snooze submenu](docs/images/liquid-glass/context-menu.gif)

### Project switcher

![The project switcher](docs/images/liquid-glass/project-switcher.gif)

### More details

<p>
  <img src="docs/images/liquid-glass/user-actions.png" width="355" alt="Edit, copy and link buttons below a user message">
  <img src="docs/images/liquid-glass/assistant-actions.png" width="355" alt="Copy, fork and reply buttons below an assistant message">
</p>

<p>
  <img src="docs/images/liquid-glass/send-now.gif" width="482" alt="The Send now button expands on hover beneath a queued message">
  <img src="docs/images/liquid-glass/sidebar-shelves.gif" width="228" alt="Snoozed and settled threads expanding and collapsing in the sidebar">
</p>

## Install

1. Check your version in **About T3 Code**.
2. From [Releases](https://github.com/AllenReder/t3code-liquid-glass-frontend/releases), download the zip from the newest release whose title starts with that version, such as `0.1.16-custom.7` for T3 Code 0.1.16. Builds follow T3 Code's stable releases.
3. Unzip it into a folder you keep, such as `~/t3code-liquid-glass-frontend`.
4. In the desktop app, open **View → Use Custom Frontend…** (on Windows and Linux, tap **Alt** to show the menu), choose that folder, then **Trust and Use**.

When T3 Code updates, replace the folder's contents with the matching release. The window reloads on its own. **View → Restore Bundled Frontend** switches back to the official UI at any time.

## Build from source

Check out the release tag for your version and build it. Needs [Vite+](docs/operations/00_development.md).

```sh
git clone https://github.com/AllenReder/t3code-liquid-glass-frontend.git
cd t3code-liquid-glass-frontend
git checkout <release tag>
scripts/custom-frontend.sh build
```

Then choose `apps/web/dist` in **View → Use Custom Frontend…**
