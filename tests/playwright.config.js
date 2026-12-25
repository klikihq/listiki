// GitHub's machines are slower, so tests get more time there. They are never retried: a flaky test should be seen.
const ci = Boolean(process.env.CI);
export default { testDir: './e2e', fullyParallel: true, workers: ci ? 2 : 4, timeout: ci ? 45000 : 15000, forbidOnly: ci, expect: { timeout: ci ? 15000 : 5000 } };
