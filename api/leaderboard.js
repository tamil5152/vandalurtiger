import { handleLeaderboard } from './_lib/handlers.js';
import { wrap } from './_lib/vercel.js';

export default wrap(handleLeaderboard, { cache: true });
