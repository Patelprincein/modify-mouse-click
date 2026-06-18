# Mouse Click Modifier 🖱️✨

A premium Windows desktop application built with Electron that allows you to connect Bluetooth mice and completely modify their click behaviors. Intercept mouse button presses at a low level and remap them to other mouse buttons, block them, or bind them to custom keyboard shortcuts.

---

## 🚀 Key Features

*   **Low-Level Hooking**: Intercepts mouse events (`WM_LBUTTON`, `WM_RBUTTON`, `WM_MBUTTON`, `WM_XBUTTON1/2`) at a low level using native Windows `user32.dll` hooks via the Koffi FFI.
*   **Custom Remapping**:
    *   **Mouse-to-Mouse**: Remap any button (Left, Right, Middle, Side Button 1, Side Button 2) to act as a different mouse button.
    *   **Keyboard Shortcuts**: Bind mouse clicks to trigger keyboard combinations (e.g., `CTRL+C`, `CTRL+V`, `ALT+TAB`, `ENTER`, media keys, function keys, etc.).
    *   **Disable**: Turn off a mouse button completely to prevent accidental clicks.
*   **Bluetooth Device Manager**: Integrates with Windows' PNP Device classes to query and list paired Bluetooth and HID pointing devices.
*   **Profile Manager**: Save, load, and switch between customized button configuration profiles (saved locally as JSON files).
*   **Global Shortcut Toggle**: Instantly activate or pause remappings globally using the `Ctrl+Shift+M` hotkey.
*   **Minimize to System Tray**: The app runs in the background and can be controlled directly from the Windows taskbar system tray menu.
*   **Premium Dark UI**: Built with a sleek glassmorphic theme, smooth micro-animations, and an interactive mouse visual diagram.

---

## 🛠️ Tech Stack

*   **Framework**: [Electron](https://www.electronjs.org/) (Main process & Preload API bridge)
*   **Native Interop**: [Koffi](https://koffi.dev/) (Fast and safe C/C++ FFI for Windows Win32 APIs like `SetWindowsHookExW` and `SendInput`)
*   **Frontend**: Vanilla HTML5, CSS3 Custom Properties, and Javascript (ES6+)
*   **System Query**: Windows PowerShell via Child Process for paired Bluetooth hardware queries

---

## 📂 Project Structure

All source files are neatly organized under the `src/` directory to separate backend logic (Main process) from frontend views (Renderer process):

```
modify-mouse-click/
├── assets/                 # App icons and packaging resources
├── dist/                   # Packed production installer & executables (generated)
├── src/
│   ├── main/               # Main Process (Backend)
│   │   ├── main.js         # Electron entry point & IPC handlers
│   │   ├── preload.js      # Context isolation secure API bridge
│   │   ├── bluetooth/
│   │   │   └── deviceManager.js  # PowerShell integration for BT mice enumeration
│   │   └── engine/
│   │       ├── inputSender.js    # Injects Win32 keyboard & mouse input (SendInput)
│   │       ├── mouseHook.js      # Installs/Unhooks Win32 WH_MOUSE_LL hooks
│   │       └── profileManager.js # Manages user configuration JSON profiles
│   └── renderer/           # Renderer Process (Frontend)
│       ├── index.html      # Main application window layout
│       ├── styles.css      # Premium dark-theme glassmorphism styles
│       └── app.js          # Tab routing, remapping editor, and IPC controller
├── LICENSE                 # MIT License file
├── package.json            # Scripts, dependencies, and build metadata
└── README.md               # Project documentation
```

---

## 💻 Getting Started

### Prerequisites

*   **Operating System**: Windows 10 or 11 (64-bit recommended)
*   **Node.js**: LTS version (v18 or higher)
*   **Administrator Privileges**: Low-level Win32 hooks (`SetWindowsHookExW`) and input injections (`SendInput`) require administrator privileges to operate correctly over elevated windows.

### Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/yourusername/modify-mouse-click.git
    cd modify-mouse-click
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

### Running in Development

Start the Electron app in development mode:
```bash
npm run dev
```

### Packaging & Building the App

To generate an installer (`.exe`) or a portable executable, run:
```bash
npm run build
```
The compiled assets will be saved in the `dist/` directory.

---

## 🛡️ Win32 Hooking Details

The core mouse hook is implemented inside `mouseHook.js` and `inputSender.js` using the Win32 API:
*   `SetWindowsHookExW` attaches a `WH_MOUSE_LL` callback to the Windows message loop.
*   The callback parses structural event bytes into the `MSLLHOOKSTRUCT` layout.
*   If a mapping is active, the original mouse click is blocked (returns `1` instead of calling `CallNextHookEx`).
*   `SendInput` generates artificial input buffers to perform the remapped mouse click or keyboard sequence.
*   Infinite looping is prevented by checking the `LLMHF_INJECTED` flag in the mouse hook callback.

---

## 📝 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
