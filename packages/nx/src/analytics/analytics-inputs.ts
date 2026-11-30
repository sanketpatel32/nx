import { isCI } from '../utils/is-ci';
import { getCurrentMachineId } from '../utils/machine-id-cache';
import {
  detectPackageManager,
  getPackageManagerVersion,
} from '../utils/package-manager';

/**
 * The analytics inputs read by starting a process. None depends on nx.json, so
 * the host can resolve them once for workers that read a newer nx.json.
 */
export interface AnalyticsInputs {
  packageManager: { name: string; version: string };
  machineId: string | undefined;
}

/**
 * Set by the host for a traced plugin worker. A process the worker starts
 * marks its calls as reading the whole environment, so the worker reads these
 * instead.
 */
export const ANALYTICS_INPUTS_ENV = 'NX_PLUGIN_WORKER_ANALYTICS_INPUTS';

export async function resolveAnalyticsInputs(): Promise<AnalyticsInputs> {
  const name = detectPackageManager();
  return {
    packageManager: { name, version: getPackageManagerVersion(name) },
    machineId: isCI() ? undefined : await getCurrentMachineId(),
  };
}

/**
 * In a traced worker, the host's inputs or none, because resolving them here
 * starts processes. Elsewhere, this process's own.
 */
export async function analyticsInputs(): Promise<AnalyticsInputs | null> {
  if (!process.env.FSTRACE_OUT) {
    return resolveAnalyticsInputs();
  }
  try {
    return JSON.parse(process.env[ANALYTICS_INPUTS_ENV] ?? 'null');
  } catch {
    return null;
  }
}
