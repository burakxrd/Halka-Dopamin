// Cikis: oturum surumu artar, bu hesaba verilmis butun oturum anahtarlari gecersiz olur.
// Anahtar tarayicida (localStorage) durdugu icin yalnizca istemcide silmek yetmez: calinmis bir kopya
// 30 gun boyunca calismaya devam ederdi. Bedeli: hesabin diger cihazlarindaki oturumlar da kapanir.
export const makeLogout = ({ users }) => async (userId) => {
  await users.endSessions(userId);
};
