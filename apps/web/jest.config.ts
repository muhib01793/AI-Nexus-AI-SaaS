import type { Config } from 'jest';
const config: Config = { testEnvironment: 'node', testMatch: ['<rootDir>/src/**/*.test.ts'], transform: { '^.+\\.(t|j)sx?$': 'ts-jest' }, clearMocks: true };
export default config;
