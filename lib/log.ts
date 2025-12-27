import { appendFile } from 'fs/promises';
import path from 'path';

const LOG_PATH = path.resolve(process.cwd(), 'debate_logs.jsonl');

export async function appendLog(entry: Record<string, any>) {
  try {
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
    await appendFile(LOG_PATH, line, { encoding: 'utf8' });
  } catch (err) {
    // best-effort logging; don't throw
    // eslint-disable-next-line no-console
    console.error('Failed to append log:', err);
  }
}

export async function recordTelemetry(data: {
  model: string;
  mode: string;
  success: boolean;
  latencyMs?: number;
  error?: string;
  promptLength?: number;
  responseLength?: number;
}) {
  await appendLog({ type: 'telemetry', ...data });
}
