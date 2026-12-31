<div align="center">
  <img src="docs/images/icon.png" alt="" width="104">
  <h1>Idle Deck</h1>
  <p>Steam trading cards and playtime on macOS</p>
  <p><strong>macOS 14+</strong> &nbsp; · &nbsp; Apple Silicon &nbsp; · &nbsp; Russian interface</p>
  <p>
    <a href="https://github.com/D1XYxx/idle-deck/releases/download/v0.3.0/IdleDeck-0.3.0-macOS-arm64.zip"><strong>Download 0.3.0 for Mac ↓</strong></a>
    &nbsp; · &nbsp; <a href="https://github.com/D1XYxx/idle-deck/releases/latest">Releases</a>
    &nbsp; · &nbsp; <a href="README.md">Русский</a>
  </p>
</div>

![The demo queue with five selected games and twelve remaining card drops](docs/images/queue.png)

Idle Deck lists Steam games with card drops remaining. Pick your games, set a session timer and follow the queue. The moon icon in the menu bar lets you stop the session even when the window is closed.

> [!WARNING]
> When connected to your account, Idle Deck reports games as running without launching them. [Section 4 of the Steam Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/?l=english#4) prohibits simulated playtime and automated rewards. Valve may restrict or terminate your account. **Demo mode works offline without a Steam login.**

## Install

1. Download the [Apple Silicon ZIP](https://github.com/D1XYxx/idle-deck/releases/download/v0.3.0/IdleDeck-0.3.0-macOS-arm64.zip) and unzip it. Intel Macs are unsupported.
2. Quit any earlier version with **⌘Q** and move **Idle Deck.app** to Applications. Node.js is bundled.
3. Select **Открыть деморежим** to explore the interface using sample data. The demo simulates one card drop every 12 seconds.

The build is ad hoc signed and has not been notarized by Apple. macOS may block the downloaded app. See [Apple’s guidance](https://support.apple.com/en-us/102445) or [build the app locally](#build).

<details>
<summary>Verify the download</summary>

Save [SHA256SUMS.txt](https://github.com/D1XYxx/idle-deck/releases/download/v0.3.0/SHA256SUMS.txt) in the same folder as the ZIP. Open that folder in Terminal and run the following command. A matching archive returns `OK`.

```sh
shasum -a 256 -c SHA256SUMS.txt
```

</details>

## Controls

| Russian label | Function |
| --- | --- |
| **Карточки** | Process one game at a time, with Steam playtime and remaining drops shown in the list. |
| **Часы** | Report up to 32 selected games at once. |
| **Смена без выпадений** | Move a game to the back of the queue after 15, 30, 60 or 90 minutes without a drop. Choose **Не менять** to disable rotation. |
| **Весь сеанс** | Limit the duration of the entire session. Switching games keeps this deadline. |
| **Пропустить** | Remove the current game from this session. |
| **Обновить** | Request updated data for active games. |
| **Остановить** | Stop the session. |

![Active demo session with a highlighted game and session timer](docs/images/session.png)

With at least two games in the queue, Idle Deck checks for a switch on the first successful poll after the selected interval. A decrease in remaining drops restarts the interval. A game with no drops left leaves the queue. The rotation timer does not predict when Steam will award a card. Six cumulative hours on any one game stop the card session.

## Sign in and check progress

| Steam Guard entry screen | Timed playtime session |
| :---: | :---: |
| [![Welcome screen](docs/images/welcome.png)](docs/images/welcome.png) | [![Playtime mode](docs/images/hours.png)](docs/images/hours.png) |

All screenshots use demo data. Click an image to open it at full resolution.

**Получить QR-код** requests a login code. Scan the code in Steam Guard and check the device and location before confirming. Idle Deck does not ask for your password or save session tokens or cookies to files. After quitting, sign in again with a fresh QR code.

- Idle Deck checks active games roughly every three minutes. Steam can report playtime with a delay. The session timer measures elapsed or remaining time locally.
- An unknown card count means the app could not read a counter. Check Steam Community and your badges page. The new items indicator covers your entire Steam inventory.
- Closing the window leaves the menu bar app running. Closing the lid may put the Mac to sleep and disconnect Steam. Sign in again if needed.
- If Steam reports the account as busy on another device, the session stops. Restart it manually when ready.

[Report a problem](https://github.com/D1XYxx/idle-deck/issues/new/choose). Keep QR codes, Steam IDs, Steam Guard codes, cookies and tokens out of public reports.

<a id="build"></a>
## Build from source

Use an Apple Silicon Mac with Apple Command Line Tools, Node.js 24, npm and an internet connection. Tested with Node.js 24.24.0.

```sh
git clone https://github.com/D1XYxx/idle-deck.git
cd idle-deck
(cd engine && npm ci --ignore-scripts)
node --test tests/*.test.cjs
./build.sh
open "build/Idle Deck.app"
```

The script downloads the arm64 runtime from nodejs.org, checks its SHA-256 digest and signs the app locally. Automated tests use simulated Steam responses. Run the executable with `--smoke-test` from an empty directory to capture demo screenshots there.

The [SwiftUI and AppKit interface](mac) communicates with a [Node.js process](engine) over standard input and output. See [tests](tests) for queue behavior, time limits, page parsing and process communication.

Built with [steam-session](https://github.com/DoctorMcKay/node-steam-session), [steam-user](https://github.com/DoctorMcKay/node-steam-user), [parse5](https://github.com/inikulin/parse5) and [node-qrcode](https://github.com/soldair/node-qrcode). Idle Deck is an independent project and is not affiliated with Valve.
