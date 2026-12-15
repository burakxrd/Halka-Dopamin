import { useLayoutEffect, useRef } from 'react';

// Yazdikca uzayan tek paragraflik metin kutusu: uzun fikir tek satira sigdirilip kaydirilmaz, tamami gorunur.
// Enter formu gonderir (madde tek paragraf; sunucu satir sonlarini zaten bosluga cevirir), satir kendiliginden kayar.
export default function AutoGrowText({ value, onChange, maxRows = 6, className = 'input-plain', style, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const css = getComputedStyle(el);
    const border = el.offsetHeight - el.clientHeight;
    const max = (parseFloat(css.lineHeight) || 22) * maxRows + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + border;
    const want = el.scrollHeight + border;
    el.style.height = `${Math.min(want, max)}px`;
    el.style.overflowY = want > max ? 'auto' : 'hidden'; // cok uzunsa kutunun icinde kayar
  }, [value, maxRows]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className={className}
      style={{ resize: 'none', lineHeight: 1.35, padding: '12px', ...style }}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
      }}
      {...rest}
    />
  );
}
