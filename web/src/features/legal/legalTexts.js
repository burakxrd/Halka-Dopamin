// KVKK Aydinlatma Metni, Gizlilik Politikasi, Kullanim Kosullari ve hesap silme sayfasi. Veri envanteri: docs/kvkk-veri-envanteri.md.
// Yeni bir kisisel veri, yeni bir dis hizmet ya da yeni bir paylasim eklenince bu metinler ve envanter birlikte guncellenir.
// Her bolum: baslik + paragraflar; paragraf dizi ise madde listesi olarak gosterilir.

export const LEGAL_UPDATED = '22 Aralık 2026';
export const CONTACT_EMAIL = 'info@aegis.net.tr';

export const AYDINLATMA = {
  title: 'KVKK Aydınlatma Metni',
  intro:
    '6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) 10. maddesi gereğince, Halka uygulamasını kullanırken kişisel verilerinin kim tarafından, hangi amaçla ve hangi hukuki sebeple işlendiğini, kimlere aktarıldığını ve hangi haklara sahip olduğunu bu metinle bildiriyoruz.',
  sections: [
    {
      title: '1. Veri sorumlusu',
      body: [
        `Halka bir öğrenci projesidir; veri sorumlusu Halka ekibidir. Kişisel verilerinle ilgili her türlü soru ve başvuru için ${CONTACT_EMAIL} adresine yazabilirsin.`,
      ],
    },
    {
      title: '2. İşlenen kişisel veriler',
      body: [
        [
          'Kimlik ve iletişim: adın, e-posta adresin, isteğe bağlı profil fotoğrafın.',
          'Hesap güvenliği: şifren (yalnızca geri çevrilemeyen karma değeri saklanır, şifrenin kendisi saklanmaz), iki adımlı giriş için doğrulama uygulaması anahtarı (şifreli saklanır), e-postayla gönderilen tek kullanımlık kodlar, şifre sıfırlama bağlantıları.',
          'Uygulama içinde girdiğin kayıtlar: alışkanlıkların ve kategorilerin, günlük işaretlemelerin, gün notların, "canım çekiyor" kayıtların ve notların, odak seansların ve odak testi sonuçların, hatırlatıcıların, takip ettiğin ödemeler (ad, tutar, gün, taksit), sigarasız sayaç bilgilerin (bırakma tarihi, günlük adet, paket fiyatı), uygulama tercihlerin.',
          'Arkadaş grupları ve sınıflar: üye olduğun gruplar ve sınıflar, davetler, dürtmeler, "yanındayım" destekleri, ortak etkinlikler, yapılacaklar, raporlar, beğeniler ve yüklediğin dosyalar.',
          'Oyunlar: arkadaşlarınla ve tek başına oynadığın oyunlar, hamleler ve sonuçlar.',
          'Şikâyet ve engelleme: gönderdiğin şikâyetler, şikâyet edilen paylaşımın metninin bir kopyası ve engellediğin kişiler.',
          'Bildirim: bildirim almayı açarsan cihazının bildirim aboneliği bilgisi.',
          'Paketler: kullandığın lisans kodları ve açık olan paketlerin.',
          'İşlem güvenliği: siteye bağlanırken IP adresin ve istek bilgileri (kötüye kullanımı ve deneme saldırılarını engellemek için).',
        ],
        'Ekran Süresi bilgileri telefonunda kalır, sunucularımıza gönderilmez. Sigarasız sayaç ve "canım çekiyor" kayıtları alışkanlıkların hakkında bilgi verir; bunları yalnızca sen görürsün ve doldurmak zorunda değilsin. Serbest yazı alanlarına (notlar, raporlar) sağlığınla ya da başka özel nitelikli verilerle ilgili bilgi yazmamanı öneririz.',
      ],
    },
    {
      title: '3. İşleme amaçları',
      body: [
        [
          'Hesabını açmak, giriş yapmanı sağlamak ve hesabını korumak.',
          'Alışkanlık, odak, sakinleşme, arkadaş grubu, sınıf ve oyun özelliklerini sunmak.',
          'Hatırlatıcıları ve bildirimleri göndermek.',
          'Onay kodu, şifre sıfırlama ve hesap güvenliği e-postalarını göndermek.',
          'Şikâyetleri incelemek, uygunsuz içeriği kaldırmak ve üyeleri korumak.',
          'Kötüye kullanımı, yetkisiz erişimi ve deneme saldırılarını engellemek, hataları gidermek.',
          'Hukuki yükümlülükleri yerine getirmek ve yetkili kurumların taleplerini karşılamak.',
        ],
        'Verilerin reklam, profilleme ya da satış amacıyla kullanılmaz ve üçüncü kişilere satılmaz.',
      ],
    },
    {
      title: '4. Toplama yöntemi ve hukuki sebepler',
      body: [
        'Veriler, kayıt olurken ve uygulamayı kullanırken senin girdiğin bilgilerden ve cihazının siteye bağlanırken gönderdiği teknik bilgilerden elektronik olarak toplanır.',
        [
          'Hizmeti sunabilmek için gerekli veriler: bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması (KVKK m. 5/2-c).',
          'Güvenlik ve kötüye kullanımı engelleme: temel hak ve özgürlüklerine zarar vermemek kaydıyla meşru menfaatimiz (KVKK m. 5/2-f).',
          'Yasal saklama ve bildirim yükümlülükleri: kanunlarda açıkça öngörülmesi ve hukuki yükümlülüğümüzü yerine getirmek (KVKK m. 5/2-a ve ç).',
        ],
      ],
    },
    {
      title: '5. Aktarım',
      body: [
        'Verilerin yalnızca hizmeti sunmak için çalıştığımız altyapı sağlayıcılarına, bu amaçla sınırlı olarak aktarılır:',
        [
          'Supabase: veritabanı ve dosya depolama. Sunucuları Almanya’dadır (Avrupa Birliği).',
          'Cloudflare: siteye gelen trafiği iletir ve saldırılara karşı korur. Trafik, dünyanın farklı ülkelerindeki sunucularından geçebilir.',
          'E-posta gönderim hizmeti: onay kodu ve şifre sıfırlama e-postaları ile ekibimize giden şikâyet haberi (ad ve içerik yazılmaz). Sunucuları yurt dışındadır.',
          'Bildirim hizmetleri: bildirimleri cihazına iletmek için kullandığın tarayıcının ya da telefonun bildirim servisi (ör. Google, Apple, Mozilla).',
        ],
        'Uygulamanın kendisi Türkiye’deki bir sunucuda çalışır. Yurt dışındaki sağlayıcılara aktarım KVKK 9. maddesine uygun olarak, sağlayıcıların sunduğu standart sözleşmeler ve uygun güvenceler çerçevesinde yapılır.',
        'Arkadaş grubundaki ve sınıftaki diğer üyeler; adını, profil fotoğrafını, grupta görünmesini seçtiğin alışkanlıklarının günlük durumunu ve grupta paylaştığın içerikleri görür. Şikâyetleri yalnızca Halka ekibi görür. Kanunen yetkili kamu kurumları talep ederse veriler ilgili mevzuat çerçevesinde bu kurumlarla paylaşılabilir.',
      ],
    },
    {
      title: '6. Saklama süresi',
      body: [
        'Verilerin hesabın açık olduğu sürece saklanır. Hesabını sildiğinde hesabın ve sana ait kayıtlar veritabanından hemen silinir; tek başına kurduğun sınıflar da kalkar. Ortak projelere eklediğin yapılacak maddeler, arkadaşlarının alıntıladığı metinler ve gönderdiğin şikâyetler adınla bağı koparılarak kalır; senin hakkındaki şikâyetler hesabınla birlikte silinir. Hizmet sağlayıcının teknik yedeklerinde kısa bir süre daha kalabilir ve süre dolunca kendiliğinden silinir. Tek kullanımlık kodlar ve sıfırlama bağlantıları kısa süre içinde geçersiz olur.',
      ],
    },
    {
      title: '7. 18 yaşından küçük kullanıcılar',
      body: [
        '18 yaşından küçüksen Halka’yı anne, baba ya da vasinin bilgisi ve onayıyla kullanmalısın. Veli veya vasiler, çocuklarına ait verilerle ilgili haklarını aşağıdaki adres üzerinden kullanabilir; bir çocuğun verilerinin onay olmadan işlendiğini fark edersen bize yaz, inceleyip gerekirse hesabı ve verileri sileriz.',
      ],
    },
    {
      title: '8. KVKK 11. madde kapsamındaki hakların',
      body: [
        [
          'Kişisel verilerinin işlenip işlenmediğini öğrenme ve işlenmişse buna ilişkin bilgi isteme,',
          'İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,',
          'Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,',
          'Eksik veya yanlış işlenmişse düzeltilmesini isteme,',
          'Silinmesini veya yok edilmesini isteme,',
          'Düzeltme ve silme işlemlerinin, verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,',
          'Münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhine bir sonuç çıkmasına itiraz etme,',
          'Kanuna aykırı işleme nedeniyle zarara uğramışsan zararın giderilmesini talep etme.',
        ],
        'Bu hakların bir kısmını doğrudan uygulamadan kullanabilirsin: Profil > Verilerimi indir ile verilerinin bir kopyasını alabilir, Profil > Verilerimi sıfırla ile kayıtlarını silebilir, Profil > Hesabı Sil ile hesabını ve bütün verilerini silebilirsin.',
        `Diğer talepler için hesabına kayıtlı e-posta adresinden ${CONTACT_EMAIL} adresine yazabilirsin. Başvurun en geç 30 gün içinde ücretsiz olarak sonuçlandırılır. Başvurunun sonucundan memnun kalmazsan Kişisel Verileri Koruma Kurulu’na şikâyette bulunabilirsin.`,
      ],
    },
  ],
};

