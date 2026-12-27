import { handle } from '../server/api.js';
import { makeDeps } from '../server/deps.js';

let deps;
export default {
  async fetch(request) {
    try {
      deps ||= makeDeps();
      // vercel.json sends every /api address here and passes the original one along in "p".
      const url = new URL(request.url);
      if (url.searchParams.has('p')) {
        url.pathname = `/api/${url.searchParams.get('p')}`;
        url.searchParams.delete('p');
        request = new Request(url, request);
      }
      return await handle(request, deps);
    } catch (e) {
      console.error(e);
      return Response.json({ error: 'something went wrong' }, { status: 500 });
    }
  },
};
