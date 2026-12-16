# Birthday Quest v0.10

Game HTML5 offline yang sudah dipisah menjadi file HTML, CSS, JavaScript, dan aset gambar.

## Struktur folder

```text
birthday-quest/
├── index.html
├── css/
│   └── style.css
├── js/
│   └── game.js
├── assets/
│   ├── sprites.png
│   ├── portraits.png
│   └── Maps.png
└── README.md
```

## Menjalankan secara lokal

Buka `index.html` di browser. Untuk pengujian yang lebih konsisten, jalankan server lokal sederhana:

```bash
python -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Upload ke GitHub

1. Buat repository baru di GitHub.
2. Upload seluruh isi folder ini (bukan hanya `index.html`).
3. Pastikan struktur folder tetap sama.
4. Untuk menerbitkan sebagai GitHub Pages: buka **Settings → Pages**, pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu simpan.
5. Setelah deployment selesai, game dapat dibuka melalui URL GitHub Pages.

## Catatan

- Jangan memindahkan `index.html` keluar dari folder root tanpa mengubah jalur CSS, JavaScript, dan aset.
- File aset gambar dipisah supaya lebih mudah diganti atau dikelola.
- Logika permainan tetap berada di `js/game.js`; tampilan berada di `css/style.css`.
