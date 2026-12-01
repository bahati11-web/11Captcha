export interface VerifyOptions {
  server: string;
  secret: string;
  token: string | undefined;
  remoteip?: string;
  expectedHostname?: string;
  timeout?: number;
  fetch?: typeof fetch;
}

export interface VerifyResult {
  success: boolean;
  challenge_ts?: string;
  hostname?: string;
  'error-codes'?: string[];
}

export interface ClientDefaults {
  server: string;
  secret: string;
  expectedHostname?: string;
  timeout?: number;
}

export interface MiddlewareOptions {
  server: string;
  secret: string;
  field?: string;
  header?: string;
  remoteip?: boolean;
  expectedHostname?: string;
  onFail?: (req: any, res: any, result: VerifyResult) => void;
}

export interface ProtectOptions {
  server: string;
  secret: string;
  field?: string;
  header?: string;
  remoteip?: (request: Request) => string | undefined;
  expectedHostname?: string;
}

export function verify(options: VerifyOptions): Promise<boolean>;
export function verifyDetailed(options: VerifyOptions): Promise<VerifyResult>;
export function createClient(defaults: ClientDefaults): {
  verify(token: string | undefined, extra?: Partial<VerifyOptions>): Promise<boolean>;
  verifyDetailed(token: string | undefined, extra?: Partial<VerifyOptions>): Promise<VerifyResult>;
};
export function middleware(options: MiddlewareOptions): (req: any, res: any, next: () => void) => Promise<void>;
export function protect<H extends (request: Request, ...rest: any[]) => any>(options: ProtectOptions, handler: H): (request: Request, ...rest: any[]) => Promise<Response>;
