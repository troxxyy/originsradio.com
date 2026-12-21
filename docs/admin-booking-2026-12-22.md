# Yönetim girişi ve booking formu — 22 Aralık 2026

## Değişen

- Yönetim sayfaları ve `/uploads`, Supabase hesabını sunucuda `MEDIA_ADMIN_USER_IDS` listesiyle doğrular.
- `/booking`: "Geceme sanatçı arıyorum" ve "Origins sanatçısı istiyorum". Talep önce `booking_requests` tablosuna yazılır, sonra ekibe ve gönderene e-posta gider. E-posta gitmese de talep `/artistcontrolsecret/bookings` listesinde durur.
- Sınırlar: aynı e-postadan günde 3, toplam saatte 30 talep. Alındı e-postası ziyaretçinin yazdığı hiçbir metni tekrar etmez.
- Sanatçı hesabı bir profile bağlanmak ister, yönetici onaylayana kadar düzenleyemez. Yeni sanatçıyı yalnız yönetici ekler.

## Yayın sırası

Sıra önemlidir. 4. ve 5. adımı aynı oturumda yap.

1. `supabase/checks/access_overview.sql` çalıştır, sonucu sakla. Yalnız okur.
2. `20261222090000_admins_and_booking.sql` çalıştır. Yalnız ekleme yapar, eski site çalışmaya devam eder.
3. Yönetici hesaplarının kimliğini `public.site_admins` tablosuna ekle. Aynı kimlikler Vercel'de `MEDIA_ADMIN_USER_IDS` içinde, ayrıca `SUPABASE_SERVICE_ROLE_KEY` ve `RESEND_API_KEY` tanımlı olmalı.
4. Siteyi yayınla. Yönetici girişini ve bir deneme talebini kontrol et.
5. `20261222091000_close_open_access.sql` çalıştır. Yönetici listesi boşsa kendini durdurur.
6. 1. adımdaki sorguyu yeniden çalıştırıp karşılaştır. Sanatçı ekleme, program düzenleme, bilet oluşturma ve bilet açmayı dene.

## Açık kalan

- `issue-ticket` fonksiyonunun kodu bu depoda yok. 5. adımdan önce kodunu kontrol et: oturumlu kullanıcıyla çalışıyorsa etkilenir.
- Sorgu, ziyaretçiye açık ayrıcalıklı fonksiyonları listeler. Depoda kodu olmayanlar tek tek incelenmeli.
- Bağlı eski sanatçı hesapları onaysız başlar: `select id, email, artist_id from public.artist_accounts where approved_at is null;`

## Denetim

- 116 birim testi, TypeScript, ESLint (0 hata) ve üretim derlemesi geçti.
- İki SQL dosyası bellek içi Postgres'te, 2 Ekim raporundaki açık izinler kurularak denendi: 70 kontrol. Canlı veritabanında çalıştırılmadı.
- Chrome'da sahte arka uçla 320, 390 ve 1440 px: form, sınır, yönetici, yetkisiz hesap ve sanatçı paneli akışı; formda axe ihlali yok.
