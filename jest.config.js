module.exports = {
    verbose: true,
    roots: [
        '<rootDir>/test'
    ],
    testRegex: '(/__tests__/.*|(\\.|/)(test))\\.tsx?$',
    transform: {
        '^.+\\.tsx?$': ['ts-jest', {diagnostics: false}],
        '^.+\\.js$': ['ts-jest', {diagnostics: false}]
    },
    transformIgnorePatterns: ['/node_modules/(?!@noble)'],
    testMatch: null,
    testEnvironment: 'node',
}
