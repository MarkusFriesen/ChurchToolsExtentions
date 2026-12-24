// Songs and their files:
//   GET    /api/permissions/global            view + edit songcategory (user "viewer": view only)
//   GET    /api/songs?page=&limit=            all songs (paginated, like ChurchTools)
//   GET    /api/songs/{id}                    one song
//   GET    /api/files/song_arrangement/{id}   files of an arrangement (with file ids)
//   POST   /api/files/song_arrangement/{id}   multipart upload (field files[]), needs CSRF-Token
//   DELETE /api/files/{id}                    delete a file, needs CSRF-Token

import { FILE_DELAY_MS, FILE_FAIL_RATE, PAGE_DELAY_MS } from '../config.mjs';
import { dbArrById, dbFiles, dbSongById, dbSongs, deletedFiles } from '../database.mjs';
import { isoSeconds } from '../dates.mjs';
import { readBody, redirect, sendJson, sleep, unauthorized } from '../http.mjs';
import { contentOf, ctFile, songJson } from '../songJson.mjs';
import { canEdit, csrfOk, getSession, isAuthed } from '../users.mjs';

let nextUploadId = 900000000;

const csrfInvalid = (res) =>
  sendJson(res, 401, { message: 'CSRF-Token is invalid', translatedMessage: 'CSRF-Token ist ungültig' });

const NO_EDIT_RIGHT = { message: 'Keine Berechtigung (edit songcategory)' };

/** Downloads of generated and uploaded files (the agenda songs' files are served by downloads.mjs). */
async function downloadFile({ req, res, url }) {
  const id = Number(url.searchParams.get('id'));
  const f = dbFiles.get(id);
  if (!f || (f.kind === 'original' && f.version === 1 && !deletedFiles.has(id))) return;
  if (!isAuthed(req)) {
    return redirect(res, '/?q=login');
  }
  if (deletedFiles.has(id)) return sendJson(res, 404, { message: 'File not found' });
  await sleep(FILE_DELAY_MS);
  if (FILE_FAIL_RATE > 0 && Math.random() < FILE_FAIL_RATE) {
    return sendJson(res, 503, { message: 'Service unavailable (mock)' });
  }
  const { body, type } = contentOf(f);
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length });
  return res.end(body);
}

function permissions(res, session) {
  // like ChurchTools: lists of song category ids (only the keys the app reads)
  const categories = [...new Set(dbSongs.map((s) => s.category.id))].sort((a, b) => a - b);
  return sendJson(res, 200, {
    data: {
      churchservice: {
        'view songcategory': categories,
        'edit songcategory': canEdit(session) ? categories : [],
        'view song statistics': false,
      },
    },
  });
}

async function listSongs(res, params) {
  const limit = Math.min(200, Math.max(1, Number(params.get('limit')) || 10));
  const page = Math.max(1, Number(params.get('page')) || 1);
  await sleep(PAGE_DELAY_MS);
  const total = dbSongs.length;
  const data = dbSongs.slice((page - 1) * limit, page * limit).map(songJson);
  const lastPage = Math.max(1, Math.ceil(total / limit));
  return sendJson(res, 200, {
    data,
    meta: { count: data.length, all: total, pagination: { total, limit, current: page, lastPage } },
  });
}

async function uploadFiles({ req, res }, entry) {
  const body = await readBody(req, 25 * 1024 * 1024);
  if (!body) return sendJson(res, 400, { message: 'Upload failed' });
  let form;
  try {
    form = await new Response(body, {
      headers: { 'content-type': String(req.headers['content-type'] || '') },
    }).formData();
  } catch {
    return sendJson(res, 400, { message: 'validation.domainfiles' });
  }
  const uploads = form.getAll('files[]').filter((v) => typeof v === 'object' && v !== null && 'arrayBuffer' in v);
  if (uploads.length === 0) return sendJson(res, 400, { message: 'validation.domainfiles' });
  const created = [];
  for (const upload of uploads) {
    const now = isoSeconds(Date.now());
    const f = {
      id: nextUploadId++,
      name: upload.name || 'upload',
      songId: entry.song.id,
      arrangementId: entry.arr.id,
      kind: 'upload',
      createdDate: now,
      modifiedDate: now,
      version: 1,
      content: Buffer.from(await upload.arrayBuffer()),
    };
    dbFiles.set(f.id, f);
    entry.arr.fileIds.push(f.id); // like ChurchTools: an upload with an existing name adds a second file
    created.push(ctFile(f));
  }
  return sendJson(res, 200, { data: created, meta: { count: created.length } });
}

function deleteFile(res, id) {
  const f = dbFiles.get(id);
  if (!f || deletedFiles.has(id)) return sendJson(res, 404, { message: 'File not found' });
  deletedFiles.add(id);
  const arr = dbArrById.get(f.arrangementId)?.arr;
  if (arr) arr.fileIds = arr.fileIds.filter((fid) => fid !== id);
  res.writeHead(204);
  return res.end();
}

export async function songRoutes(request) {
  const { req, res, url, path, method } = request;
  if (path === '/' && method === 'GET' && url.searchParams.get('q') === 'public/filedownload')
    return downloadFile(request);

  const isPermissions = path === '/api/permissions/global';
  if (!/^\/api\/(songs(\/|$)|files\/)/.test(path) && !isPermissions) return;
  const session = getSession(req);
  if (!session?.authenticated) {
    if (!isPermissions || method !== 'GET') return unauthorized(res);
    // like ChurchTools: without a login this is no 401 but the (empty) rights of the anonymous user
    const none = { 'view songcategory': [], 'edit songcategory': [], 'view song statistics': false };
    return sendJson(res, 200, { data: { churchservice: none } });
  }
  if (isPermissions && method === 'GET') return permissions(res, session);
  if (path === '/api/songs' && method === 'GET') return listSongs(res, url.searchParams);

  const songId = path.match(/^\/api\/songs\/(\d+)$/)?.[1];
  if (songId && method === 'GET') {
    const song = dbSongById.get(Number(songId));
    return song ? sendJson(res, 200, { data: songJson(song) }) : sendJson(res, 404, { message: 'Song not found' });
  }

  const arrangementId = path.match(/^\/api\/files\/song_arrangement\/(\d+)$/)?.[1];
  const entry = arrangementId && dbArrById.get(Number(arrangementId));
  if (arrangementId && !entry) return sendJson(res, 404, { message: 'Arrangement not found' });
  if (entry && method === 'GET') {
    return sendJson(res, 200, { data: entry.arr.fileIds.map((fid) => ctFile(dbFiles.get(fid))) });
  }

  const fileToDelete = method === 'DELETE' && path.match(/^\/api\/files\/(\d+)$/)?.[1];
  const upload = entry && method === 'POST';
  if (!upload && !fileToDelete) return sendJson(res, 404, { message: 'Not found' });
  if (!csrfOk(req)) return csrfInvalid(res);
  if (!canEdit(session)) return sendJson(res, 403, NO_EDIT_RIGHT);
  return upload ? uploadFiles(request, entry) : deleteFile(res, Number(fileToDelete));
}
