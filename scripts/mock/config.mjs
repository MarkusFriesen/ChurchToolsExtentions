// Settings of the mock server, from the environment (see ../mock-churchtools.mjs).

export const PORT = Number(process.env.MOCK_PORT || 4000);
export const PUBLIC_URL = (process.env.MOCK_PUBLIC_URL || 'http://localhost:4000').replace(/\/+$/, '');
export const RATE_LIMIT = Number(process.env.MOCK_RATE_LIMIT || 0);
export const SONG_COUNT = Math.max(0, Number(process.env.MOCK_SONG_COUNT ?? 1500));
export const PAGE_DELAY_MS = Number(process.env.MOCK_SONGS_PAGE_DELAY_MS ?? 200);
export const FILE_DELAY_MS = Number(process.env.MOCK_FILE_DELAY_MS ?? 20);
export const FILE_FAIL_RATE = Number(process.env.MOCK_FILE_FAIL_RATE ?? 0);
export const CSRF_TOKEN = 'mock-csrf';
