import { Package, PACKAGES, PACKAGE_KEYS } from '../../domain/Package.js';
import { ConflictError, NotFoundError, TooManyRequestsError } from '../../domain/errors.js';

const iso = (d) => (d ? new Date(d).toISOString() : null);

// Ek paketler: hesabin hangi paketleri acik, lisans koduyla paket acma.
// Kod gecersiz, iptal edilmis ya da suresi gecmisse ayni cevap doner: hangi kodun var oldugu disariya sizmaz.
export const makePackageUseCases = ({ packages }) => {
  const find = async (userId, key) => (await packages.get(userId)).find((p) => p.pkg === key);

  return {
    async status(userId) {
      const rows = await packages.get(userId);
      return {
        packages: PACKAGE_KEYS.map((key) => {
          const p = rows.find((r) => r.pkg === key);
          return { key, name: PACKAGES[key].name, active: Package.isActive(p), owned: Boolean(p), expiresAt: p ? iso(p.expiresAt) : null };
        }),
      };
    },

    hasPackage: async (userId, key) => Package.isActive(await find(userId, key)),

    // Kod kontrolu, kisi sayisi ve paketin acilmasi tek islemde (depoda kilit altinda)
    async redeem(userId, { code } = {}) {
      const c = Package.normalizeLicense(code);
      const r = c ? await packages.redeem(Package.hashLicense(c), userId, (current, days) => Package.nextExpiry(current, days)) : { result: 'invalid' };
      if (r.result === 'invalid') throw NotFoundError('Bu lisans kodu geçersiz ya da süresi dolmuş.');
      if (r.result === 'used') throw ConflictError('Bu kodu zaten kullandın.');
      if (r.result === 'full') throw TooManyRequestsError('Bu kodun kullanım hakkı doldu. Kurumundan yeni bir kod iste.');
      if (r.result === 'noextend') throw ConflictError(`${PACKAGES[r.pkg].name} zaten açık; bu kod süresini uzatmıyor. Kodu başkası kullanabilir.`);
      return { key: r.pkg, name: PACKAGES[r.pkg].name, expiresAt: iso(r.expiresAt) };
    },
  };
};
