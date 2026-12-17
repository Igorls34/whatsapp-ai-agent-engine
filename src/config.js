export function loadEnv() {
  return {
    host: process.env.AGENT_HOST || '127.0.0.1',
    port: Number(process.env.AGENT_PORT || 4100),
    opencodeUrl: process.env.OPENCODE_URL || 'http://127.0.0.1:4096',
    opencodePassword: process.env.OPENCODE_SERVER_PASSWORD || '',
    opencodeUsername: process.env.OPENCODE_SERVER_USERNAME || 'opencode',
    opencodeModel: process.env.OPENCODE_MODEL || 'opencode/big-pickle',
  };
}