export const GIZLILIK = {
  title: 'Gizlilik Politikası',
  intro:
    'Halka, öğrenciler tarafından geliştirilen bir alışkanlık ve dijital denge uygulamasıdır. Bu politika hangi verileri neden tuttuğumuzu ve onları nasıl koruduğumuzu sade bir dille anlatır. Hukuki ayrıntılar KVKK Aydınlatma Metni’ndedir.',
  sections: [
    {
      title: 'Kısaca',
      body: [
        [
          'Yalnızca uygulamanın çalışması için gereken verileri tutarız.',
          'Reklam göstermeyiz, verilerini satmayız, seni izleyen analiz ya da reklam araçları kullanmayız.',
          'Ekran Süresi bilgilerin telefonunda kalır.',
          'Verilerini istediğin zaman indirebilir, sıfırlayabilir ya da hesabınla birlikte silebilirsin.',
        ],
      ],
    },
    {
      title: 'Neleri tutuyoruz',
      body: [
        'Adın, e-posta adresin ve istersen profil fotoğrafın; alışkanlıkların, işaretlemelerin, notların, "canım çekiyor" kayıtların, odak seansların ve hatırlatıcıların; üye olduğun arkadaş grupları ve sınıflardaki paylaşımların ve dosyaların. Tam liste Aydınlatma Metni’nde.',
      ],
    },
    {
      title: 'Kim neyi görür',
      body: [
        'Kişisel kayıtlarını yalnızca sen görürsün. Bir arkadaş grubuna ya da sınıfa katılırsan oradaki üyeler adını, profil fotoğrafını, grupta görünmesini seçtiğin alışkanlıklarının günlük durumunu ve grupta paylaştıklarını görür. Ara verdiğinde günlük durumun gruba gösterilmez. Gruptan ayrıldığında yeni bir şey paylaşılmaz.',
        'Bir kişiyi engellersen birbirinizin gününü ve fotoğrafını göremezsiniz, sen onun paylaşımlarını görmezsin. Ortak projelerde senin paylaşımların ona görünmeye devam eder. Engellediğin kişiye haber verilmez.',
      ],
    },
    {
      title: 'Nasıl koruyoruz',
      body: [
        [
          'Bütün bağlantılar şifrelidir (HTTPS); sunucumuz veritabanına da şifreli ve sertifikası doğrulanmış bir bağlantıyla bağlanır.',
          'Şifren geri çevrilemeyen bir karma değer olarak saklanır; iki adımlı giriş anahtarın şifrelenir.',
          'Hesap silme, e-posta ve şifre değiştirme gibi işlemler mevcut şifreni ya da e-postana gelen kodu ister.',
          'Veritabanına yalnızca kendi sunucumuz erişir; her kayıt sahibine göre ayrılır.',
          'Yüklediğin dosyalar herkese kapalı bir alanda durur ve yalnızca yetkili üyelere kısa süreli bağlantıyla açılır.',
        ],
      ],
    },
    {
      title: 'Cihazında tutulanlar',
      body: [
        'Halka çerez kullanmaz. Oturumunu açık tutmak için giriş anahtarını ve tema, son görülen söz gibi küçük ayarları tarayıcının ya da telefonunun yerel depolamasında saklar. Çıkış yaptığında giriş anahtarı silinir.',
      ],
    },
    {
      title: 'Kontrol sende',
      body: [
        [
          'Profil > Verilerimi indir: kayıtlarının bir kopyası (JSON dosyası): alışkanlıklar, notlar, odak, hatırlatıcılar, ödemeler, tercihler, grupların ve paylaşımlarının metni. Fotoğraflar, yüklediğin dosyalar ve oyunlar dosyada yer almaz.',
          'Profil > Verilerimi sıfırla: hesabın kalır, alışkanlıkların, geçmişin, notların, odak ve "canım çekiyor" kayıtların, hatırlatıcıların silinir. Ödemelerin, sigarasız sayacın, grupların ve paketlerin kalır.',
          'Profil > Hesabı Sil: hesabın ve bütün verilerin kalıcı olarak silinir.',
          'Bildirimleri Profil > Bildirimler’den istediğin zaman kapatabilirsin.',
          'Engellediğin kişileri Profil > Engellenenler’den görür, engeli kaldırabilirsin.',
        ],
      ],
    },
    {
      title: 'Çocuklar',
      body: [
        '18 yaşından küçük kullanıcılar Halka’yı veli ya da vasilerinin bilgisi ve onayıyla kullanmalıdır. Ayrıntılar Aydınlatma Metni’nde.',
      ],
    },
    {
      title: 'Değişiklikler ve iletişim',
      body: [
        `Bu politikayı değiştirirsek güncel hali bu sayfada, yeni tarihiyle yayımlanır. Sorular ve talepler için: ${CONTACT_EMAIL}`,
      ],
    },
  ],
};

