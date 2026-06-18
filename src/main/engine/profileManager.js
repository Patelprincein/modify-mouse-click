/**
 * Profile Manager
 * Saves and loads mouse button remapping profiles as JSON files.
 */

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class ProfileManager {
  constructor() {
    this.profileDir = path.join(app.getPath('userData'), 'profiles');
    this.configPath = path.join(app.getPath('userData'), 'config.json');

    // Ensure profile directory exists
    if (!fs.existsSync(this.profileDir)) {
      fs.mkdirSync(this.profileDir, { recursive: true });
    }

    // Create default profile if none exists
    if (this.listProfiles().length === 0) {
      this.saveProfile('Default', {});
      this.setActiveProfile('Default');
    }
  }

  /**
   * List all saved profile names.
   */
  listProfiles() {
    try {
      const files = fs.readdirSync(this.profileDir);
      return files
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace('.json', ''));
    } catch {
      return [];
    }
  }

  /**
   * Load a profile by name.
   * @returns {{ name: string, mappings: Object } | null}
   */
  loadProfile(name) {
    const filePath = path.join(this.profileDir, `${name}.json`);
    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return { name, mappings: data.mappings || {} };
    } catch {
      return null;
    }
  }

  /**
   * Save a profile.
   * @param {string} name
   * @param {Object} mappings - e.g. { LEFT: { type: 'mouse', button: 'RIGHT' } }
   */
  saveProfile(name, mappings) {
    const filePath = path.join(this.profileDir, `${name}.json`);
    const data = {
      name,
      mappings: mappings || {},
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return { success: true };
  }

  /**
   * Delete a profile.
   */
  deleteProfile(name) {
    if (name === 'Default') return { success: false, error: 'Cannot delete Default profile' };
    const filePath = path.join(this.profileDir, `${name}.json`);
    try {
      fs.unlinkSync(filePath);
      // If deleted profile was active, revert to Default
      if (this.getActiveProfile() === name) {
        this.setActiveProfile('Default');
      }
      return { success: true };
    } catch {
      return { success: false, error: 'Profile not found' };
    }
  }

  /**
   * Get the currently active profile name.
   */
  getActiveProfile() {
    try {
      const config = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
      return config.activeProfile || 'Default';
    } catch {
      return 'Default';
    }
  }

  /**
   * Set the active profile.
   */
  setActiveProfile(name) {
    let config = {};
    try {
      config = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
    } catch {
      // Start fresh
    }
    config.activeProfile = name;
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2), 'utf8');
  }
}

module.exports = { ProfileManager };
