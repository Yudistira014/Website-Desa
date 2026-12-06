// Konfigurasi profil statis & data awal Desa Cendana Putih 2

const infoDesa = {
    nama: "Desa Cendana Putih 2",
    kepalaDesa: "Bpk. Budi Santoso",
    populasi: "3.500",
    wilayah: {
        deskripsi: "Desa Cendana Putih 2 terletak di dataran rendah yang subur dengan lanskap sawah, perumahan, dan area publik yang terawat.",
        dusun: ["Dusun Karang", "Dusun Mulyo", "Dusun Makmur"]
    },
    visi: "Mewujudkan Desa Cendana Putih 2 yang Mandiri, Sejahtera, dan Berbudaya melalui Tata Kelola Pemerintahan yang Transparan dan Inovatif.",
    misi: [
        "Meningkatkan kualitas pelayanan publik berbasis digital untuk efisiensi birokrasi.",
        "Membangun infrastruktur desa yang merata dan berkelanjutan.",
        "Mendorong kemandirian ekonomi masyarakat melalui pemberdayaan UMKM dan BUMDes.",
        "Meningkatkan taraf hidup warga melalui program kesehatan dan pendidikan yang berkualitas.",
        "Menjaga kerukunan sosial dan melestarikan nilai-nilai budaya lokal."
    ],
    layanan: [
        {
            icon: "📄",
            nama: "Surat Pengantar",
            slug: "surat-pengantar",
            desc: "Layanan pembuatan pengantar SKCK, KTP, dan KK.",
            detail: {
                headline: "Layanan Pengajuan Surat Pengantar",
                content: "Dapatkan surat pengantar untuk kebutuhan administrasi kependudukan, SKCK, maupun keperluan resmi lainnya. Bawa dokumen pendukung saat berkunjung ke kantor desa agar proses lebih cepat.",
                langkah: [
                    "Siapkan KTP asli dan Kartu Keluarga.",
                    "Datang ke kantor desa pada jam pelayanan atau isi pengajuan online.",
                    "Petugas memverifikasi data dan mencetak surat pengantar."
                ],
                syarat: [
                    "Fotokopi KTP pemohon",
                    "Fotokopi Kartu Keluarga",
                    "Pengantar RT/RW setempat",
                    "Keperluan surat ditulis jelas"
                ]
            }
        },
        {
            icon: "📞",
            nama: "Kontak Darurat",
            slug: "kontak-darurat",
            desc: "Nomor penting perangkat desa dan ambulans.",
            detail: {
                headline: "Kontak Darurat Desa Cendana Putih 2",
                content: "Untuk kondisi darurat, segera hubungi petugas desa atau tenaga kesehatan melalui nomor yang tersedia. Pastikan Anda menjelaskan situasi dengan jelas agar respons cepat dapat diberikan.",
                langkah: [
                    "Hubungi nomor darurat desa melalui telepon atau WhatsApp.",
                    "Sampaikan nama, alamat, dan jenis kejadian darurat dengan jelas.",
                    "Ikuti arahan petugas sambil menunggu bantuan tiba di lokasi."
                ],
                syarat: [
                    "Informasi lokasi kejadian yang akurat",
                    "Nomor telepon aktif yang dapat dihubungi kembali",
                    "Tetap tenang saat menjelaskan kondisi darurat"
                ],
                kontak: [
                    { jenis: "Ambulans Desa", nilai: "081234567890" },
                    { jenis: "Petugas Kesehatan", nilai: "081298765432" },
                    { jenis: "Pengaduan Darurat", nilai: "085712345678" }
                ]
            }
        },
        {
            icon: "👥",
            nama: "Data Kependudukan",
            slug: "data-kependudukan",
            desc: "Informasi pengurusan mutasi, kelahiran, dan kematian.",
            detail: {
                headline: "Pelayanan Data Kependudukan",
                content: "Bantu warga Desa Cendana Putih 2 memperbarui data kependudukan secara mudah, termasuk mutasi, kelahiran, kematian, dan perubahan identitas.",
                langkah: [
                    "Siapkan berkas pendukung sesuai jenis pengurusan.",
                    "Serahkan berkas ke petugas pelayanan kependudukan di kantor desa.",
                    "Terima bukti pengajuan dan jadwal pengambilan dokumen."
                ],
                syarat: [
                    "Kartu Keluarga asli dan fotokopi",
                    "KTP orang tua/pemohon",
                    "Surat keterangan lahir/kematian/pindah dari instansi terkait"
                ]
            }
        },
        {
            icon: "🏥",
            nama: "Layanan Kesehatan",
            slug: "layanan-kesehatan",
            desc: "Informasi jadwal Posyandu dan penggunaan Ambulan Desa.",
            detail: {
                headline: "Program Kesehatan untuk Masyarakat",
                content: "Akses informasi Posyandu, imunisasi, pelayanan kesehatan keluarga, dan rujukan ambulans desa secara transparan dan mudah.",
                langkah: [
                    "Cek jadwal Posyandu dan layanan kesehatan di papan pengumuman atau portal desa.",
                    "Datang ke Posyandu dengan membawa kartu keluarga dan catatan kesehatan.",
                    "Gunakan layanan ambulans desa ketika diperlukan dengan koordinasi petugas kesehatan desa."
                ],
                syarat: [
                    "Kartu Keluarga",
                    "Buku KIA / KMS untuk balita",
                    "KTP pasien untuk rujukan darurat",
                    "Surat rujukan dari petugas kesehatan bila diperlukan"
                ]
            }
        },
        {
            icon: "🤝",
            nama: "Bantuan Sosial",
            slug: "bantuan-sosial",
            desc: "Informasi penyaluran BLT dan program bantuan lainnya.",
            detail: {
                headline: "Informasi Bantuan Sosial Desa",
                content: "Dapatkan update program bantuan sosial, kriteria penerima, serta cara memperoleh bantuan BLT, sembako, dan dukungan sosial lainnya.",
                langkah: [
                    "Periksa pengumuman bantuan sosial di kantor desa atau situs resmi desa.",
                    "Siapkan dokumen kelayakan sesuai syarat program.",
                    "Ajukan permohonan bantuan dan tunggu verifikasi oleh petugas desa."
                ],
                syarat: [
                    "KTP dan KK",
                    "Surat Keterangan Tidak Mampu (jika diperlukan)",
                    "Dokumen pendukung program bantuan",
                    "Formulir pendaftaran bantuan"
                ]
            }
        }
    ],
    pemerintahan: {
        desa: {
            judul: "Pemerintah Desa",
            deskripsi: "Pemerintahan Desa Cendana Putih 2 bertugas membangun pelayanan publik yang ramah dan transparan, mengelola anggaran desa, serta memberdayakan warga melalui program pembangunan berkelanjutan.",
            struktur: [
                "Kepala Desa",
                "Sekretaris Desa",
                "Kasi Pemerintahan",
                "Kasi Kesejahteraan",
                "Kasi Pelayanan"
            ],
            tugas: [
                "Menyusun dan mengelola rencana pembangunan desa.",
                "Memberikan pelayanan administrasi publik kepada warga.",
                "Menjaga keamanan serta ketertiban di lingkungan desa.",
                "Melaksanakan program pemberdayaan masyarakat.",
                "Mengelola dana desa secara akuntabel dan transparan."
            ]
        },
        bpd: {
            judul: "Badan Permusyawaratan Desa (BPD)",
            deskripsi: "BPD berfungsi sebagai lembaga legislatif desa yang mengawasi jalannya pemerintahan desa, menyerap aspirasi warga, dan memberikan masukan dalam perencanaan pembangunan.",
            tugas: [
                "Mengawasi pelaksanaan peraturan desa dan kebijakan desa.",
                "Membahas dan menyepakati rencana pembangunan desa.",
                "Menampung aspirasi masyarakat dan menjadikannya usulan prioritas.",
                "Melakukan fungsi kontrol terhadap penggunaan anggaran desa."
            ]
        },
        lpmd: {
            judul: "Lembaga Pemberdayaan Masyarakat Desa (LPMD)",
            deskripsi: "LPMD berperan mendorong partisipasi masyarakat dalam pembangunan desa, membantu penciptaan ekonomi lokal, dan memperkuat kapasitas organisasi warga.",
            tugas: [
                "Menyusun program pemberdayaan masyarakat desa.",
                "Memfasilitasi pelatihan dan pelaksanaan kegiatan ekonomi lokal.",
                "Menjalin koordinasi dengan kelompok warga dan pelaku UMKM desa.",
                "Mendukung penguatan kelembagaan desa yang inklusif."
            ]
        }
    }
};

const defaultKependudukan = [
    { dusun: 'Dusun Karang', laki_laki: 620, perempuan: 605, kk: 340, balita: 95, anak_remaja: 260, dewasa: 710, lansia: 160 },
    { dusun: 'Dusun Mulyo', laki_laki: 590, perempuan: 580, kk: 325, balita: 88, anak_remaja: 245, dewasa: 690, lansia: 147 },
    { dusun: 'Dusun Makmur', laki_laki: 555, perempuan: 550, kk: 310, balita: 82, anak_remaja: 230, dewasa: 655, lansia: 138 }
];

module.exports = {
    infoDesa,
    defaultKependudukan
};
