// Oturum anahtarini dogrular. Sifre degisince kullanicinin oturum surumu artar;
// eski surumle imzalanmis anahtarlar artik kabul edilmez. Silinmis hesabin anahtari da gecersizdir.
export const makeAuthenticate = ({ tokens, users }) => async (token) => {
  const claims = tokens.verify(token);
  if (!claims) return null;
  // Her istekte calisir: kullanicinin tum kaydi degil yalnizca oturum surumu okunur
  const version = await users.sessionVersion(claims.userId);
  if (version === null || version !== claims.version) return null;
  return claims.userId;
};
