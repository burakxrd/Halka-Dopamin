import { Link } from 'react-router-dom';
import { paymentsApi } from '../../core/api.js';
import { useQuery } from '../../core/useQuery.js';
import { GlassCard } from '../../ui/glass.jsx';
import { ServiceIcon } from './ServiceIcon.jsx';
import { leftText, monthlyTotal, tl } from './paymentData.js';

// Bugun kutusu: siradaki odeme ve aylik toplam. Dokununca tam sayfa acilir. Tek istek, yoklama yok.
export function PaymentBlock({ wide }) {
  const { data } = useQuery('payments', paymentsApi.list);
  const list = data?.payments;
  const next = list?.[0];
  return (
    <GlassCard as={Link} to="/odemeler" className={`blk ${wide ? 'blk-row' : ''}`}>
      {next ? <ServiceIcon service={next.service} kind={next.kind} name={next.name} /> : <span className="ic-box" style={{ '--c': '#7c6cff', fontWeight: 600 }}>₺</span>}
      <span style={{ minWidth: 0, flex: 1 }}>
        <span className="blk-strong" style={{ display: 'block' }}>
          {next ? next.name : 'Düzenli ödemeler'}
        </span>
        <span className="blk-sub clamp-2">
          {!list ? 'Yükleniyor…' : next ? `${tl(next.amount)} · ${leftText(next.daysLeft)}` : 'Kira, fatura, abonelik… ekle, gününde haber verelim'}
        </span>
      </span>
      {list?.length > 0 && (
        <span style={{ textAlign: 'right' }}>
          <span className="blk-sub" style={{ display: 'block' }}>Bu ay</span>
          <span className="blk-strong">{tl(monthlyTotal(list))}</span>
        </span>
      )}
    </GlassCard>
  );
}