export const KOSULLAR = {
  title: 'Kullanım Koşulları',
  intro: 'Halka’da hesap oluşturan herkes bu koşulları kabul eder. Amacımız, gruplarda herkesin kendini güvende hissetmesi.',
  sections: [
    {
      title: 'Hesabın',
      body: [
        'Doğru bir e-posta adresi kullan ve şifreni kimseyle paylaşma. 18 yaşından küçüksen Halka’yı velinin ya da vasinin bilgisi ve onayıyla kullanmalısın.',
      ],
    },
    {
      title: 'Gruplarda neye izin yok',
      body: [
        'Uygunsuz içeriğe ve başkalarını rahatsız eden davranışlara hiçbir şekilde izin vermeyiz. Şunları paylaşamazsın:',
        [
          'Hakaret, taciz, tehdit, nefret söylemi ya da ayrımcılık.',
          'Cinsel içerik ya da çocukları tehlikeye atan her türlü içerik.',
          'Şiddeti ya da insanın kendine zarar vermesini özendiren içerik.',
          'Başkasının izni olmadan kişisel bilgisi, fotoğrafı ya da eseri.',
          'Dolandırıcılık, istenmeyen reklam ve yasalara aykırı içerik.',
        ],
      ],
    },
    {
      title: 'Şikâyet ve engelleme',
      body: [
        'Bir paylaşımın ya da kişinin yanındaki üç noktaya dokunarak onu şikâyet edebilir ya da engelleyebilirsin. Şikâyetleri 24 saat içinde inceleriz. Kurallara uymayan içeriği kaldırır, paylaşan kişiyi gruptan çıkarabilir ya da hesabını kapatabiliriz.',
      ],
    },
    {
      title: 'Paylaştıkların',
      body: [
        'Yazdıkların ve yüklediklerin sana aittir. Bunları yalnızca Halka’yı çalıştırmak için, seçtiğin grupların üyelerine göstermek üzere saklarız. İstediğin zaman silebilirsin.',
      ],
    },
    {
      title: 'Hizmet',
      body: [
        'Halka bir öğrenci projesidir ve olduğu gibi sunulur. Bakım, arıza ya da geliştirme sırasında kısa süreli kesintiler olabilir. Halka tıbbi ya da psikolojik tedavinin yerini tutmaz; bağımlılık ya da ruh sağlığı konusunda desteğe ihtiyacın varsa bir uzmana başvur.',
      ],
    },
    {
      title: 'Değişiklikler ve iletişim',
      body: [`Koşullar değişirse güncel hali bu sayfada, yeni tarihiyle yayımlanır. Soruların, itirazların ve şikâyetlerin için: ${CONTACT_EMAIL}`],
    },
  ],
};

