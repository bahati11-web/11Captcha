export interface RenderOptions {
  siteKey: string;
  server: string;
  lang?: string;
  theme?: 'light' | 'dark';
  size?: 'normal' | 'compact';
  fieldName?: string;
  onSuccess?: (token: string) => void;
  onError?: (code: string) => void;
}

export interface WidgetInstance {
  reset(): Promise<void>;
  execute(): Promise<string>;
  getToken(): string;
  destroy(): void;
}

export function load(server: string): Promise<{ render(el: HTMLElement, o: Omit<RenderOptions, 'server'> & { server?: string }): WidgetInstance }>;
export function render(element: HTMLElement, options: RenderOptions): Promise<WidgetInstance>;
