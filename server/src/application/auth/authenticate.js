// Oturum anahtarini dogrular. Sifre degisince kullanicinin oturum surumu artar;
// eski surumle imzalanmis anahtarlar artik kabul edilmez. Silinmis hesabin anahtari da gecersizdir.
export const makeAuthenticate = ({ tokens, users }) => async (token) => {
  const claims = tokens.verify(token);
  if (!claims) return null;
  const user = await users.findById(claims.userId);
  if (!user || user.tokenVersion !== claims.version) return null;
  return user.id;
};
