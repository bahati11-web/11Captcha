export type SiteType = 'math' | 'pow' | 'invisible' | 'random';
export type Theme = 'light' | 'dark';

export interface Site {
  id: number;
  name: string;
  domain: string;
  site_key: string;
  secret_hint: string;
  type: SiteType;
  difficulty: number;
  lang: string;
  theme: Theme;
  allow_localhost: boolean;
  adaptive: boolean;
  block_automation: boolean;
  token_ttl: number;
  protection: 'standard' | 'strict';
  rate_limit: number;
  created: string;
}

export interface BlockRule {
  id: number;
  rule: string;
  note: string;
  created: string;
}

export interface StatRow {
  day: string;
  kind: string;
  n: number;
}

export interface Me {
  email: string;
  created: string;
  sites: number;
}

export interface Migration {
  version: string;
  applied_at: string;
}

export interface SystemInfo {
  version: string;
  node: string;
  host: string;
  uptime: number;
  registration: boolean;
  migrations: Migration[];
  pending_migrations: string[];
  backup: { interval_hours: number; keep: number };
}

export interface Backup {
  name: string;
  size: number;
  created: string;
}

export interface LangInfo {
  code: string;
  name: string;
}

export const KINDS = ['challenge', 'solve', 'fail', 'verify', 'reject', 'blocked'] as const;
export const SITE_TYPES: SiteType[] = ['math', 'pow', 'invisible', 'random'];
export const PAGES = ['overview', 'websites', 'keys', 'settings', 'analytics', 'security', 'languages', 'system'] as const;
export type Page = (typeof PAGES)[number];

export interface WidgetInstance {
  destroy(): void;
}

declare global {
  interface Window {
    Captcha11?: { render(el: HTMLElement, o: { siteKey: string; server?: string }): WidgetInstance };
  }
}
