import express, { Router } from 'express';
import { FILE_MAX_BYTES } from '../../domain/ReportFile.js';

// Kucuk cember (oturum ister)
export const makeCircleRoutes = ({ circle, activities, limit, limits }) => {
  const r = Router();
  const ok = (res) => res.json({ ok: true });

  // Kisi birden fazla arkadas grubunda olabilir. circleId verilmezse en eski grubu (eski istemciler).
  r.get('/', async (req, res) => res.json(await circle.get(req.userId, req.query.circleId)));
  r.get('/groups', async (req, res) => res.json(await circle.groups(req.userId)));
  r.post('/', limits.circleWrite, async (req, res) => res.status(201).json(await circle.create(req.userId, req.body)));
  r.post('/invites', limits.invite, async (req, res) => res.status(201).json(await circle.newInvite(req.userId, req.body)));
  r.get('/invites/:code', limit, limits.inviteTry, async (req, res) => res.json(await circle.invitePreview(req.params.code)));
  r.post('/join', limit, limits.inviteTry, async (req, res) => res.json({ ok: true, ...(await circle.join(req.userId, req.body)) }));
  r.post('/support', limits.support, async (req, res) => ok(res, await circle.support(req.userId, req.body)));
  r.get('/avatars/:id', async (req, res) => {
    // Tarayici onbellegi oturuma bakmaz; istemci fotografi ozetine gore bellekte tutar
    res.set('Cache-Control', 'no-store');
    res.json(await circle.avatar(req.userId, req.params.id));
  });
  r.get('/news', async (req, res) => res.json(await circle.news(req.userId)));
  r.post('/poke', limits.poke, async (req, res) => ok(res, await circle.poke(req.userId, req.body)));
  r.get('/pokes', async (req, res) => res.json(await circle.recentPokes(req.userId)));
  r.delete('/pokes', limits.pokeHide, async (req, res) => ok(res, await circle.hidePokes(req.userId)));
  r.delete('/pokes/:id', limits.pokeHide, async (req, res) => ok(res, await circle.hidePoke(req.userId, req.params.id)));
  r.post('/pokes/seen', async (req, res) => ok(res, await circle.seePokes(req.userId)));
  // Ortak calisma alani
  const act = activities;
  // ?classId=... ile sinifin dersleri, ?circleId=... ile tek arkadas grubu; ikisi de yoksa butun arkadas gruplari
  r.get('/activities', async (req, res) => res.json(await act.list(req.userId, { classId: req.query.classId ?? null, circleId: req.query.circleId ?? null })));
  r.post('/activities', limits.circleWrite, async (req, res) => res.status(201).json(await act.create(req.userId, req.body)));
  // Gelisim > Grup gelisimi: ?period=week|month|year&project=...
  r.get('/contributions', async (req, res) => res.json(await act.contributions(req.userId, { period: req.query.period, projectId: req.query.project ?? null })));
  r.get('/todos/mine', async (req, res) => res.json(await act.myTodos(req.userId)));
  r.get('/activities/:id', async (req, res) => res.json(await act.get(req.userId, req.params.id)));
  r.patch('/activities/:id', limits.circleWrite, async (req, res) => ok(res, await act.update(req.userId, req.params.id, req.body)));
  r.delete('/activities/:id', limits.circleWrite, async (req, res) => ok(res, await act.remove(req.userId, req.params.id)));
  r.put('/activities/:id/roles/:uid', limits.projectRole, async (req, res) => ok(res, await act.setRole(req.userId, req.params.id, req.params.uid, req.body)));
  r.post('/activities/:id/todos', limits.circleWrite, async (req, res) => res.status(201).json(await act.addTodo(req.userId, req.params.id, req.body)));
  r.put('/activities/:id/todos/:tid/assignee', limits.projectAssign, async (req, res) =>
    ok(res, await act.assignTodo(req.userId, req.params.id, req.params.tid, req.body)),
  );
  r.post('/activities/:id/todos/:tid/remind', limits.remind, async (req, res) => res.json(await act.remind(req.userId, req.params.id, req.params.tid)));
  r.put('/activities/:id/todos/:tid', limits.circleWrite, async (req, res) => ok(res, await act.editTodo(req.userId, req.params.id, req.params.tid, req.body)));
  r.delete('/activities/:id/todos/:tid', limits.circleWrite, async (req, res) => ok(res, await act.removeTodo(req.userId, req.params.id, req.params.tid)));
  r.get('/activities/:id/reports', async (req, res) => res.json(await act.findReports(req.userId, req.params.id, req.query)));
  r.post('/activities/:id/reports', limits.reportCreate, async (req, res) => res.status(201).json(await act.report(req.userId, req.params.id, req.body)));
  r.patch('/activities/:id/reports/:rid', limits.reportCreate, async (req, res) => ok(res, await act.editReport(req.userId, req.params.id, req.params.rid, req.body)));
  r.put('/activities/:id/reports/:rid/topic', limits.circleWrite, async (req, res) => ok(res, await act.setReportTopic(req.userId, req.params.id, req.params.rid, req.body)));
  r.delete('/activities/:id/reports/:rid', limits.circleWrite, async (req, res) => res.json({ ok: true, ...(await act.removeReport(req.userId, req.params.id, req.params.rid)) }));
  r.get('/activities/:id/reports/:rid/photo', async (req, res) => {
    // Tarayici onbellegi oturuma bakmaz: ayni cihazda hesap degisirse fotograf baskasina gitmesin (istemci bellekte tutar)
    res.set('Cache-Control', 'no-store');
    res.json(await act.photo(req.userId, req.params.id, req.params.rid));
  });
  // Paylasima dosya: govde dosyanin kendisi (her tur ham okunur, tur icerikten bulunur), ad X-File-Name basliginda
  const fileBody = express.raw({ type: () => true, limit: FILE_MAX_BYTES });
  const fileName = (req) => {
    try {
      return decodeURIComponent(req.get('X-File-Name') ?? '');
    } catch {
      return '';
    }
  };
  r.post('/activities/:id/reports/:rid/files', limits.fileUpload, fileBody, async (req, res) =>
    res.status(201).json(await act.addFile(req.userId, req.params.id, req.params.rid, { name: fileName(req), bytes: req.body })),
  );
  r.delete('/activities/:id/reports/:rid/files/:fid', limits.circleWrite, async (req, res) =>
    ok(res, await act.removeFile(req.userId, req.params.id, req.params.rid, req.params.fid)),
  );
  r.get('/activities/:id/reports/:rid/files/:fid', limits.fileOpen, async (req, res) => {
    res.set('Cache-Control', 'no-store'); // imzali baglanti kisa omurlu; onbellege girmesin
    res.json(await act.fileUrl(req.userId, req.params.id, req.params.rid, req.params.fid));
  });
  r.patch('/', limits.circleWrite, async (req, res) => ok(res, await circle.rename(req.userId, req.body)));
  r.patch('/me', limits.circleWrite, async (req, res) => ok(res, await circle.updateMe(req.userId, req.body)));
  r.delete('/me', limits.circleWrite, async (req, res) => ok(res, await circle.leave(req.userId, req.query.circleId)));

  return r;
};
