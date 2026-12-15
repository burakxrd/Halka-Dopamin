import { Link } from 'react-router-dom';
import { useAuth } from '../../core/AuthContext.jsx';
import { Sf } from '../../ui/sf.jsx';
import { dayTitle } from '../habits/habitMeta.js';

const SIDE_DAYS = 3; // seritte bugunun iki yanindaki gun sayisi
const EDITABLE_DAYS_BACK = 2; // sunucudaki sinirla ayni (habitUseCases.js)

const at = (day, offset) => {
  const d = new Date(`${day}T12:00`);
  d.setDate(d.getDate() + offset);
  return d;
};

// Selam telefonun saatine gore: 12:00'ye kadar Günaydın, 20:00'ye kadar Merhaba, sonra İyi Akşamlar.
// Sayfa duzenli yenilendigi icin saat gelince kendiliginden degisir.
const greeting = (hour = new Date().getHours()) => (hour < 12 ? 'Günaydın' : hour < 20 ? 'Merhaba' : 'İyi Akşamlar');

// Bugun'un ust kismi: solda profil fotografi, yaninda tarih ve selam, sagda dugmeler
export function TodayHead({ day, onDate, children }) {
  const { user } = useAuth();
  const hello = `${greeting()}, ${user.name.trim().split(/\s+/)[0]}`;
  return (
    <div className="today-head">
      <Link to="/profil" className="today-photo" aria-label="Profil">
        {user.avatar ? <img src={user.avatar} alt="" /> : user.name.charAt(0).toLocaleUpperCase('tr-TR')}
      </Link>
      <div className="today-hello">
        {day ? (
          <button className="today-date" onClick={onDate}>
            {dayTitle(day)}
            <Sf name="chevron.down" size={13} stroke={2.6} />
          </button>
        ) : (
          <span className="today-date">&nbsp;</span>
        )}
        <h1 className={hello.length > 19 ? 'long' : ''}>{hello}</h1>
      </div>
      {children}
    </div>
  );
}

// Gun seridi: bugun ortada. Son iki gune dokununca o gun acilir, daha eskisinde haftanin ozeti;
// gelecek gunler yalnizca gorunur. today yoksa (ilk yukleme) ayni boyda bos serit.
export function DayStrip({ today, selected, onPick, onWeek }) {
  return (
    <div className="day-strip">
      {Array.from({ length: SIDE_DAYS * 2 + 1 }, (_, i) => {
        const offset = i - SIDE_DAYS;
        if (!today) return <span key={offset} className="day-pill" />;
        const d = at(today, offset);
        const day = d.toLocaleDateString('en-CA');
        const label = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
        return (
          <button
            key={offset}
            className={`day-pill ${offset === 0 ? 'is-today' : ''}`}
            disabled={offset > 0}
            aria-current={day === selected ? 'date' : undefined}
            aria-label={offset === 0 ? `Bugün, ${label}` : label}
            onClick={() => (offset < -EDITABLE_DAYS_BACK ? onWeek() : onPick(offset === 0 ? null : day))}
          >
            <span>{d.toLocaleDateString('tr-TR', { weekday: 'short' })}</span>
            <b>{d.getDate()}</b>
          </button>
        );
      })}
    </div>
  );
}
