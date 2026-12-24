// The rest of the API, for users who are logged in: events, agendas and their export.

import { agendaSongs, makeAgenda } from '../agenda.mjs';
import { PUBLIC_URL } from '../config.mjs';
import { ALL_EVENTS, EVENTS_BY_ID, hasAgenda } from '../events.mjs';
import { readJson, sendJson, unauthorized } from '../http.mjs';
import { PERSONS, csrfOk, getSession } from '../users.mjs';

export async function eventRoutes({ req, res, url, path, method }) {
  if (!path.startsWith('/api/')) return;
  const session = getSession(req);
  if (!session || !session.authenticated) {
    // like ChurchTools: whoami answers 200 with the anonymous person
    if (path === '/api/whoami' && method === 'GET')
      return sendJson(res, 200, { data: { id: -1, firstName: '', lastName: '' } });
    return unauthorized(res);
  }

  if (path === '/api/whoami' && method === 'GET') return sendJson(res, 200, { data: PERSONS[session.personId] });

  if (path === '/api/events' && method === 'GET') {
    return listEvents(res, url.searchParams);
  }

  const single = path.match(/^\/api\/events\/(\d+)$/);
  if (single && method === 'GET') {
    const event = EVENTS_BY_ID.get(Number(single[1]));
    return event ? sendJson(res, 200, { data: event }) : sendJson(res, 404, { message: 'Event not found' });
  }

  // --- agenda export (SongBeamer) ---------------------------------------------
  const exp = path.match(/^\/api\/agendas\/(\d+)\/export$/);
  if (exp && method === 'POST') {
    if (!csrfOk(req)) return sendJson(res, 403, { message: 'CSRF-Token invalid' });
    const event = EVENTS_BY_ID.get(Number(exp[1])); // agenda id == event id in this mock
    if (!event || !hasAgenda(event)) return sendJson(res, 404, { message: 'Agenda not found' });
    const target = url.searchParams.get('target');
    if (target !== 'SONG_BEAMER') return sendJson(res, 400, { message: `Unsupported export target ${target}` });
    await readJson(req); // options (appendArrangement, exportSongs, withCategory) are ignored
    return sendJson(res, 200, {
      data: { url: `${PUBLIC_URL}/?q=public/agendaexport&id=${event.id}&target=SONG_BEAMER` },
    });
  }

  const m = path.match(/^\/api\/events\/(\d+)\/agenda(\/songs)?$/);
  if (m && method === 'GET') {
    const event = EVENTS_BY_ID.get(Number(m[1]));
    if (!event) return sendJson(res, 404, { message: 'Event not found' });
    if (!hasAgenda(event)) return sendJson(res, 404, { message: 'Agenda not found' });
    return sendJson(res, 200, { data: m[2] ? agendaSongs(event) : makeAgenda(event) });
  }
}

function listEvents(res, params) {
  const from = params.get('from');
  const to = params.get('to');
  const limit = Math.min(500, Math.max(1, Number(params.get('limit')) || 10));
  const page = Math.max(1, Number(params.get('page')) || 1);
  const backward = params.get('direction') === 'backward';
  // like ChurchTools: with `direction` the result is paged and `to` is ignored
  const directional = params.has('direction');
  let list = ALL_EVENTS.filter((e) => {
    const d = e.startDate.slice(0, 10);
    return (!from || d >= from) && (!to || directional || d <= to);
  });
  if (params.get('include') !== 'eventServices') list = list.map((e) => ({ ...e, eventServices: undefined }));
  if (backward) list = [...list].reverse();
  const total = list.length;
  const lastPage = Math.max(1, Math.ceil(total / limit));
  const data = list.slice((page - 1) * limit, page * limit);
  return sendJson(res, 200, { data, meta: { count: total, pagination: { total, limit, current: page, lastPage } } });
}
