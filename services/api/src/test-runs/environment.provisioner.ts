export interface TestEnvironment {
  runId: string;
  workdir: string;
  databaseUrl: string;
  apiPort: number;
  webPort: number;
}

export interface EnvironmentProvisioner {
  /** Rejects when the environment cannot be built. */
  create(runId: string, ref: string): Promise<TestEnvironment>;
  /** Idempotent. */
  destroy(env: TestEnvironment): Promise<void>;
}

export const ENVIRONMENT_PROVISIONER = Symbol('ENVIRONMENT_PROVISIONER');
