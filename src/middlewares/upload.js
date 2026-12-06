// Middleware & helper unggahan gambar (lokal + Vercel Blob)
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');
const { put, del } = require('@vercel/blob');

const diskStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(process.cwd(), 'public', 'uploads')),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const ext = path.extname(file.originalname);
        cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    }
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (/^image\//.test(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Hanya file gambar yang diizinkan'));
        }
    }
});

async function saveUploadedImage(file, folder = 'uploads') {
    if (!file) return null;

    const ext = path.extname(file.originalname) || '.jpg';
    const filename = `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

    if (process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL === '1') {
        const blob = await put(`${folder}/${filename}`, file.buffer, {
            access: 'public',
            contentType: file.mimetype
        });
        return blob.url;
    }

    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), file.buffer);
    return `uploads/${filename}`;
}

const galleryImageTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
};

const galleryImageFilter = (req, file, cb) => {
    if (galleryImageTypes[file.mimetype]) {
        cb(null, true);
    } else {
        cb(new Error('Foto galeri harus berformat JPEG, PNG, atau WebP'));
    }
};

const galleryImageLimits = { fileSize: 3 * 1024 * 1024 };

const galleryDiskUpload = multer({
    storage: diskStorage,
    limits: galleryImageLimits,
    fileFilter: galleryImageFilter
});

const galleryMemoryUpload = multer({
    storage: multer.memoryStorage(),
    limits: galleryImageLimits,
    fileFilter: galleryImageFilter
});

async function cleanupGalleryUploads(files) {
    for (const file of files) {
        try {
            await fs.unlink(file.path);
        } catch (err) {
            if (err.code !== 'ENOENT') console.error('Gagal membersihkan unggahan galeri:', err.message);
        }
    }
}

function isGalleryBlobUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' &&
            (url.hostname === 'blob.vercel-storage.com' || url.hostname.endsWith('.blob.vercel-storage.com'));
    } catch (err) {
        return false;
    }
}

function parseGalleryBlobUrls(value) {
    if (typeof value !== 'string') return null;

    try {
        const urls = JSON.parse(value);
        if (!Array.isArray(urls) || urls.length === 0 || urls.length > 10) return null;
        return urls.every(url => typeof url === 'string' && isGalleryBlobUrl(url)) ? urls : null;
    } catch (err) {
        return null;
    }
}

module.exports = {
    upload,
    saveUploadedImage,
    galleryImageTypes,
    galleryDiskUpload,
    galleryMemoryUpload,
    cleanupGalleryUploads,
    isGalleryBlobUrl,
    parseGalleryBlobUrls,
    putBlob: put,
    delBlob: del
};
