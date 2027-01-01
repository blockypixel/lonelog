// A zone ahead of UTC, so a test sees when code uses the UTC date for "today".
process.env.TZ = "Australia/Brisbane";

module.exports = {
	preset: 'ts-jest',
	testEnvironment: 'node',
	modulePathIgnorePatterns: ['<rootDir>/node_modules/', '<rootDir>/dist/'],
};
