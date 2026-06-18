/**
 * Bluetooth Device Manager
 * Discovers paired Bluetooth mice using PowerShell commands on Windows.
 */

const { exec } = require('child_process');
const { shell } = require('electron');

class BluetoothDeviceManager {
  constructor() {
    this._cachedDevices = [];
  }

  /**
   * List paired Bluetooth devices that are mice (HID-compliant).
   * Uses PowerShell Get-PnpDevice to enumerate.
   * @returns {Promise<Array<{ name: string, status: string, instanceId: string, isMouse: boolean }>>}
   */
  async listDevices() {
    return new Promise((resolve) => {
      // Robust PowerShell script to extract mice. Built to avoid formatting/escaping issues.
      const psScript = `
$mice = Get-CimInstance -ClassName Win32_PointingDevice -ErrorAction SilentlyContinue
$devices = @()
foreach ($m in $mice) {
    $isBT = ($m.Description -match 'Bluetooth' -or $m.PNPDeviceID -match 'BTHENUM')
    $name = $m.Name
    if (-not $name) { $name = $m.Description }
    if (-not $name) { $name = "Unknown Mouse" }
    $status = $m.Status
    if (-not $status) { $status = "OK" }
    
    $devices += @{
        Name = $name
        Status = $status
        InstanceId = $m.PNPDeviceID
        Class = if ($isBT) { "Bluetooth Mouse" } else { "Mouse" }
        IsMouse = $true
    }
}
$devices | ConvertTo-Json -Compress
      `;

      // Base64 encode the script (PowerShell requires UTF-16LE encoding for Base64 commands)
      const encodedScript = Buffer.from(psScript, 'utf16le').toString('base64');

      exec(
        `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedScript}`,
        { timeout: 10000 },
        (error, stdout, stderr) => {
          if (error) {
            console.error('Mouse enumeration error:', error.message);
            resolve(this._cachedDevices);
            return;
          }

          try {
            const raw = stdout.trim();
            if (!raw || raw === '') {
              this._cachedDevices = [];
              resolve([]);
              return;
            }
            
            let parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
              // If it's a single object, wrap in array
              parsed = [parsed];
            }

            this._cachedDevices = parsed.map(d => ({
              // Access property handles both dict shapes
              name: d.Name || 'Unknown Mouse',
              status: d.Status === 'OK' ? 'Connected' : d.Status || 'Unknown',
              instanceId: d.InstanceId || '',
              class: d.Class || 'Mouse',
              isMouse: true,
            }));

            // Filter out exact duplicates by name
            const unique = [];
            const seen = new Set();
            for(const dev of this._cachedDevices) {
                if(!seen.has(dev.name)) {
                    seen.add(dev.name);
                    unique.push(dev);
                }
            }
            this._cachedDevices = unique;

            resolve(this._cachedDevices);
          } catch (parseErr) {
            console.error('Failed to parse device list:', parseErr.message, 'Raw:', stdout);
            resolve(this._cachedDevices);
          }
        }
      );
    });
  }

  /**
   * Open Windows Bluetooth & Devices settings page.
   */
  openBluetoothSettings() {
    exec('start ms-settings:bluetooth');
  }
}

module.exports = { BluetoothDeviceManager };
