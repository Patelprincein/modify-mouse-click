/**
 * Input Sender
 * Uses koffi FFI to call SendInput from user32.dll to inject mouse/keyboard events.
 */

const koffi = require('koffi');

// ── Mouse event flags ──
const MOUSEEVENTF_LEFTDOWN = 0x0002;
const MOUSEEVENTF_LEFTUP = 0x0004;
const MOUSEEVENTF_RIGHTDOWN = 0x0008;
const MOUSEEVENTF_RIGHTUP = 0x0010;
const MOUSEEVENTF_MIDDLEDOWN = 0x0020;
const MOUSEEVENTF_MIDDLEUP = 0x0040;
const MOUSEEVENTF_XDOWN = 0x0080;
const MOUSEEVENTF_XUP = 0x0100;
const XBUTTON1 = 0x0001;
const XBUTTON2 = 0x0002;

// ── Keyboard event flags ──
const KEYEVENTF_KEYDOWN = 0x0000;
const KEYEVENTF_KEYUP = 0x0002;

// ── INPUT type constants ──
const INPUT_MOUSE = 0;
const INPUT_KEYBOARD = 1;

// ── Virtual key codes ──
const VK_MAP = {
  CTRL: 0x11,
  SHIFT: 0x10,
  ALT: 0x12,
  WIN: 0x5B,
  TAB: 0x09,
  ENTER: 0x0D,
  ESCAPE: 0x1B,
  SPACE: 0x20,
  BACKSPACE: 0x08,
  DELETE: 0x2E,
  HOME: 0x24,
  END: 0x23,
  PAGEUP: 0x21,
  PAGEDOWN: 0x22,
  UP: 0x26,
  DOWN: 0x28,
  LEFT_ARROW: 0x25,
  RIGHT_ARROW: 0x27,
  F1: 0x70, F2: 0x71, F3: 0x72, F4: 0x73, F5: 0x74, F6: 0x75,
  F7: 0x76, F8: 0x77, F9: 0x78, F10: 0x79, F11: 0x7A, F12: 0x7B,
  A: 0x41, B: 0x42, C: 0x43, D: 0x44, E: 0x45, F: 0x46,
  G: 0x47, H: 0x48, I: 0x49, J: 0x4A, K: 0x4B, L: 0x4C,
  M: 0x4D, N: 0x4E, O: 0x4F, P: 0x50, Q: 0x51, R: 0x52,
  S: 0x53, T: 0x54, U: 0x55, V: 0x56, W: 0x57, X: 0x58,
  Y: 0x59, Z: 0x5A,
  '0': 0x30, '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34,
  '5': 0x35, '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39,
};

const MOUSE_DOWN_FLAGS = {
  LEFT: MOUSEEVENTF_LEFTDOWN,
  RIGHT: MOUSEEVENTF_RIGHTDOWN,
  MIDDLE: MOUSEEVENTF_MIDDLEDOWN,
  X1: MOUSEEVENTF_XDOWN,
  X2: MOUSEEVENTF_XDOWN,
};

const MOUSE_UP_FLAGS = {
  LEFT: MOUSEEVENTF_LEFTUP,
  RIGHT: MOUSEEVENTF_RIGHTUP,
  MIDDLE: MOUSEEVENTF_MIDDLEUP,
  X1: MOUSEEVENTF_XUP,
  X2: MOUSEEVENTF_XUP,
};

const MOUSE_DATA = {
  LEFT: 0,
  RIGHT: 0,
  MIDDLE: 0,
  X1: XBUTTON1,
  X2: XBUTTON2,
};

class InputSender {
  constructor() {
    this.user32 = koffi.load('user32.dll');

    // INPUT struct is a union — we use the largest variant (40 bytes on x64)
    // We'll build the raw buffer manually for SendInput
    this.SendInput = this.user32.func('SendInput', 'uint32', ['uint32', 'void *', 'int']);
  }

  /**
   * Build a MOUSE INPUT buffer.
   * INPUT struct on x64: type(4) + pad(4) + MOUSEINPUT(24) = 32, but sizeof(INPUT) = 40
   */
  _buildMouseInput(flags, mouseData = 0) {
    const buf = Buffer.alloc(40, 0);
    buf.writeUInt32LE(INPUT_MOUSE, 0);     // type = INPUT_MOUSE
    buf.writeInt32LE(0, 8);                 // dx
    buf.writeInt32LE(0, 12);                // dy
    buf.writeUInt32LE(mouseData, 16);       // mouseData
    buf.writeUInt32LE(flags, 20);           // dwFlags
    buf.writeUInt32LE(0, 24);               // time
    // dwExtraInfo at offset 32 (uintptr, 8 bytes on x64)
    return buf;
  }

  /**
   * Build a KEYBOARD INPUT buffer.
   */
  _buildKeyInput(vkCode, flags = 0) {
    const buf = Buffer.alloc(40, 0);
    buf.writeUInt32LE(INPUT_KEYBOARD, 0);   // type = INPUT_KEYBOARD
    buf.writeUInt16LE(vkCode, 8);           // wVk
    buf.writeUInt16LE(0, 10);               // wScan
    buf.writeUInt32LE(flags, 12);           // dwFlags
    buf.writeUInt32LE(0, 16);               // time
    return buf;
  }

  /**
   * Send a mouse button down event.
   * @param {string} button - 'LEFT', 'RIGHT', 'MIDDLE', 'X1', 'X2'
   */
  sendMouseDown(button) {
    const flags = MOUSE_DOWN_FLAGS[button];
    if (flags === undefined) return;
    const buf = this._buildMouseInput(flags, MOUSE_DATA[button]);
    this.SendInput(1, buf, 40);
  }

  /**
   * Send a mouse button up event.
   */
  sendMouseUp(button) {
    const flags = MOUSE_UP_FLAGS[button];
    if (flags === undefined) return;
    const buf = this._buildMouseInput(flags, MOUSE_DATA[button]);
    this.SendInput(1, buf, 40);
  }

  /**
   * Send a full mouse click (down + up).
   */
  sendMouseClick(button) {
    this.sendMouseDown(button);
    this.sendMouseUp(button);
  }

  /**
   * Send a keyboard key combo (e.g., ['CTRL', 'C']).
   * Presses all keys down in order, then releases in reverse.
   */
  sendKeyCombo(keys) {
    const vkCodes = keys.map(k => VK_MAP[k.toUpperCase()]).filter(v => v !== undefined);
    if (vkCodes.length === 0) return;

    // Build an array of inputs: all downs, then all ups (reversed)
    const inputCount = vkCodes.length * 2;
    const totalSize = inputCount * 40;
    const buf = Buffer.alloc(totalSize, 0);

    let offset = 0;
    // Key downs
    for (const vk of vkCodes) {
      const keyBuf = this._buildKeyInput(vk, KEYEVENTF_KEYDOWN);
      keyBuf.copy(buf, offset);
      offset += 40;
    }
    // Key ups (reverse order)
    for (let i = vkCodes.length - 1; i >= 0; i--) {
      const keyBuf = this._buildKeyInput(vkCodes[i], KEYEVENTF_KEYUP);
      keyBuf.copy(buf, offset);
      offset += 40;
    }

    this.SendInput(inputCount, buf, 40);
  }
}

module.exports = { InputSender, VK_MAP };
