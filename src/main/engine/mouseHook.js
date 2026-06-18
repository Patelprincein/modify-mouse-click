/**
 * Mouse Hook Engine
 * Uses koffi FFI to call Windows user32.dll for low-level mouse hooks.
 * Intercepts mouse button events and remaps them according to user config.
 */

const koffi = require('koffi');
const { InputSender } = require('./inputSender');

// ── Windows Constants ──
const WH_MOUSE_LL = 14;
const WM_LBUTTONDOWN = 0x0201;
const WM_LBUTTONUP = 0x0202;
const WM_RBUTTONDOWN = 0x0204;
const WM_RBUTTONUP = 0x0205;
const WM_MBUTTONDOWN = 0x0207;
const WM_MBUTTONUP = 0x0208;
const WM_XBUTTONDOWN = 0x020B;
const WM_XBUTTONUP = 0x020C;
const XBUTTON1 = 0x0001;
const XBUTTON2 = 0x0002;
const HC_ACTION = 0;
const LLMHF_INJECTED = 0x00000001;

// Map of wParam → button name (down events)
const DOWN_EVENT_MAP = {
  [WM_LBUTTONDOWN]: 'LEFT',
  [WM_RBUTTONDOWN]: 'RIGHT',
  [WM_MBUTTONDOWN]: 'MIDDLE',
};

const UP_EVENT_MAP = {
  [WM_LBUTTONUP]: 'LEFT',
  [WM_RBUTTONUP]: 'RIGHT',
  [WM_MBUTTONUP]: 'MIDDLE',
};

// Reverse: button name → down/up wParam
const BUTTON_DOWN_WM = {
  LEFT: WM_LBUTTONDOWN,
  RIGHT: WM_RBUTTONDOWN,
  MIDDLE: WM_MBUTTONDOWN,
};

const BUTTON_UP_WM = {
  LEFT: WM_LBUTTONUP,
  RIGHT: WM_RBUTTONUP,
  MIDDLE: WM_MBUTTONUP,
};

class MouseHookEngine {
  constructor() {
    this.isActive = false;
    this.hookHandle = null;
    this.mappings = {}; // e.g. { LEFT: { type: 'mouse', button: 'RIGHT' } }
    this.inputSender = new InputSender();
    this._callbackRef = null;
    this._pumpInterval = null;

    // Load user32.dll via koffi
    this.user32 = koffi.load('user32.dll');

    // Define the MSLLHOOKSTRUCT
    this.MSLLHOOKSTRUCT = koffi.struct('MSLLHOOKSTRUCT', {
      x: 'int32',      // POINT.x
      y: 'int32',      // POINT.y
      mouseData: 'uint32',
      flags: 'uint32',
      time: 'uint32',
      dwExtraInfo: 'uintptr',
    });

    // Define callback type: LRESULT CALLBACK LowLevelMouseProc(int nCode, WPARAM wParam, LPARAM lParam)
    this.LowLevelMouseProc = koffi.proto('LowLevelMouseProc', 'int64', ['int', 'uintptr', 'MSLLHOOKSTRUCT *']);

    // Bind user32 functions
    this.SetWindowsHookExW = this.user32.func('SetWindowsHookExW', 'void *', ['int', 'LowLevelMouseProc *', 'void *', 'uint32']);
    this.CallNextHookEx = this.user32.func('CallNextHookEx', 'int64', ['void *', 'int', 'uintptr', 'MSLLHOOKSTRUCT *']);
    this.UnhookWindowsHookEx = this.user32.func('UnhookWindowsHookEx', 'int', ['void *']);
    this.GetModuleHandleW = koffi.load('kernel32.dll').func('GetModuleHandleW', 'void *', ['void *']);

    // Message pump functions
    this.PeekMessageW = this.user32.func('PeekMessageW', 'int', ['void *', 'void *', 'uint32', 'uint32', 'uint32']);
    this.TranslateMessage = this.user32.func('TranslateMessage', 'int', ['void *']);
    this.DispatchMessageW = this.user32.func('DispatchMessageW', 'int64', ['void *']);
  }

