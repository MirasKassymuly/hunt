const SETTINGS_KEY = 'hunt_settings_v1';

export interface UserSettings {
  screenShake: boolean;
  damageNumbers: boolean;
  ambientMusic: boolean;
}

const DEFAULT_SETTINGS: UserSettings = {
  screenShake: true,
  damageNumbers: true,
  ambientMusic: true,
};

class SettingsManager {
  private state: UserSettings;

  constructor() {
    this.state = this.load();
  }

  public get current(): Readonly<UserSettings> {
    return this.state;
  }

  public toggleScreenShake(): boolean {
    this.state.screenShake = !this.state.screenShake;
    this.persist();
    return this.state.screenShake;
  }

  public toggleDamageNumbers(): boolean {
    this.state.damageNumbers = !this.state.damageNumbers;
    this.persist();
    return this.state.damageNumbers;
  }

  public toggleAmbientMusic(): boolean {
    this.state.ambientMusic = !this.state.ambientMusic;
    this.persist();
    return this.state.ambientMusic;
  }

  private load(): UserSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<UserSettings>;
      return {
        screenShake: typeof parsed.screenShake === 'boolean' ? parsed.screenShake : true,
        damageNumbers: typeof parsed.damageNumbers === 'boolean' ? parsed.damageNumbers : true,
        ambientMusic: typeof parsed.ambientMusic === 'boolean' ? parsed.ambientMusic : true,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage errors
    }
  }
}

export const userSettings = new SettingsManager();
