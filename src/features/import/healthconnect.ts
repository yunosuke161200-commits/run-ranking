// Android以外ではヘルスコネクトは使えない
import type { RunRecord } from './common';

export const available = false;
export async function requestHealthPermission() {
  return false;
}
export async function readRuns(_since: Date): Promise<RunRecord[]> {
  return [];
}
export async function readRestingHr(): Promise<number | null> {
  return null;
}
