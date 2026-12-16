// Android以外ではヘルスコネクトは使えない
import type { RunRecord } from './common';

export const available = false;
export async function requestHealthPermission() {
  return false;
}
export async function readRuns(_since: Date, _anchor: string | null): Promise<{ runs: RunRecord[]; anchor: string | null }> {
  return { runs: [], anchor: null };
}
export async function readRestingHr(): Promise<number | null> {
  return null;
}