export const HESAP_SILME = {
  title: 'Hesap silme',
  intro: 'Halka hesabını ve verilerini istediğin zaman kalıcı olarak silebilirsin.',
  sections: [
    {
      title: 'Uygulamadan ya da siteden',
      body: [
        ['Giriş yap ve Profil’i aç.', 'VERİ bölümünde Hesabı Sil’e dokun.', 'Kimliğini doğrula ve onayla.'],
        'Hesabın hemen silinir ve geri alınamaz. İstersen önce Profil > Verilerimi indir ile bir kopya al.',
      ],
    },
    {
      title: 'Giriş yapamıyorsan',
      body: [`Hesabına kayıtlı e-posta adresinden ${CONTACT_EMAIL} adresine “Hesabımı silin” yaz. Talebini en geç 30 gün içinde sonuçlandırırız.`],
    },
    {
      title: 'Ne silinir, ne kalır',
      body: [
        [
          'Silinir: adın, e-posta adresin, fotoğrafın, alışkanlıkların ve geçmişin, notların, odak kayıtların, hatırlatıcıların, ödemelerin, grup üyeliklerin, paylaşımların, dosyaların, oyunların ve paketlerin.',
          'Kısa süre kalabilir: hizmet sağlayıcının teknik yedekleri. Süresi dolunca kendiliğinden silinir.',
          'Kalır: ortak projelere eklediğin yapılacak maddeler, arkadaşlarının alıntıladığı metinler ve gönderdiğin şikâyetler. Bunların adınla bağı koparılır.',
        ],
        'Hesabını silmeden yalnızca kayıtlarını silmek istersen Profil > Verilerimi sıfırla’yı kullan.',
      ],
    },
  ],
};