  /**
   * Set button mappings.
   * @param {Object} mappings - e.g. { LEFT: { type: 'mouse', button: 'RIGHT' }, MIDDLE: { type: 'key', keys: ['CTRL', 'C'] } }
   */
  setMappings(mappings) {
    this.mappings = mappings || {};
  }

  /**
   * Start the low-level mouse hook.
   */
  start() {
    if (this.isActive) return;

    // Create the callback
    this._callbackRef = koffi.register((nCode, wParam, lParam) => {
      return this._hookProc(nCode, wParam, lParam);
    }, koffi.pointer(this.LowLevelMouseProc));

    const hMod = this.GetModuleHandleW(null);
    this.hookHandle = this.SetWindowsHookExW(WH_MOUSE_LL, this._callbackRef, hMod, 0);

    if (!this.hookHandle) {
      console.error('Failed to install mouse hook. Try running as administrator.');
      return;
    }

    // Pump messages to keep the hook alive
    // Low-level hooks require a message loop in the thread that installed them
    const msgBuf = Buffer.alloc(48); // MSG struct
    this._pumpInterval = setInterval(() => {
      // PM_REMOVE = 0x0001
      while (this.PeekMessageW(msgBuf, null, 0, 0, 0x0001)) {
        this.TranslateMessage(msgBuf);
        this.DispatchMessageW(msgBuf);
      }
    }, 10);

    this.isActive = true;
    console.log('Mouse hook started.');
  }

  /**
   * Stop the low-level mouse hook.
   */
  stop() {
    if (!this.isActive) return;

    if (this._pumpInterval) {
      clearInterval(this._pumpInterval);
      this._pumpInterval = null;
    }

    if (this.hookHandle) {
      this.UnhookWindowsHookEx(this.hookHandle);
      this.hookHandle = null;
    }

    if (this._callbackRef) {
      koffi.unregister(this._callbackRef);
      this._callbackRef = null;
    }

    this.isActive = false;
    console.log('Mouse hook stopped.');
  }

  /**
   * The hook procedure called for every low-level mouse event.
   */
  _hookProc(nCode, wParam, lParam) {
    if (nCode === HC_ACTION && lParam) {
      // Check if this event was injected by us (prevent infinite loop)
      if (lParam.flags & LLMHF_INJECTED) {
        return this.CallNextHookEx(null, nCode, wParam, lParam);
      }

      const wpNum = Number(wParam);

      // Check for X-button events
      let buttonName = null;
      let isDown = true;

      if (wpNum === WM_XBUTTONDOWN || wpNum === WM_XBUTTONUP) {
        const hiWord = (lParam.mouseData >> 16) & 0xFFFF;
        if (hiWord === XBUTTON1) buttonName = 'X1';
        else if (hiWord === XBUTTON2) buttonName = 'X2';
        isDown = wpNum === WM_XBUTTONDOWN;
      } else if (DOWN_EVENT_MAP[wpNum]) {
        buttonName = DOWN_EVENT_MAP[wpNum];
        isDown = true;
      } else if (UP_EVENT_MAP[wpNum]) {
        buttonName = UP_EVENT_MAP[wpNum];
        isDown = false;
      }

      if (buttonName && this.mappings[buttonName]) {
        const mapping = this.mappings[buttonName];

        if (mapping.type === 'disabled') {
          // Block the event entirely
          return 1;
        }

        if (mapping.type === 'mouse') {
          // Remap to a different mouse button
          if (isDown) {
            this.inputSender.sendMouseDown(mapping.button);
          } else {
            this.inputSender.sendMouseUp(mapping.button);
          }
          return 1; // Block original
        }

        if (mapping.type === 'key' && isDown) {
          // Send a key combo on button down
          this.inputSender.sendKeyCombo(mapping.keys);
          return 1;
        }

        if (mapping.type === 'key' && !isDown) {
          // Block the up event for key-remapped buttons
          return 1;
        }
      }
    }

    return this.CallNextHookEx(null, nCode, wParam, lParam);
  }
}

module.exports = { MouseHookEngine };
