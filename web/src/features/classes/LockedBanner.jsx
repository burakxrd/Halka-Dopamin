// Ogretmenin Sinif Paketi bittiginde: sinif salt okunur
export default function LockedBanner({ teacher, onRenew }) {
  return (
    <div className="banner" role="status">
      <span>
        {teacher
          ? 'Sınıf Paketin sona erdi. Sınıf salt okunur: yeni ders, ödev ve teslim eklenemez. Paketi yenileyince her şey kaldığı yerden devam eder.'
          : 'Bu sınıf şu an salt okunur. Öğretmenin paketi yenileyince ödev teslimi yeniden açılır.'}
      </span>
      {teacher && onRenew && (
        <button className="nav-btn" style={{ fontSize: 15, minHeight: 32 }} onClick={onRenew}>
          Yenile
        </button>
      )}
    </div>
  );
}
