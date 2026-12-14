import { randomUUID } from 'node:crypto';
import { withLock } from '../db/locked.js';
import { FILE_MAX_PER_REPORT, FILE_QUOTA_PER_CIRCLE, FILE_QUOTA_PER_USER } from '../../domain/ReportFile.js';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const okId = (id) => typeof id === 'string' && UUID_RE.test(id);

const toFile = (r) => ({ id: r.id, reportId: r.report_id, circleId: r.circle_id, userId: r.user_id, path: r.path, name: r.name, mime: r.mime, size: r.size });

// Paylasimlara eklenen dosyalarin kaydi. Dosyanin kendisi depolamada (supabaseStorage); satir silinince
// (paylasim, proje, grup ya da hesap silinince de) bir tetikleyici yolu storage_trash kuyruguna yazar.
/** @returns {import('../../application/ports.js').ReportFileRepository} */
export const makeReportFileRepository = (pool) => ({
  // Sinirlar kilit altinda sayilir: ayni anda gelen yuklemeler sinirlari asamaz.
  // Kilit sirasi hep grup -> kisi (kilitlenme olmasin).
  async add({ reportId, circleId, userId, name, mime, size }) {
    return withLock(pool, `report-files:${circleId}`, async (client) => {
      await client.query('select pg_advisory_xact_lock(hashtext($1))', [`report-files-user:${userId}`]);
      const { rows: rep } = await client.query('select 1 from circle_activity_reports where id = $1 for update', [reportId]);
      if (!rep.length) return { result: 'missing' };
      const { rows } = await client.query(
        `select (select count(*) from circle_report_files where report_id = $1)::int as on_report,
                (select coalesce(sum(size), 0) from circle_report_files where user_id = $2)::bigint as by_user,
                (select coalesce(sum(size), 0) from circle_report_files where circle_id = $3)::bigint as in_circle`,
        [reportId, userId, circleId],
      );
      const c = rows[0];
      if (c.on_report >= FILE_MAX_PER_REPORT) return { result: 'tooMany' };
      if (Number(c.by_user) + size > FILE_QUOTA_PER_USER) return { result: 'userQuota' };
      if (Number(c.in_circle) + size > FILE_QUOTA_PER_CIRCLE) return { result: 'circleQuota' };
      const id = randomUUID();
      const path = `${circleId}/${reportId}/${id}`;
      await client.query(
        `insert into circle_report_files (id, report_id, circle_id, user_id, path, name, mime, size)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [id, reportId, circleId, userId, path, name, mime, size],
      );
      return { result: 'ok', id, path };
    });
  },

  // Bir sayfadaki paylasimlarin dosyalari tek sorguda (paylasim basina en fazla 3)
  async forReports(reportIds) {
    const ids = reportIds.filter(okId);
    if (!ids.length) return [];
    const { rows } = await pool.query(
      `select id, report_id, circle_id, user_id, path, name, mime, size from circle_report_files
        where report_id = any($1::uuid[]) order by created_at`,
      [ids],
    );
    return rows.map(toFile);
  },

  async get(id) {
    if (!okId(id)) return null;
    const { rows } = await pool.query('select id, report_id, circle_id, user_id, path, name, mime, size from circle_report_files where id = $1', [id]);
    return rows[0] ? toFile(rows[0]) : null;
  },

  async remove(id) {
    if (okId(id)) await pool.query('delete from circle_report_files where id = $1', [id]);
  },

  // Depolamadan silinmeyi bekleyen yollar (en eskiler once)
  async trash(limit = 100) {
    const { rows } = await pool.query('select id, path from storage_trash order by id limit $1', [limit]);
    return rows.map((r) => ({ id: Number(r.id), path: r.path }));
  },

  async clearTrash(ids) {
    if (ids.length) await pool.query('delete from storage_trash where id = any($1::bigint[])', [ids]);
  },
});
