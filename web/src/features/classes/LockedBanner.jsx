// Grubu kuranin Grup Paketi bitti ve grup ucretsiz sinirin (1 grup, 10 uye) disinda: grup salt okunur
export default function LockedBanner({ owner, onRenew }) {
  return (
    <div className="banner" role="status">
      <span>
        {owner
          ? 'Grup Paketin sona erdi. Grup salt okunur: yeni şey eklenemez. Paketi yenile ya da ücretsiz sınıra in (1 grup, 10 üye); her şey kaldığı yerden devam eder.'
          : 'Bu grup şu an salt okunur. Grubu kuran paketi yenileyince teslimler yeniden açılır.'}
      </span>
      {owner && onRenew && (
        <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', minHeight: 32 }} onClick={onRenew}>
          Yenile
        </button>
      )}
    </div>
  );
}
