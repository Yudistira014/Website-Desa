// Generator PDF resmi Formulir & Surat Keterangan / Pengantar Kantor Desa
const fs = require('fs');
const path = require('path');

let CachedPDFDocument = null;
function getPDFDocument() {
    if (!CachedPDFDocument) {
        try {
            // Standalone bundle sudah menyertakan metrik font standar (.afm) sehingga aman di Vercel Serverless
            CachedPDFDocument = require('pdfkit/js/pdfkit.standalone.js');
        } catch (err) {
            CachedPDFDocument = require('pdfkit');
        }
    }
    return CachedPDFDocument;
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function buildNomorSurat(id) {
    const now = new Date();
    const reg = String(Number(id) || 1).padStart(3, '0');
    const roman = ROMAN_MONTHS[now.getMonth()] || 'I';
    const year = now.getFullYear();
    return `470 / ${reg} / PEMDES-CP2 / ${roman} / ${year}`;
}

function streamSuratPdf(res, surat, desa, options = {}) {
    const download = Boolean(options.download);
    const safeId = String(Number(surat.id) || 1).padStart(3, '0');
    const safeName = String(surat.nama || 'Warga').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `Surat_Desa_${safeId}_${safeName}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${filename}"`
    );

    const PDFDocument = getPDFDocument();
    const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: 38, left: 54, right: 54 },
        info: {
            Title: `${surat.keperluan || 'Surat Pengantar'} - ${surat.nama || 'Warga'}`,
            Author: `Pemerintah ${desa.nama}`,
            Subject: 'Formulir & Surat Pelayanan Administrasi Desa'
        }
    });

    doc.pipe(res);

    const pageWidth = doc.page.width;
    const leftMargin = 54;
    const rightMargin = pageWidth - 54;
    const contentWidth = rightMargin - leftMargin;
    const status = surat.status || 'Menunggu';
    const namaDesaUpper = String(desa.nama || 'Desa Cendana Putih 2').toUpperCase();
    const emailDesa = desa.email || ('kontak@' + String(desa.nama || 'desa').toLowerCase().replace(/\s+/g, '') + '.go.id');
    const alamatDesa = desa.alamat || `Sekretariat Kantor ${desa.nama}`;

    // 1. KOP SURAT RESMI PEMERINTAH DESA
    const logoPath = path.join(__dirname, '..', '..', 'public', 'uploads', 'Logo_desa.png');
    if (fs.existsSync(logoPath)) {
        try {
            const logoDataUrl = 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64');
            doc.image(logoDataUrl, leftMargin + 4, 38, { width: 52 });
        } catch (e) {}
    }

    const headerX = leftMargin + 58;
    const headerW = contentWidth - 58;

    doc.fillColor('#111111')
        .font('Times-Bold')
        .fontSize(12)
        .text('PEMERINTAH DESA REPUBLIK INDONESIA', headerX, 40, { width: headerW, align: 'center' });

    doc.font('Times-Bold')
        .fontSize(16)
        .text(`PEMERINTAH ${namaDesaUpper}`, headerX, 56, { width: headerW, align: 'center' });

    doc.font('Times-Roman')
        .fontSize(9.5)
        .fillColor('#333333')
        .text(`${alamatDesa}`, headerX, 76, { width: headerW, align: 'center' })
        .text(`Email: ${emailDesa}${desa.telepon ? ' · Telp/WA: ' + desa.telepon : ''}`, headerX, 89, { width: headerW, align: 'center' });

    // Garis ganda Kop Surat
    const lineY = 108;
    doc.save()
        .lineWidth(2.2)
        .strokeColor('#111111')
        .moveTo(leftMargin, lineY)
        .lineTo(rightMargin, lineY)
        .stroke()
        .lineWidth(0.7)
        .moveTo(leftMargin, lineY + 3.5)
        .lineTo(rightMargin, lineY + 3.5)
        .stroke()
        .restore();

    // 2. JUDUL SURAT & NOMOR REGISTRASI
    const rawJudul = String(surat.keperluan || 'SURAT KETERANGAN / PENGANTAR DESA').toUpperCase();
    doc.fillColor('#111111')
        .font('Times-Bold')
        .fontSize(12.5)
        .text(rawJudul, leftMargin, 124, {
            width: contentWidth,
            align: 'center',
            underline: true
        });

    doc.font('Times-Roman')
        .fontSize(10.5)
        .text(`Nomor: ${buildNomorSurat(surat.id)}`, leftMargin, doc.y + 3, {
            width: contentWidth,
            align: 'center'
        });

    // 3. PARAGRAF PEMBUKA
    doc.moveDown(0.9);
    doc.font('Times-Roman')
        .fontSize(11)
        .fillColor('#111111')
        .text(
            `Yang bertanda tangan di bawah ini Pemerintah ${desa.nama}, menerangkan dengan sebenarnya bahwa warga masyarakat tersebut di bawah ini:`,
            leftMargin,
            doc.y,
            { width: contentWidth, align: 'justify', lineGap: 2 }
        );

    // Helper baris titik dua
    const drawFieldRow = (label, value, opts = {}) => {
        const y = doc.y + 4;
        const labelX = leftMargin + 16;
        const colonX = leftMargin + 168;
        const valX = leftMargin + 178;
        const valW = rightMargin - valX;

        doc.font('Times-Roman').fontSize(10.8).fillColor('#222222').text(label, labelX, y, { width: 148 });
        doc.font('Times-Roman').fontSize(10.8).text(':', colonX, y);
        doc.font(opts.bold ? 'Times-Bold' : 'Times-Roman')
            .fontSize(10.8)
            .fillColor(opts.color || '#111111')
            .text(value || '-', valX, y, { width: valW, lineGap: 1.5 });
    };

    // 4. DATA IDENTITAS PEMOHON
    doc.y += 4;
    drawFieldRow('Nama Lengkap', surat.nama, { bold: true });
    drawFieldRow('NIK', surat.nik);
    drawFieldRow('Nomor Kartu Keluarga (KK)', surat.no_kk || '-');
    drawFieldRow('Tempat, Tanggal Lahir', surat.ttl || '-');
    drawFieldRow('Jenis Kelamin', surat.jenis_kelamin || '-');
    drawFieldRow('Pekerjaan', surat.pekerjaan || '-');

    const wilayahDomisili = [
        surat.dusun || '',
        surat.rt_rw ? `RT/RW ${surat.rt_rw}` : ''
    ].filter(Boolean).join(', ') || '-';

    drawFieldRow('Wilayah Dusun / RT-RW', wilayahDomisili);
    drawFieldRow('Alamat Lengkap', surat.alamat || '-');
    drawFieldRow('No. HP / WhatsApp', surat.no_hp || '-');

    // 5. RINCIAN PERMOHONAN KEPERLUAN DESA
    doc.y += 10;
    doc.font('Times-Roman')
        .fontSize(11)
        .fillColor('#111111')
        .text(
            `Berdasarkan data permohonan yang diajukan ke Kantor ${desa.nama}, surat ini diterbitkan untuk keperluan administrasi desa sebagai berikut:`,
            leftMargin,
            doc.y,
            { width: contentWidth, align: 'justify', lineGap: 2 }
        );

    doc.y += 4;
    drawFieldRow('Jenis Surat Desa', surat.keperluan, { bold: true });
    drawFieldRow('Tujuan / Keperluan Surat', surat.tujuan_surat || surat.keperluan);
    if (surat.catatan) {
        drawFieldRow('Keterangan Tambahan', surat.catatan);
    }
    drawFieldRow('Tanggal Pengajuan', surat.tanggal || '-');

    const statusLabel = status === 'Disetujui'
        ? 'DISETUJUI & TERVERIFIKASI KANTOR DESA'
        : status === 'Ditolak'
            ? `DITOLAK (${surat.alasan_penolakan || 'Data belum memenuhi syarat'})`
            : 'MENUNGGU VERIFIKASI PERANGKAT DESA';
    const statusColor = status === 'Disetujui' ? '#0f6848' : (status === 'Ditolak' ? '#b42318' : '#9a6700');
    drawFieldRow('Status Verifikasi', statusLabel, { bold: true, color: statusColor });

    // 6. PARAGRAF PENUTUP
    doc.y += 10;
    doc.font('Times-Roman')
        .fontSize(11)
        .fillColor('#111111')
        .text(
            'Demikian formulir dan surat keterangan/pengantar desa ini dibuat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.',
            leftMargin,
            doc.y,
            { width: contentWidth, align: 'justify', lineGap: 2 }
        );

    // 7. BLOK TANDA TANGAN RESMI (2 KOLOM: PEMOHON & KEPALA DESA)
    const sigTopY = Math.max(doc.y + 20, 615);
    const colWidth = 210;
    const leftColX = leftMargin;
    const rightColX = rightMargin - colWidth;
    const namaTempat = String(desa.nama || 'Cendana Putih 2').replace(/^Desa\s+/i, '');
    const tglSurat = surat.tanggal || new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    // Kolom Kiri: Tanda Tangan Pemohon
    doc.font('Times-Roman')
        .fontSize(10.8)
        .fillColor('#111111')
        .text('Mengetahui,', leftColX, sigTopY, { width: colWidth, align: 'center' })
        .text('Pemohon / Warga Bersangkutan', leftColX, sigTopY + 14, { width: colWidth, align: 'center' });

    // Garis bantu tanda tangan pemohon
    doc.save()
        .lineWidth(0.5)
        .dash(2, { space: 2 })
        .strokeColor('#888888')
        .moveTo(leftColX + 35, sigTopY + 76)
        .lineTo(leftColX + colWidth - 35, sigTopY + 76)
        .stroke()
        .undash()
        .restore();

    doc.font('Times-Bold')
        .fontSize(11)
        .fillColor('#111111')
        .text(`( ${surat.nama || 'Pemohon'} )`, leftColX, sigTopY + 82, {
            width: colWidth,
            align: 'center',
            underline: true
        });

    // Kolom Kanan: Tanda Tangan Otomatis Kepala Desa saat status Disetujui (ACC)
    const namaPejabat = surat.penandatangan || desa.kepalaDesa || 'Kepala Desa';
    doc.font('Times-Roman')
        .fontSize(10.8)
        .fillColor('#111111')
        .text(`${namaTempat}, ${tglSurat}`, rightColX, sigTopY, { width: colWidth, align: 'center' })
        .text(`Kepala ${desa.nama}`, rightColX, sigTopY + 14, { width: colWidth, align: 'center' });

    if (status === 'Disetujui') {
        // 1. Stempel Resmi Pemerintah Desa (lingkaran ganda hijau-zamrud transparan di sisi kiri tanda tangan)
        const stampCx = rightColX + 58;
        const stampCy = sigTopY + 54;
        doc.save()
            .strokeOpacity(0.55)
            .fillOpacity(0.55)
            .strokeColor('#0f5c43')
            .lineWidth(1.3)
            .circle(stampCx, stampCy, 25)
            .stroke()
            .lineWidth(0.6)
            .circle(stampCx, stampCy, 21.5)
            .stroke()
            .moveTo(stampCx - 21, stampCy - 6)
            .lineTo(stampCx + 21, stampCy - 6)
            .moveTo(stampCx - 21, stampCy + 6)
            .lineTo(stampCx + 21, stampCy + 6)
            .stroke();

        doc.font('Times-Bold')
            .fontSize(5.2)
            .fillColor('#0f5c43')
            .text('PEMERINTAH DESA', stampCx - 20, stampCy - 14.5, { width: 40, align: 'center' })
            .fontSize(5.6)
            .text(namaTempat.toUpperCase(), stampCx - 21, stampCy - 3, { width: 42, align: 'center' })
            .fontSize(4.8)
            .text('SAH & RESMI', stampCx - 20, stampCy + 8.5, { width: 40, align: 'center' })
            .restore();

        // 2. Goresan Tanda Tangan Resmi Kepala Desa (prioritas: snapshot surat saat ACC -> pengaturan Kepala Desa aktif -> vektor bawaan)
        let customDrawn = false;
        const activeTtd = (typeof surat.ttd_admin === 'string' && surat.ttd_admin.startsWith('data:image/'))
            ? surat.ttd_admin
            : (typeof desa.ttdKepalaDesa === 'string' && desa.ttdKepalaDesa.startsWith('data:image/') ? desa.ttdKepalaDesa : null);

        if (activeTtd) {
            try {
                doc.image(activeTtd, rightColX + 36, sigTopY + 26, {
                    fit: [colWidth - 72, 52],
                    align: 'center',
                    valign: 'center'
                });
                customDrawn = true;
            } catch (e) {}
        }

        if (!customDrawn) {
            const sx = rightColX + 56;
            const sy = sigTopY + 62;
            doc.save()
                .strokeColor('#0b1f3a')
                .strokeOpacity(0.92)
                .lineCap('round')
                .lineJoin('round')
                .lineWidth(1.6)
                // Lengkungan inisial utama & tanda tangan kursif alami
                .moveTo(sx, sy + 4)
                .bezierCurveTo(sx + 10, sy - 28, sx + 34, sy - 32, sx + 24, sy - 4)
                .bezierCurveTo(sx + 18, sy + 10, sx + 6, sy + 8, sx + 16, sy - 6)
                .bezierCurveTo(sx + 28, sy - 20, sx + 44, sy - 16, sx + 38, sy + 2)
                .bezierCurveTo(sx + 35, sy + 9, sx + 48, sy - 12, sx + 56, sy - 8)
                .bezierCurveTo(sx + 62, sy - 4, sx + 58, sy + 5, sx + 68, sy - 5)
                .bezierCurveTo(sx + 78, sy - 16, sx + 92, sy - 22, sx + 86, sy - 2)
                .bezierCurveTo(sx + 83, sy + 6, sx + 98, sy - 4, sx + 114, sy - 10)
                .stroke()
                // Garis aksen bawah tanda tangan
                .lineWidth(1.15)
                .moveTo(sx + 8, sy + 10)
                .bezierCurveTo(sx + 42, sy + 4, sx + 84, sy + 1, sx + 122, sy - 3)
                .stroke()
                .restore();
        }
    } else {
        doc.save()
            .lineWidth(0.5)
            .dash(2, { space: 2 })
            .strokeColor('#888888')
            .moveTo(rightColX + 35, sigTopY + 76)
            .lineTo(rightColX + colWidth - 35, sigTopY + 76)
            .stroke()
            .undash()
            .restore();
    }

    doc.font('Times-Bold')
        .fontSize(11)
        .fillColor('#111111')
        .text(namaPejabat, rightColX, sigTopY + 82, {
            width: colWidth,
            align: 'center',
            underline: true
        });

    // 8. CATATAN KAKI DOKUMEN
    const footerY = doc.page.height - 54;
    doc.save()
        .lineWidth(0.5)
        .strokeColor('#cccccc')
        .moveTo(leftMargin, footerY - 6)
        .lineTo(rightMargin, footerY - 6)
        .stroke()
        .restore();

    doc.font('Times-Italic')
        .fontSize(8.5)
        .fillColor('#666666')
        .text(
            `Dokumen PDF ini disusun otomatis melalui Portal Layanan Mandiri ${desa.nama} · ID Pengajuan #${safeId} · Status: ${status}`,
            leftMargin,
            footerY,
            { width: contentWidth, align: 'center' }
        );

    doc.end();
}

module.exports = {
    buildNomorSurat,
    streamSuratPdf
};
