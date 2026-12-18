# This Week gece rehberi

`/thisweek` sayfası İstanbul takviminde bugün başlayan 14 günü, yedişer günlük iki bölümde gösterir. Her başlangıç saati mekânın yerel saatidir. Duyurulara bir performans saati, bilet mevcudiyeti veya Origins Radio organizasyonu anlamı yüklenmez.

## Kaynak ve güncellik

- Sunucu [Turne Atlası’nın herkese açık etkinlik API’sine](https://turne-atlasi.vercel.app/api/v1/events) yalnızca `from`, `to`, `limit` ve `offset` gönderir. Şehir filtresi, arama ve dil API'ye iletilmez. Yeni anahtar veya veritabanı kurulumu gerekmez.
- Tek pencere için en fazla altı sayfa, her sayfada 25 kayıt okunur. İstekler toplam 5,5 saniyelik süreyi paylaşır. Next.js her sayfayı 15 dakika arayla yeniden doğrular. Son tarama bilgisi, API'nin bildirdiği `sourceUpdatedAt` değeridir.
- İlk sayfa okunamazsa yeniden deneme ve radyo bağlantıları gösterilir. Yayın kimliği veya toplam sayısı farklı ek sayfalar birleştirilmez. Eksik sayfalar, üst sınırı aşan sonuçlar ve geçersiz kayıtlar kısmi liste uyarısı verir. Son tarama bilinmiyorsa, 36 saati aştıysa veya kaynak eski veriyi işaretlediyse ayrıca uyarı gösterilir.
- Editörler yeni bilet sağlayıcılarını eklerken `src/app/thisweek/sources.ts` içindeki yayıncı listesine bakabilir. Yalnızca bilinen alan adlarındaki HTTPS bağlantıları açılır. Mekânın programı ana sayfada yayımlanıyorsa bu istisnayı ayrıca test edin.

## Eşleştirme ve bağlantılar

Gün, saat dilimi, şehir, mekân, başlık ve kadro aynıysa farklı kaynaklar tek satırda gösterilir. Saatler uyuşmuyorsa her kaynak kendi saatini korur. Aynı sağlayıcıda birden fazla ayrı bağlantı varsa seansları ayırmak için her bağlantı ayrı tutulur.

Şehirden şehre bölümü farklı şehirlerdeki kadrolarda aynı yazımla geçen isimleri gösterir. Bu, sanatçı kimliğini veya kesinleşmiş bir turneyi doğrulamaz. Serbest arama ise Türkçe karakterleri esnek eşleştirir. Arama metni tarayıcıda kalır.

- `/thisweek?city=ankara` ilk yedi günü Ankara için açar.
- `/thisweek?week=next&lang=en` ikinci yedi günü İngilizce açar.
- `date=YYYY-MM-DD` bağlantıyı takvim gününe sabitler. Tarih pencereden çıkınca kullanıcıya bilgi verilir.

## Planım ve takvim

Dinleyici saatin altındaki yer imiyle en fazla 60 gece seçebilir. Tarayıcı yalnızca gece kimliklerini `origins-radio:thisweek-plan` anahtarında saklar. Açık sekmeler değişiklikleri paylaşır. Depolama kapalıysa seçimler sayfa yenilenene kadar o sekmede kalır. Rehberde geçici olarak görünmeyen bir gecenin kaydı silinmez. Seçimler paylaşılan bağlantıya veya sunucuya gitmez.

Takvim dosyası cihazda hazırlanır. Duyuruda yazan saat mekânın saat diliminden UTC’ye çevrilir. Saat belirsizse, kaynaklar anlaşamıyorsa veya saat değişimi nedeniyle iki kez yaşanıyorsa gece planda kalır ve dosyaya girmez. Her kayıt başlangıç saatini bildiren kaynağa bağlanır. Bitiş saati tahmin edilmez. Dosya, indirildiği andaki bilgileri içerir ve sonradan kendiliğinden güncellenmez.

Planı açtığında, seçtiğin başka mekânlarda aynı anda başlayan geceler varsa satırda bu mekânların sayısını görürsün. Farklı şehirlerin saatleri takvimdeki gibi UTC üzerinden karşılaştırılır. Aynı mekânın tekrar eden ilanları sayıyı artırmaz. Saati doğrulanamayan geceler karşılaştırmaya girmez.

## Arşivde keşfet

Planı açtığında, seçtiğin gecelerin müzik türlerini Origins sanatçı arşivinde de arayabilirsin. Yalnızca iki listede de yer alan en fazla beş tür görünür. Bağlantılar aynı türdeki sanatçıları gösterir. Bir etkinliğin kadrosuyla ilgili ek bir iddia taşımaz.

Tür eşleştirmesi tarayıcıda yapılır. Planda tür bilgisi varsa `/thisweek/artist-index` herkese açık tür listesini verir. Bu istek seçim, arama, şehir, çerez veya yönlendiren sayfa bilgisi içermez. Arşiv yanıt vermezse rehber ve takvim çalışmaya devam eder.

## Kontrol

`npm test` dış ağa çıkmadan tarih değişimini, çok sayfalı sonuçları, bağlantı doğrulamasını, eşleştirmeyi ve filtreleri sınar. Üretim derlemesini yerelde çalıştırdıktan sonra `node scripts/audit_public_seo.mjs http://127.0.0.1:3100` komutunda portu sunucuya göre ayarlayın. JavaScript kapalıyken şehir formunu, gün bağlantılarını ve kaynaklara erişimi ayrıca kontrol edin.
