import { Injectable } from '@nestjs/common';
import {
  SETTING_DEFAULTS,
  SETTING_SCHEMAS,
  isSettingKey,
  type SettingKey,
  type SettingValue,
  type Settings,
} from '@isupport/shared';
import { logger } from '../../common/logging/logger.js';
import { SettingsRepository } from './settings.repository.js';

/** Reads settings with defaults; the in-process cache is dropped on every write (R-02 single process). */
@Injectable()
export class SettingsService {
  private cache: Settings | undefined;

  constructor(private readonly repo: SettingsRepository) {}

  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    return (await this.all())[key];
  }

  async all(): Promise<Settings> {
    if (!this.cache) {
      const settings: Settings = structuredClone(SETTING_DEFAULTS);
      for (const row of await this.repo.findAll()) {
        if (!isSettingKey(row.key)) continue;
        const parsed = SETTING_SCHEMAS[row.key].safeParse(row.value);
        if (parsed.success) {
          (settings as Record<SettingKey, unknown>)[row.key] = parsed.data;
        } else {
          logger.warn('ignoring invalid stored setting; using the default', { key: row.key });
        }
      }
      this.cache = settings;
    }
    return this.cache;
  }

  /** Call after a committed write (the controller writes and audits in one transaction, T063). */
  invalidate(): void {
    this.cache = undefined;
  }
}
